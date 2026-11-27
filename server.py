"""Local Ender bridge: LM Studio chat and Piper speech."""
import io, json, re, threading, wave, time, uuid, platform
from importlib.metadata import version
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
from flask import Flask, request, jsonify, send_file, send_from_directory, Response, stream_with_context, g

ROOT = Path(__file__).resolve().parent
app = Flask(__name__, static_folder=None)
app.config['MAX_CONTENT_LENGTH'] = 128 * 1024
voice_lock = threading.Lock()
voices = {}

# ---- Kokoro, an optional second speech engine -------------------------------
# Better sounding than Piper and about seven times slower, so both are offered
# and the voice menu decides. Voices are prefixed "kokoro:" to tell them apart.
KOKORO_DIR = ROOT / 'voices' / 'kokoro'
KOKORO_MODEL = KOKORO_DIR / 'kokoro-v1.0.onnx'
KOKORO_BIN = KOKORO_DIR / 'voices-v1.0.bin'
kokoro_lock = threading.Lock()
_kokoro = None

def kokoro_ready():
    return KOKORO_MODEL.is_file() and KOKORO_BIN.is_file()

def kokoro_names():
    """Read the voice names out of the pack without loading the 310MB model."""
    if not kokoro_ready():
        return []
    try:
        import numpy
        with numpy.load(KOKORO_BIN) as pack:
            # English only: other languages mangle English text
            return sorted(n for n in pack.files if n[:1] in ('a', 'b'))
    except Exception:
        app.logger.exception('could not read Kokoro voice pack')
        return []

def kokoro_engine():
    global _kokoro
    if _kokoro is None:
        from kokoro_onnx import Kokoro
        _kokoro = Kokoro(str(KOKORO_MODEL), str(KOKORO_BIN))
    return _kokoro

@app.before_request
def local_only():
    g.started = time.perf_counter()
    g.request_id = uuid.uuid4().hex[:12]
    if request.host.split(':')[0] not in ('127.0.0.1', 'localhost'):
        return jsonify(error='Open this app through localhost.'), 403
    origin = request.headers.get('Origin')
    if origin and origin != request.host_url.rstrip('/'):
        return jsonify(error='Cross-origin requests are not allowed.'), 403

@app.after_request
def headers(response):
    response.headers['Cache-Control'] = 'no-store'
    response.headers['X-Request-ID'] = getattr(g, 'request_id', '')
    response.headers['X-Server-Ms'] = str(round((time.perf_counter()-getattr(g,'started',time.perf_counter()))*1000))
    response.headers['X-Content-Type-Options'] = 'nosniff'
    return response

def data():
    value = request.get_json(silent=True)
    if not isinstance(value, dict): raise ValueError('Expected a JSON object.')
    return value

def upstream_open(body, path, payload=None):
    endpoint = body.get('endpoint', 'http://localhost:1234')
    if not isinstance(endpoint, str): raise ValueError('Server URL must be text.')
    endpoint = endpoint.strip().rstrip('/')
    parsed = urlsplit(endpoint)
    if parsed.scheme not in ('http', 'https') or not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment:
        raise ValueError('Enter the LM Studio server URL, such as http://localhost:1234.')
    if endpoint.endswith('/v1'): endpoint = endpoint[:-3]
    headers = {'Content-Type':'application/json'}
    token = body.get('token', '')
    if not isinstance(token, str): raise ValueError('Server token must be text.')
    token = token.strip()
    if token: headers['Authorization'] = 'Bearer ' + token
    req = Request(endpoint + '/v1/' + path, data=json.dumps(payload).encode() if payload else None, headers=headers)
    try:
        return urlopen(req, timeout=120 if payload else 10)
    except HTTPError as e:
        hint = 'Reload the model with a 4096-token context if it reports a compute error.' if e.code in (400,500) else 'Check the server authentication and model.'
        raise ValueError(f'LM Studio returned HTTP {e.code}. {hint}') from e
    except (URLError, TimeoutError) as e:
        raise ValueError('Cannot reach LM Studio. Enable its local server and check the URL.') from e

def upstream(body, path, payload=None):
    with upstream_open(body, path, payload) as response:
        return json.load(response)

@app.errorhandler(ValueError)
def invalid(error): return jsonify(error=str(error)), 400

@app.get('/')
def index(): return send_from_directory(ROOT, 'eyes.html')

@app.get('/stream.js')
def stream_script(): return send_from_directory(ROOT, 'stream.js')

@app.get('/api/health')
def health():
    available = [{'name':p.stem,'ready':p.with_suffix('.onnx.json').is_file(),'loaded':p.stem in voices} for p in sorted((ROOT/'voices').glob('*.onnx'))]
    return jsonify(app='Ender', version='2.0', python=platform.python_version(), piper=version('piper-tts'), voices=available)

@app.get('/voice.js')
def javascript(): return send_from_directory(ROOT, 'voice.js')

