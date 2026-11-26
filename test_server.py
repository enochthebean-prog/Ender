import sys, unittest, threading, json
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
sys.path.insert(0, str(Path(__file__).resolve().parent))
class Upstream(BaseHTTPRequestHandler):
    def log_message(self, *args): pass
    def do_GET(self):
        self.send_response(200); self.end_headers()
        self.wfile.write(b'{"data":[{"id":"nemotron-test"}]}')
    def do_POST(self):
        self.server.payload = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        self.send_response(200); self.end_headers()
        if self.path.endswith('/responses'):
            for packet in [{'type':'response.reasoning_text.delta','delta':'private'}, {'type':'response.output_text.delta','delta':'Hello there.'}, {'type':'response.completed'}]:
                self.wfile.write(('data: '+json.dumps(packet)+'\n\n').encode())
        elif self.server.payload.get('stream'):
            for text in ['<thi','nk>private reasoning</th','ink>Hello ', 'there.', ' Goodbye.']:
                self.wfile.write(('data: '+json.dumps({'choices':[{'delta':{'content':text}}]})+'\n\n').encode())
                self.wfile.flush()
            self.wfile.write(b'data: [DONE]\n\n')
        else:
            self.wfile.write(b'{"choices":[{"message":{"content":"<think>private reasoning</think>Hello there."}}]}')
class Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.http = ThreadingHTTPServer(('127.0.0.1',0), Upstream)
        threading.Thread(target=cls.http.serve_forever,daemon=True).start()
        cls.url = f'http://127.0.0.1:{cls.http.server_port}'
    @classmethod
    def tearDownClass(cls): cls.http.shutdown()
    def setUp(self):
        try: from server import app
        except ImportError: self.fail('Voice bridge server has not been implemented')
        self.client = app.test_client()
    def test_models_connect_to_server(self):
        r = self.client.post('/api/models',json={'endpoint':self.url})
        self.assertEqual(r.status_code,200)
        self.assertEqual(r.json['models'],['nemotron-test'])
    def test_reply_excludes_reasoning_and_uses_selected_model(self):
        r = self.client.post('/api/chat',json={'endpoint':self.url,'model':'nemotron-test','messages':[{'role':'user','content':'Hi'}]})
        self.assertEqual(r.status_code,200)
        self.assertEqual(r.json['text'],'Hello there.')
        self.assertEqual(self.http.payload['model'],'nemotron-test')
        self.assertEqual(self.http.payload['messages'][-1]['content'],'Hi')
    def test_invalid_input_does_not_reach_upstream(self):
        r = self.client.post('/api/chat',json={'endpoint':self.url,'model':'nemotron-test','messages':[]})
        self.assertEqual(r.status_code,400)
    def test_cross_origin_requests_blocked(self):
        r = self.client.post('/api/models',json={'endpoint':self.url},headers={'Origin':'https://unrelated.example'})
        self.assertEqual(r.status_code,403)
    def test_empty_speech_rejected(self):
        self.assertEqual(self.client.post('/api/speak',json={'text':' '}).status_code,400)
    def test_stream_filters_reasoning_across_chunks(self):
        r = self.client.post('/api/chat-stream',json={'endpoint':self.url,'model':'other-test','messages':[{'role':'user','content':'Hi'}]})
        self.assertEqual(r.status_code,200)
        events=[json.loads(line) for line in r.data.splitlines()]
        self.assertEqual(''.join(e.get('text','') for e in events if e['type']=='delta'),'Hello there. Goodbye.')
        self.assertEqual(events[-1]['type'],'done')
        self.assertTrue(self.http.payload['stream'])
    def test_nemotron_responses_disables_reasoning(self):
        r=self.client.post('/api/chat-stream',json={'endpoint':self.url,'model':'nemotron-test','messages':[{'role':'user','content':'Hi'}]})
        events=[json.loads(line) for line in r.data.splitlines()]
        self.assertEqual(''.join(e.get('text','') for e in events),'Hello there.')
        self.assertEqual(events[-1]['type'],'done')
        self.assertEqual(self.http.payload['reasoning'],{'effort':'none'})
        self.assertFalse(self.http.payload['store'])
    def test_endpoint_type_validation(self):
        self.assertEqual(self.client.post('/api/models',json={'endpoint':123}).status_code,400)
    def test_health_has_voice_readiness_without_secrets(self):
        r=self.client.get('/api/health')
        self.assertEqual(r.status_code,200)
        self.assertIn('voices',r.json)
        self.assertNotIn('token',r.json)
if __name__ == '__main__': unittest.main()
