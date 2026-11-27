(() => {
  'use strict';
  const $=id=>document.getElementById(id), lib=window.EnderStream;
  const state=window.ENDER_VOICE={connected:false,paused:false,phase:'idle'};
  let history=[],active=null,connectController=null,connectionEpoch=0,saved={};
  const logs=[],metrics={};
  state.metrics=metrics;            // the HUD reads these live
  try{saved=JSON.parse(localStorage.getItem('ender-connection')||'{}')||{};}catch{}
  $('endpoint').value=saved.endpoint||'http://localhost:1234';$('speed').value=saved.speed||'1';$('textOnly').checked=!!saved.textOnly;
  const config=()=>({endpoint:$('endpoint').value.trim(),token:$('apiToken').value.trim(),model:$('model').value});
  // Text-only mode: stream the reply into the log but never synthesize it.
  const speaks=()=>!$('textOnly').checked;

  // The model drives the face by writing [tags] inline. Pull them out of the
  // stream so they are never shown or spoken, and hand them to the eyes. A tag
  // can arrive split across two chunks ("[hap" then "py]"), so hold an
  // unterminated bracket back until the rest turns up.
  let tagRest='';
  const resetTags=()=>{tagRest='';};
  const flushTags=()=>{const rest=tagRest;tagRest='';return rest;};
  function faceTags(chunk){
    let s=tagRest+chunk,out='';tagRest='';
    while(s){
      const open=s.indexOf('[');
      if(open<0){out+=s;break;}
      out+=s.slice(0,open);
      const close=s.indexOf(']',open);
      if(close<0){ if(s.length-open>28) out+=s.slice(open); else tagRest=s.slice(open); break; }
      const tag=s.slice(open+1,close);
      if(/^[a-z][a-z ]{0,15}$/i.test(tag) && window.enderExpress?.(tag)){
        log('face',{tag:tag.toLowerCase()});
        s=s.slice(close+1);
        if(out.endsWith(' ') && s.startsWith(' ')) s=s.slice(1);   // no double space where the tag was
        continue;
      }
      out+=s.slice(open,close+1);          // not an expression: leave the text alone
      s=s.slice(close+1);
    }
    return out;
  }
  const status=text=>$('voiceStatus').textContent=text;
  function phase(name,text){state.phase=name;if(text)status(text);window.enderPhase?.(name);$('debugPhase').textContent=name;}
  function log(event,detail={}){
    logs.push({time:new Date().toISOString(),event,...detail});if(logs.length>100)logs.shift();
    $('debugLog').textContent=logs.slice(-16).map(x=>`${x.time.slice(11,19)} ${x.event} ${JSON.stringify(Object.fromEntries(Object.entries(x).filter(([k])=>!['time','event'].includes(k))))}`).join('\n');
  }
  function measure(key,value){metrics[key]=Math.round(value);$('debugMetrics').textContent=Object.entries(metrics).map(([k,v])=>`${k}: ${v} ms`).join('\n');}
  function remember(){try{localStorage.setItem('ender-connection',JSON.stringify({endpoint:$('endpoint').value,model:$('model').value,voice:$('piperVoice').value,speed:$('speed').value,textOnly:$('textOnly').checked}));}catch{log('settings-storage-unavailable');}}
  function busy(on){state.paused=on;$('send').disabled=on;$('testVoice').disabled=on;if(on)window.enderPause();else window.enderResume();}
  function release(run){if(run.player){run.player.pause();run.player.src='';run.player=null;}if(run.url){URL.revokeObjectURL(run.url);run.url=null;}}
  function stop(off=true){
    if(active){const run=active;active=null;run.controller.abort();run.wake?.();release(run);log('reply-cancelled');}
    busy(false);if(off)window.enderListenOff();phase('idle',state.connected?'Ready · stopped':'Disconnected');
  }
  function cancelConnect(){connectionEpoch++;connectController?.abort();connectController=null;$('connect').disabled=false;}
  async function api(path,body,signal){
    const start=performance.now();const response=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal});
    log('http-'+path,{status:response.status,ms:Math.round(performance.now()-start),request_id:response.headers?.get('X-Request-ID')||''});
    if(!response.ok){let message;try{message=(await response.json()).error;}catch{}throw new Error(message||`Server error ${response.status}`);}
    return response;
  }
  function append(role,text){const row=document.createElement('div');row.className=role;row.textContent=(role==='user'?'You: ':'Ender: ')+text;$('conversation').append(row);while($('conversation').children.length>30)$('conversation').firstChild.remove();$('conversation').scrollTop=$('conversation').scrollHeight;return row;}
  async function synthesize(text,run){
    if(run.controller.signal.aborted)throw new DOMException('Stopped','AbortError');
    const start=performance.now();const response=await api('speak',{text,voice:run.voice,speed:run.speed},run.controller.signal);
    const blob=await response.blob();measure('lastSynthesis',performance.now()-start);return blob;
  }
  function enqueue(text,run){
    const promise=run.synthTail.then(()=>synthesize(text,run)).then(blob=>({blob}),error=>({error}));
    run.synthTail=promise.then(()=>{});run.queue.push({text,promise});run.wake?.();
  }
  async function play(item,run){
    const {blob,error}=await item.promise;if(error)throw error;
    if(active!==run||run.controller.signal.aborted)throw new DOMException('Stopped','AbortError');
    run.url=URL.createObjectURL(blob);run.player=new Audio(run.url);
    phase('speaking','Speaking…');$('spokenCaption').textContent=item.text;
    await new Promise((resolve,reject)=>{
      const signal=run.controller.signal;
      const finish=(error)=>{signal.removeEventListener('abort',abort);error?reject(error):resolve();};
      const abort=()=>finish(new DOMException('Stopped','AbortError'));
      signal.addEventListener('abort',abort,{once:true});
      run.player.onended=()=>finish();run.player.onerror=()=>finish(new Error('Audio playback failed. Try Test voice.'));
      run.player.onplaying=()=>{if(!run.firstAudio){run.firstAudio=true;measure('firstAudio',performance.now()-run.start);log('first-audio');}};
      run.player.play().catch(()=>finish(new Error('Browser blocked audio. Click Test voice, then retry.')));
    });
    release(run);
  }
  async function consume(run){
    while(!run.controller.signal.aborted){
      if(run.queue.length){await play(run.queue.shift(),run);continue;}
      if(run.done)return;
      phase('thinking',speaks()?'Preparing the next sentence…':'Thinking…');
      await new Promise(resolve=>{run.wake=resolve;});run.wake=null;
    }
  }
  function makeRun(){const run={controller:new AbortController(),queue:[],done:false,synthTail:Promise.resolve(),start:performance.now(),voice:$('piperVoice').value,speed:Number($('speed').value)};active=run;busy(true);return run;}
  async function readStream(response,run,onDelta){
    const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='',done=false;
    const receive=line=>{
      if(!line.trim())return;
      let event;try{event=JSON.parse(line);}catch{throw new Error('Invalid reply stream from the bridge.');}
      if(event.type==='error')throw new Error(event.error||'Reply stream failed.');
      if(event.type==='delta'){if(!run.firstText){run.firstText=true;measure('firstText',performance.now()-run.start);}onDelta(event.text);}
      if(event.type==='done'){done=true;measure('generation',event.generation_ms);}
    };
    try{
      while(active===run&&!run.controller.signal.aborted){const result=await reader.read();if(result.done)break;buffer+=decoder.decode(result.value,{stream:true});const lines=buffer.split('\n');buffer=lines.pop();for(const line of lines)receive(line);}
      buffer+=decoder.decode();if(buffer.trim()&&active===run)receive(buffer);
      if(active===run&&!run.controller.signal.aborted&&!done)throw new Error('Reply stream ended early. Please retry.');
    }finally{try{await reader.cancel();}catch{}reader.releaseLock();}
  }
  async function submit(text){
    text=text.trim();if(!text||state.paused)return;
    if(!state.connected){status('Connect to LM Studio first');$('connection').hidden=false;return;}
    const run=makeRun(),next=lib.history(history,text);let full='',buffer='',row=null;
    phase('thinking','Thinking…');append('user',text);$('heardCaption').textContent=text;log('reply-start');
    const playback=consume(run);playback.catch(error=>{run.playbackError=error;run.controller.abort();run.wake?.();});
    try{
      resetTags();
      const response=await api('chat-stream',{...config(),state:window.enderState?.()||'',messages:next},run.controller.signal);
      await readStream(response,run,raw=>{
        const delta=faceTags(raw);
        if(!delta)return;
        full+=delta;buffer+=delta;if(!row)row=append('assistant','');row.textContent='Ender: '+full;
        const split=lib.sentences(buffer);buffer=split.rest;if(speaks())for(const sentence of split.ready)enqueue(sentence,run);
      });
      const leftover=flushTags();
      if(leftover){full+=leftover;buffer+=leftover;if(row)row.textContent='Ender: '+full;}
      if(active!==run)return;
      if(run.playbackError)throw run.playbackError;
      if(!full.trim())throw new Error('The model returned no spoken reply.');
      history=[...next,{role:'assistant',content:full.trim()}];
      if(speaks())for(const sentence of lib.sentences(buffer,true).ready)enqueue(sentence,run);
      run.done=true;run.wake?.();await playback;
      if(active===run){measure('totalReply',performance.now()-run.start);phase('idle','Ready · speak or type');log('reply-complete');}
    }catch(error){
      if(active===run){run.controller.abort();run.wake?.();await playback.catch(()=>{});const failure=run.playbackError||error;if(failure.name!=='AbortError'){phase('error',failure.message);log('reply-error',{message:failure.message});}}
    }finally{if(active===run){release(run);active=null;busy(false);}}
  }
  async function connect(){
    cancelConnect();stop(false);state.connected=false;const epoch=connectionEpoch;connectController=new AbortController();$('connect').disabled=true;phase('connecting','Connecting…');
    const current=config();
    try{
      const result=await(await api('models',current,connectController.signal)).json();if(epoch!==connectionEpoch)return;
      const preferred=$('model').value||saved.model;
      $('model').replaceChildren(...result.models.map(id=>{const o=document.createElement('option');o.value=id;o.textContent=id;return o;}));
      const nemotron=result.models.find(id=>/nemotron.*4b|4b.*nemotron/i.test(id));
      if(result.models.includes(preferred))$('model').value=preferred;else if(nemotron)$('model').value=nemotron;
      if(!result.models.length)throw new Error('No chat models found. Load Nemotron in LM Studio.');
      state.connected=true;remember();phase('idle','Connected · '+$('model').value);log('connected',{models:result.models.length});
      $('connectionInfo').textContent=nemotron?'Nemotron Nano 4B available. Ready to talk.':'Choose a model, or install Nemotron Nano 4B and refresh.';
    }catch(error){if(epoch===connectionEpoch&&error.name!=='AbortError'){phase('error',error.message);log('connection-error',{message:error.message});}}
    finally{if(epoch===connectionEpoch){connectController=null;$('connect').disabled=false;}}
  }
  $('connectToggle').onclick=()=>{$('connection').hidden=!$('connection').hidden;$('connectToggle').setAttribute('aria-expanded',String(!$('connection').hidden));};
  $('connect').onclick=connect;
  $('disconnect').onclick=()=>{cancelConnect();stop();state.connected=false;phase('idle','Disconnected');};
  $('stopVoice').onclick=()=>{cancelConnect();stop();};
  $('clearChat').onclick=()=>{stop();history=[];$('conversation').replaceChildren();$('heardCaption').textContent='';$('spokenCaption').textContent='';log('history-cleared');};
  $('testVoice').onclick=async()=>{
    const run=makeRun();phase('thinking','Preparing voice test…');log('voice-test');
    try{enqueue("Hi, I'm Ender. My voice is ready.",run);run.done=true;await consume(run);if(active===run)phase('idle','Piper voice ready');}
    catch(error){if(active===run&&error.name!=='AbortError'){phase('error',error.message);log('voice-error',{message:error.message});}}
    finally{if(active===run){release(run);active=null;busy(false);}}
  };
  // Typed text now goes through the reflexes too, not just the model, so
  // "staring contest" actually starts one instead of only being talked about.
  $('composer').onsubmit=e=>{e.preventDefault();const text=$('messageInput').value;if(!state.connected||state.paused||!text.trim())return;$('messageInput').value='';window.enderCommand?.(text);submit(text);};
  window.addEventListener('ender-speech',e=>submit(e.detail));
  window.addEventListener('ender-caption',e=>{$('heardCaption').textContent=e.detail;});
  window.addEventListener('ender-debug',e=>log(e.detail.event,{code:e.detail.code||''}));
  for(const id of ['piperVoice','speed','textOnly'])$(id).onchange=()=>{remember();log('voice-settings-changed');};
  $('model').onchange=()=>{stop(false);history=[];remember();log('model-changed');};
  for(const id of ['endpoint','apiToken'])$(id).oninput=()=>{cancelConnect();stop();state.connected=false;phase('idle','Server changed · connect again');};
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){cancelConnect();stop();}});
  $('debugToggle').onclick=()=>{$('debugPanel').hidden=!$('debugPanel').hidden;};
  $('debugClear').onclick=()=>{logs.length=0;for(const key of Object.keys(metrics))delete metrics[key];$('debugLog').textContent='';$('debugMetrics').textContent='';};
  $('debugExport').onclick=()=>{
    const report={app:'Ender 2.0',time:new Date().toISOString(),speechRecognition:!!(window.SpeechRecognition||window.webkitSpeechRecognition),connected:state.connected,phase:state.phase,metrics,events:logs};
    const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='ender-debug.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  $('debugCheck').onclick=async()=>{
    const epoch=connectionEpoch; $('debugCheck').disabled=true;
    try{const response=await fetch('/api/health');if(!response.ok)throw new Error('Voice bridge is unavailable.');const result=await response.json();if(epoch!==connectionEpoch)return;$('debugHealth').textContent=`Bridge ${result.version} · Python ${result.python} · Piper ${result.piper}\nVoices ready: ${result.voices.filter(v=>v.ready).length}\nSpeech recognition: ${!!(window.SpeechRecognition||window.webkitSpeechRecognition)}`;await connect();log('checks-complete');}
    catch(error){$('debugHealth').textContent=error.message;log('checks-failed',{message:error.message});}
    finally{$('debugCheck').disabled=false;}
  };
  async function initialize(){
    const epoch=connectionEpoch;
    try{const r=await fetch('/api/voices');if(!r.ok)throw new Error('Voice bridge unavailable. Start the launcher.');const result=await r.json();if(epoch!==connectionEpoch)return;$('piperVoice').replaceChildren(...result.voices.map(name=>{const o=document.createElement('option');o.value=name;o.textContent=name;return o;}));if(result.voices.includes(saved.voice))$('piperVoice').value=saved.voice;if(!result.voices.length)throw new Error('No complete Piper voice installed. Run setup first.');await connect();}
    catch(error){if(epoch!==connectionEpoch)return;phase('error',error.message);log('startup-error',{message:error.message});}
  }
  initialize();
})();