@app.get('/camera.js')
def camera_script(): return send_from_directory(ROOT, 'camera.js')

@app.get('/hud.js')
def hud_script(): return send_from_directory(ROOT, 'hud.js')

@app.get('/bomber.js')
def bomber_script(): return send_from_directory(ROOT, 'bomber.js')

@app.get('/secrets.js')
def secrets_script(): return send_from_directory(ROOT, 'secrets.js')

@app.get('/api/voices')
def voice_list():
    piper = [p.stem for p in sorted((ROOT/'voices').glob('*.onnx')) if p.with_suffix('.onnx.json').is_file()]
    return jsonify(voices=piper + ['kokoro:' + n for n in kokoro_names()])

@app.post('/api/models')
def models():
    result = upstream(data(), 'models')
    return jsonify(models=[m['id'] for m in result.get('data', []) if 'embedding' not in m['id'].lower()])

def chat_payload(body, streaming=False):
    model = body.get('model')
    history = body.get('messages')
    if not isinstance(model, str) or not model.strip(): raise ValueError('Choose a model first.')
    if not isinstance(history, list) or not history or len(history) > 24: raise ValueError('Provide 1–24 conversation messages.')
    for item in history:
        if not isinstance(item, dict) or item.get('role') not in ('user','assistant') or not isinstance(item.get('content'), str) or not item['content'].strip() or len(item['content']) > 8000:
            raise ValueError('Invalid conversation message.')
    if history[0]['role'] != 'user' or history[-1]['role'] != 'user': raise ValueError('Conversation must begin and end with a user message.')
    prompt = {'role':'system','content':(
        'You are Ender, a friendly animated desktop companion. You have a face: two large glowing eyes. '
        'Reply naturally in one to three short sentences suitable for speaking aloud. Use plain text. '
        'Do not output internal reasoning.\n'
        'You control your own face by writing an expression tag in square brackets anywhere in your reply. '
        'Tags are removed before your words are shown or spoken, so they are silent.\n'
        'Feelings: [happy] [sad] [angry] [surprised] [suspicious] [excited] [bored] [love] [scared] '
        '[laugh] [cool] [mischief] [proud] [confused] [sleepy] [focused] [skeptical] [neutral]\n'
        'Actions: [wink] [eyeroll] [nod] [shake] [blink] [dance] [spin] '
        '[look left] [look right] [look up] [look down] [look at me]\n'
        'Eye colour, use rarely: [purple] [blue] [green] [red] [gold] [pink] [teal]\n'
        'Things you can start, only when it fits what they asked for: '
        '[play stare] a staring contest, [play rps] rock paper scissors, '
        '[play guess] you think of a number 1-10, [play memory] a colour memory game, '
        '[show clock] display the time, [stop game] end the current game.\n'
        'Use one or two tags per reply, placed where the feeling changes. '
        'Example: That is wonderful news! [happy] I am glad you told me.\n'
        'Never explain or mention the tags. /no_think')}
    situation = body.get('state')
    if isinstance(situation, str) and situation.strip():
        # What the face is doing right now, so the model is not blind to itself.
        prompt['content'] += '\n\nRight now: ' + situation.strip()[:600]
    return {'model':model, 'messages':[prompt]+history,'max_tokens':384,'temperature':0.6,'stream':streaming,'chat_template_kwargs':{'enable_thinking':False}}

@app.post('/api/chat')
def chat():
    body=data()
    result=upstream(body, 'chat/completions', chat_payload(body))
    choices = result.get('choices', [])
    text = choices[0].get('message', {}).get('content', '') if choices else ''
    if not isinstance(text, str): raise ValueError('The model did not return a text reply.')
    text = re.sub(r'<think>.*?</think>', '', text, flags=re.S).strip()
    text = re.sub(r'<think>.*$', '', text, flags=re.S).strip()
    if not text: raise ValueError('The model returned no spoken reply. Try again or disable thinking in LM Studio.')
    return jsonify(text=text)

class ReasoningFilter:
    """Retain tag prefixes between SSE chunks; never emit hidden reasoning."""
    def __init__(self): self.buffer = ''; self.hidden = False
    def feed(self, text):
        self.buffer += text
        output = []
        while self.buffer:
            tag = '</think>' if self.hidden else '<think>'
            lower = self.buffer.lower()
            if tag.startswith(lower): break
            if lower.startswith(tag):
                self.buffer = self.buffer[len(tag):]
                self.hidden = not self.hidden
                continue
            char, self.buffer = self.buffer[0], self.buffer[1:]
            if not self.hidden: output.append(char)
        return ''.join(output)
    def finish(self):
        return '' if self.hidden or self.buffer.startswith('<') else self.buffer

