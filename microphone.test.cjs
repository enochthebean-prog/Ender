const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function fixture(){
 const elements=new Map(),handlers={},events=[],timers=new Map();let timerId=0,recognizer;
 const element=()=>({textContent:'',dataset:{},style:{setProperty(){}},classList:{add(){},remove(){},toggle(){}},addEventListener(){},querySelector(){return this;}});
 const document={getElementById:id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id);},documentElement:element()};
 class Recognition{constructor(){recognizer=this;}start(){this.onstart?.();}stop(){}abort(){}}
 const window={EnderStream:require('./stream.js'),ENDER_VOICE:{paused:false},SpeechRecognition:Recognition,dispatchEvent:e=>events.push(e)};
 const context={window,document,performance:{now:()=>0},navigator:{mediaDevices:{getUserMedia:async()=>({getAudioTracks:()=>[],getTracks:()=>[]})}},CustomEvent:class{constructor(type,{detail}){this.type=type;this.detail=detail;}},addEventListener:(n,f)=>handlers[n]=f,setTimeout:(f,ms)=>{timers.set(++timerId,{f,ms});return timerId;},clearTimeout:id=>timers.delete(id),requestAnimationFrame(){},innerWidth:1000,innerHeight:800,console};
 const html=fs.readFileSync(__dirname+'/eyes.html','utf8'),start=html.indexOf('<script>')+8,end=html.indexOf('</script>',start);
 vm.runInNewContext(html.slice(start,end),context);
 handlers.keydown({target:{closest:()=>null},key:' ',preventDefault(){}});
 return{recognizer,events,timers};
}
test('resuming speech cancels a pending utterance submission',()=>{
 const f=fixture();const result=[{transcript:'Please remind me'}];result.isFinal=true;
 f.recognizer.onresult({resultIndex:0,results:[result]});
 assert.equal([...f.timers.values()].filter(t=>t.ms===850).length,1);
 f.recognizer.onspeechstart();
 assert.equal([...f.timers.values()].filter(t=>t.ms===850).length,0);
});
