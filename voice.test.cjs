const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const lib=require('./stream.js');
const tick=()=>new Promise(r=>setImmediate(r));
function fixture({delayModels=false,delayVoices=false}={}){
 const elements=new Map(),events={},requests=[];let wire,resolveModels,resolveVoices,paused=0,off=0;
 const node=()=>({value:'',textContent:'',hidden:false,disabled:false,children:[],append(c){this.children.push(c);},replaceChildren(...c){this.children=c;if(c[0])this.value=c[0].value;},setAttribute(){},click(){},get firstChild(){return{remove:()=>this.children.shift()};}});
 const $=id=>{if(!elements.has(id))elements.set(id,node());return elements.get(id);};
 const response=data=>({ok:true,status:200,headers:{get:()=>''},json:async()=>data});
 const context={document:{getElementById:$,createElement:node,addEventListener:(n,f)=>events[n]=f},localStorage:{getItem:()=>null,setItem(){}},AbortController,DOMException,URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},Blob,setTimeout,performance,TextDecoder,console,
 Audio:class{play(){this.onplaying?.();queueMicrotask(()=>this.onended?.());return Promise.resolve();}pause(){}},
 window:{EnderStream:lib,addEventListener:(n,f)=>events[n]=f,enderPause:()=>paused++,enderResume(){},enderListenOff:()=>off++,enderPhase(){}},
 fetch:async(url,options)=>{
  requests.push({url,body:options?JSON.parse(options.body):null});
  if(url==='/api/voices'){const r=response({voices:['en_US-lessac-medium']});return delayVoices?new Promise(resolve=>resolveVoices=()=>resolve(r)):r;}
  if(url==='/api/models'){const r=response({models:['nemotron-4b']});return delayModels?new Promise(resolve=>resolveModels=()=>resolve(r)):r;}
  if(url==='/api/speak')return{...response({}),blob:async()=>({})};
  if(url==='/api/chat-stream'){const stream=new ReadableStream({start(c){wire=c;options.signal.addEventListener('abort',()=>{try{c.error(new DOMException('Stopped','AbortError'));}catch{}});}});return{...response({}),body:stream};}
  return response({});
 }};
 vm.runInNewContext(fs.readFileSync(__dirname+'/voice.js','utf8'),context);
 const send=(type,fields={})=>wire.enqueue(new TextEncoder().encode(JSON.stringify({type,...fields})+'\n'));
 return{$,events,requests,context,models:()=>resolveModels(),voices:()=>resolveVoices(),send,finish:()=>{send('done',{generation_ms:4});wire.close();},stats:()=>({paused,off})};
}
test('first sentence plays before model stream completes',async()=>{
 const f=fixture();await tick();f.events['ender-speech']({detail:'Hello'});await tick();
 f.send('delta',{text:'Hello there. '});await tick();await tick();
 assert.equal(f.requests.filter(r=>r.url==='/api/speak').length,1);
 assert.equal(f.context.window.ENDER_VOICE.paused,true);
 f.send('delta',{text:'Second sentence.'});f.finish();await tick();await tick();
 assert.equal(f.requests.filter(r=>r.url==='/api/speak').length,2);
 assert.equal(f.context.window.ENDER_VOICE.paused,false);
});
test('Stop prevents late audio and turns listening off',async()=>{
 const f=fixture();await tick();f.events['ender-speech']({detail:'Hi'});await tick();f.$('stopVoice').onclick();await tick();
 assert.equal(f.requests.filter(r=>r.url==='/api/speak').length,0);assert.equal(f.stats().off,1);assert.equal(f.context.window.ENDER_VOICE.paused,false);
});
test('Disconnect invalidates an in-flight connection',async()=>{
 const f=fixture({delayModels:true});await tick();f.$('disconnect').onclick();f.models();await tick();
 assert.equal(f.context.window.ENDER_VOICE.connected,false);
});
test('speech speed change preserves conversation memory',async()=>{
 const f=fixture();await tick();f.events['ender-speech']({detail:'My name is Alex'});await tick();f.send('delta',{text:'Hello Alex.'});f.finish();await tick();await tick();
 f.$('speed').value='1.2';f.$('speed').onchange();f.events['ender-speech']({detail:'What is my name?'});await tick();
 const messages=f.requests.filter(r=>r.url==='/api/chat-stream').at(-1).body.messages;
 assert.equal(messages[0].content,'My name is Alex');assert.equal(messages.length,3);
 f.$('stopVoice').onclick();await tick();
});

test('Disconnect during startup voice check stays disconnected',async()=>{
 const f=fixture({delayVoices:true});await tick();f.$('disconnect').onclick();f.voices();await tick();
 assert.equal(f.context.window.ENDER_VOICE.connected,false);
 assert.equal(f.requests.filter(r=>r.url==='/api/models').length,0);
});