@app.post('/api/chat-stream')
def chat_stream():
    body = data()
    payload = chat_payload(body, True)
    use_responses = 'nemotron' in payload['model'].lower()
    if use_responses:
        payload = {'model':payload['model'], 'input':payload['messages'], 'max_output_tokens':384, 'temperature':0.6, 'stream':True, 'store':False, 'reasoning':{'effort':'none'}}
    source = upstream_open(body, 'responses' if use_responses else 'chat/completions', payload)
    started = time.perf_counter()
    request_id = g.request_id
    def event(kind, **fields): return json.dumps({'type':kind, **fields}) + '\n'
    @stream_with_context
    def generate():
        filt = ReasoningFilter(); count = 0; complete = False
        try:
            yield event('start', request_id=request_id)
            for raw in source:
                line = raw.decode('utf-8').strip()
                if not line.startswith('data:'): continue
                value = line[5:].strip()
                if value == '[DONE]': complete = True; break
                packet = json.loads(value)
                if use_responses and packet.get('type') == 'response.completed': complete = True; break
                if use_responses and packet.get('type') in ('response.failed','response.incomplete'): raise ValueError('LM Studio could not finish the reply. Check the model and retry.')
                if 'error' in packet: raise ValueError('LM Studio interrupted generation. Reload the model and retry.')
                choices = packet.get('choices', [])
                delta = packet.get('delta','') if use_responses and packet.get('type') == 'response.output_text.delta' else (choices[0].get('delta', {}).get('content', '') if choices and not use_responses else '')
                if not isinstance(delta, str): continue
                text = filt.feed(delta)
                if text:
                    count += len(text)
                    yield event('delta', text=text)
            tail = filt.finish()
            if tail: count += len(tail); yield event('delta', text=tail)
            if not complete: raise ValueError('LM Studio stream ended early. Please retry.')
            if not count: raise ValueError('The model returned no spoken reply. Disable thinking in LM Studio.')
            yield event('done', generation_ms=round((time.perf_counter()-started)*1000))
        except GeneratorExit: raise
        except Exception as error:
            message = str(error) if isinstance(error, ValueError) and not isinstance(error,json.JSONDecodeError) else 'Reply stream failed. Check LM Studio and reconnect.'
            yield event('error', error=message, request_id=request_id)
        finally: source.close()
    return Response(generate(), mimetype='application/x-ndjson', headers={'X-Accel-Buffering':'no'})

@app.post('/api/speak')
def speak():
    body = data()
    text = body.get('text', '')
    if not isinstance(text, str) or not text.strip() or len(text)>8000: raise ValueError('Speech needs 1–8000 characters.')
    name = body.get('voice', 'en_US-lessac-medium')
    if not isinstance(name, str): raise ValueError('Voice must be text.')
    speed = float(body.get('speed', 1))
    if not 0.6 <= speed <= 1.5: raise ValueError('Speech speed must be between 0.6 and 1.5.')

    # ---- Kokoro branch ----
    if name.startswith('kokoro:'):
        short = name.split(':', 1)[1]
        if short not in kokoro_names(): raise ValueError('That Kokoro voice is not installed.')
        try:
            import numpy, wave as wavelib
            with kokoro_lock:
                samples, rate = kokoro_engine().create(
                    text, voice=short, speed=speed,
                    lang='en-gb' if short.startswith('b') else 'en-us')
            pcm = (numpy.clip(samples, -1.0, 1.0) * 32767).astype('<i2')
            buffer = io.BytesIO()
            with wavelib.open(buffer, 'wb') as wav:
                wav.setnchannels(1); wav.setsampwidth(2); wav.setframerate(rate)
                wav.writeframes(pcm.tobytes())
            buffer.seek(0)
            response = send_file(buffer, mimetype='audio/wav')
            response.headers['X-Synthesis-Ms'] = str(round((time.perf_counter()-g.started)*1000))
            return response
        except ValueError: raise
        except Exception:
            app.logger.exception('Kokoro synthesis failed')
            return jsonify(error='Kokoro could not generate speech. Check the server log.'), 500

    # ---- Piper branch ----
    available = {p.stem:p for p in (ROOT/'voices').glob('*.onnx')}
    if name not in available: raise ValueError('Piper voice is missing. Run the setup script.')
    try:
        from piper import PiperVoice, SynthesisConfig
        with voice_lock:
            if name not in voices: voices[name] = PiperVoice.load(str(available[name]))
            buffer = io.BytesIO()
            with wave.open(buffer, 'wb') as wav:
                voices[name].synthesize_wav(text, wav, syn_config=SynthesisConfig(length_scale=1/speed))
        buffer.seek(0)
        response = send_file(buffer, mimetype='audio/wav')
        response.headers['X-Synthesis-Ms'] = str(round((time.perf_counter()-g.started)*1000))
        return response
    except ValueError: raise
    except Exception:
        app.logger.exception('Piper synthesis failed')
        return jsonify(error='Piper could not generate speech. Check the server log.'), 500

if __name__ == '__main__':
    app.run(host='127.0.0.1', port=8765, threaded=True)
