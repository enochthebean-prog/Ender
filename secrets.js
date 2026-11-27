/* Secret codes. In JARVIS mode, hold ALT and type a three digit code, then the
   passphrase. Each code opens a different place. All of them are animation. */
(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const auth = $('secretAuth'), shell = $('secret'), canvas = $('secretCanvas');
  if (!auth || !shell || !canvas) return;

  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, raf = 0, t0 = 0, mode = null;
  const api = window.ENDER_SECRETS = { open: name => enter(name), close: () => exit(), mode: null };
  const eye = () => (getComputedStyle(document.documentElement)
                      .getPropertyValue('--eye-rgb') || '53,230,208').trim();

  // ======================= the modes =======================
  const stars = [], drops = [];
  let destructAt = 0, destructDone = false, beat = 0;

  const MODES = {
    // ---- live camera as a glowing dot matrix ----
    '007': { pass:'EYESONLY', title:'Optical Surveillance', foot:'subject feed · esc to disengage',
      enter(){ this.off = document.createElement('canvas'); this.off.width = 96; this.off.height = 72; },
      draw(t, c){
        const v = $('cameraFeed'), cam = window.ENDER_CAMERA || {};
        if (!cam.on || !v || v.readyState < 2){
          ctx.fillStyle = 'rgba(255,107,107,.9)';
          ctx.font = '12px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.fillText('OPTIC OFFLINE — ENABLE CAMERA IN THE CONNECTION PANEL', W/2, H/2);
          return;
        }
        const o = this.off, oc = o.getContext('2d');
        oc.drawImage(v, 0, 0, o.width, o.height);
        const px = oc.getImageData(0, 0, o.width, o.height).data;
        const cw = W / o.width, ch = H / o.height, s = Math.min(cw, ch);
        const ox = (W - s*o.width)/2, oy = (H - s*o.height)/2;
        for (let y = 0; y < o.height; y++){
          for (let x = 0; x < o.width; x++){
            const i = (y*o.width + x)*4;
            const lum = (px[i]*0.3 + px[i+1]*0.6 + px[i+2]*0.1) / 255;
            if (lum < 0.08) continue;
            ctx.fillStyle = 'rgba(' + c + ',' + (lum*0.9).toFixed(3) + ')';
            const r = lum * s * 0.52;
            // mirrored, so it reads like a mirror rather than a stranger
            ctx.beginPath();
            ctx.arc(ox + (o.width-1-x)*s + s/2, oy + y*s + s/2, r, 0, 6.2832);
            ctx.fill();
          }
        }
        ctx.strokeStyle = 'rgba(' + c + ',.8)';
        ctx.lineWidth = 1;
        ctx.font = '10px ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(' + c + ',.9)';
        ctx.fillText('SUBJECT ' + (cam.present ? 'ACQUIRED' : 'NOT IN FRAME'), 20, H - 54);
        ctx.fillText('EYES ' + (cam.closed ? 'CLOSED' : 'OPEN') + '   BLINK ' + (cam.score||0).toFixed(2), 20, H - 38);
        if (cam.present){
          const S = window.ENDER || {};
          const bx = W/2 - (S.faceX||0) * W * 0.22, by = H/2 + (S.faceY||0) * H * 0.18;
          const b = Math.min(W,H) * 0.17;
          ctx.strokeRect(bx-b, by-b, b*2, b*2);
          ctx.fillText('LOCK', bx-b, by-b-6);
        }
      }
    },

    // ---- warp through a starfield ----
    '042': { pass:'DONTPANIC', title:'Deep Field Transit', foot:'improbability drive engaged · esc to disengage',
      enter(){ stars.length = 0; for (let i=0;i<420;i++) stars.push({x:Math.random()*2-1,y:Math.random()*2-1,z:Math.random()}); },
      draw(t, c){
        const speed = 0.4 + Math.sin(t*0.3)*0.18;
        ctx.lineCap = 'round';
        for (const s of stars){
          const pz = s.z;
          s.z -= speed * 0.016;
          if (s.z <= 0.02){ s.x = Math.random()*2-1; s.y = Math.random()*2-1; s.z = 1; continue; }
          const k = 0.5 / s.z, pk = 0.5 / pz;
          const x1 = W/2 + s.x*W*k,  y1 = H/2 + s.y*H*k;
          const x0 = W/2 + s.x*W*pk, y0 = H/2 + s.y*H*pk;
          const a = Math.min(1, (1 - s.z) * 1.2);
          ctx.strokeStyle = 'rgba(' + c + ',' + a.toFixed(3) + ')';
          ctx.lineWidth = Math.max(0.5, (1 - s.z) * 2.4);
          ctx.beginPath(); ctx.moveTo(x0,y0); ctx.lineTo(x1,y1); ctx.stroke();
        }
        ctx.font = '11px ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(' + c + ',.85)';
        ctx.fillText('VELOCITY  ' + (speed*742).toFixed(0) + ' C', 20, H - 54);
        ctx.fillText('BEARING   ' + ((t*7)%360).toFixed(1) + '°', 20, H - 38);
        ctx.fillText('ANSWER    42', 20, H - 22);
      }
    },

    // ---- cascading signal ----
    // One column in here is not noise. Every so often a single drop spells out
    // the way into 360, falls slowly enough to read, and is gone.
    '101': { pass:'WHITERABBIT', title:'Signal Cascade', foot:'follow it · esc to disengage',
      enter(){ drops.length = 0; const cols = Math.floor(W/14);
               for (let i=0;i<cols;i++) drops.push({x:i*14+7, y:Math.random()*-H, v:120+Math.random()*260, n:8+Math.random()*18});
               this.next = 6; },
      draw(t, c, dt){
        ctx.font = '13px ui-monospace, monospace';
        ctx.textAlign = 'center';
        const SECRET = 'ALT360-OPENWIDE';
        if (t > this.next && !drops.some(d => d.msg)){
          this.next = t + 26;
          const d = drops[(Math.random()*drops.length)|0];
          if (d){ d.msg = SECRET; d.y = -40; d.v = 46; d.n = SECRET.length; }
        }
        for (const d of drops){
          d.y += d.v * dt;
          if (d.y - d.n*15 > H){
            if (d.msg){ d.msg = null; d.n = 8+Math.random()*18; }
            d.y = Math.random()*-200; d.v = 120+Math.random()*260;
          }
          for (let i=0;i<d.n;i++){
            const y = d.y - i*15;
            if (y < 0 || y > H) continue;
            const a = (1 - i/d.n) * 0.9;
            if (d.msg){
              // read top to bottom: the head of the drop is the last letter
              const ch = d.msg[d.msg.length - 1 - i];
              ctx.fillStyle = i === 0 ? 'rgba(220,255,245,1)' : 'rgba(' + c + ',' + Math.max(.45, a).toFixed(3) + ')';
              ctx.fillText(ch || ' ', d.x, y);
            } else {
              ctx.fillStyle = i === 0 ? 'rgba(220,255,245,.95)' : 'rgba(' + c + ',' + a.toFixed(3) + ')';
              ctx.fillText(String.fromCharCode(0x30A0 + ((Math.random()*96)|0)), d.x, y);
            }
          }
        }
      }
    },

    // ---- inside him. the code for this one only appears in the rain ----
    '360': { pass:'OPENWIDE', title:'Internal Schematic', foot:'click a subsystem · esc to disengage',
      enter(){ this.sel = null; this.poked = 0; if (window.enderExpress) window.enderExpress('suspicious'); },
      exit(){ if (window.enderExpress) window.enderExpress('neutral'); },
      boxes(){
        const w = Math.min(W*0.19, 230), h = 78, cx = W/2, cy = H/2;
        const r = Math.min(W,H) * 0.31;
        const defs = [
          ['OPTIC ARRAY',   -1.15], ['AUDIO BRIDGE',  -0.45],
          ['LANGUAGE CORE',  0.35], ['VOICE SYNTH',    1.05],
          ['AFFECT ENGINE',  1.95], ['CHRONOMETER',    2.65],
          ['POWER BUS',      3.45]
        ];
        return defs.map(([name, a]) => ({
          name, x: cx + Math.cos(a)*r*1.5 - w/2, y: cy + Math.sin(a)*r - h/2, w, h
        }));
      },
      readout(name){
        const S = window.ENDER||{}, V = window.ENDER_VOICE||{}, C = window.ENDER_CAMERA||{};
        switch(name){
          case 'OPTIC ARRAY':   return [C.on?'ONLINE':'OFFLINE', C.present?'SUBJECT LOCKED':'NO SUBJECT', 'BLINKS '+(C.blinks||0)];
          case 'AUDIO BRIDGE':  return [S.listenMode?'LISTENING':'STANDBY', S.hearing?'VOICE DETECTED':'QUIET', 'CH 1 · 16 KHZ'];
          case 'LANGUAGE CORE': return [V.connected?'ONLINE':'NO LINK', (($('model')||{}).value||'—').split('/').pop().slice(0,16), 'PHASE '+(V.phase||'idle').toUpperCase()];
          case 'VOICE SYNTH':   return [($('textOnly')&&$('textOnly').checked)?'MUTED':'PIPER', (($('piperVoice')||{}).value||'—').slice(0,18), 'RATE '+(($('speed')||{}).value||'1')+'x'];
          case 'AFFECT ENGINE': return [(S.mood||'—').toUpperCase(), 'GAZE '+(S.gx||0).toFixed(2)+' '+(S.gy||0).toFixed(2), S.game?'GAME ACTIVE':'IDLE'];
          case 'CHRONOMETER':   return [new Date().toLocaleTimeString(), 'AMERICA/NEW_YORK', 'UPTIME '+Math.round(S.t||0)+'s'];
          default:              return ['NOMINAL', 'DRAW 4.1 W', 'THERMAL OK'];
        }
      },
      draw(t, c){
        const cx = W/2, cy = H/2;
        const bs = this.boxes();
        ctx.lineWidth = 1;
        // spine
        ctx.strokeStyle='rgba('+c+',.25)';
        ctx.beginPath(); ctx.arc(cx,cy,Math.min(W,H)*0.11,0,6.2832); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx,cy,Math.min(W,H)*0.125+Math.sin(t*2)*3,0,6.2832); ctx.stroke();
        ctx.font='10px ui-monospace, monospace'; ctx.textAlign='center';
        ctx.fillStyle='rgba('+c+',.8)'; ctx.fillText('ENDER', cx, cy-4);
        ctx.fillStyle='rgba('+c+',.45)'; ctx.fillText('rev 2.0', cx, cy+12);
        for (const b of bs){
          const mid = { x:b.x+b.w/2, y:b.y+b.h/2 };
          ctx.strokeStyle='rgba('+c+',' + (this.sel===b.name?'.8':'.25') + ')';
          ctx.beginPath(); ctx.moveTo(cx,cy); ctx.lineTo(mid.x,mid.y); ctx.stroke();
          ctx.fillStyle = this.sel===b.name ? 'rgba('+c+',.14)' : 'rgba('+c+',.05)';
          ctx.fillRect(b.x,b.y,b.w,b.h);
          ctx.strokeStyle='rgba('+c+',' + (this.sel===b.name?'.9':'.45') + ')';
          ctx.strokeRect(b.x,b.y,b.w,b.h);
          ctx.textAlign='left';
          ctx.fillStyle='rgba('+c+',.6)'; ctx.fillText(b.name, b.x+10, b.y+18);
          const rows = this.readout(b.name);
          ctx.fillStyle='rgba('+c+',.95)';
          rows.forEach((r,i)=>ctx.fillText(String(r).toUpperCase(), b.x+10, b.y+36+i*15));
        }
        if (this.poked > 0) this.poked -= 0.016;
      },
      click(x, y){
        for (const b of this.boxes()){
          if (x>=b.x && x<=b.x+b.w && y>=b.y && y<=b.y+b.h){
            this.sel = b.name;
            this.poked = 1;
            if (window.enderExpress){
              window.enderExpress(b.name === 'LANGUAGE CORE' ? 'scared'
                                : b.name === 'POWER BUS' ? 'surprised' : 'suspicious');
            }
            return;
          }
        }
        this.sel = null;
      }
    },

    // ---- it gets loud ----
    '303': { pass:'LOUDER', title:'Resonance Chamber', foot:'esc to disengage',
      enter(){ beat = 0; this.next = 0; this.hue = 0;
               const s = document.getElementById('stage'); if (s) s.classList.remove('bombing'); },
      exit(){ if (window.enderExpress) window.enderExpress('neutral'); },
      draw(t, c){
        if (t > this.next){                       // four on the floor
          this.next = t + 0.46; beat++;
          const names = ['red','gold','green','blue','purple','pink'];
          if (window.enderExpress) window.enderExpress(names[beat % names.length]);
          if (beat % 4 === 1 && window.enderExpress) window.enderExpress('excited');
          if (beat % 8 === 0 && window.enderExpress) window.enderExpress('dance');
        }
        const phase = 1 - Math.min(1, (t - (this.next - 0.46)) / 0.46);
        const R = Math.min(W,H) * (0.12 + phase * 0.5);
        ctx.strokeStyle = 'rgba(' + c + ',' + (phase*0.85).toFixed(3) + ')';
        ctx.lineWidth = 2 + phase*10;
        ctx.beginPath(); ctx.arc(W/2, H/2, R, 0, 6.2832); ctx.stroke();
        for (let i=0;i<48;i++){
          const a = i/48*6.2832 + t*0.6;
          const len = 30 + Math.abs(Math.sin(i*1.7 + t*6)) * 90 * (0.4+phase);
          ctx.strokeStyle = 'rgba(' + c + ',' + (0.25+phase*0.5).toFixed(3) + ')';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(W/2 + Math.cos(a)*(R+8), H/2 + Math.sin(a)*(R+8));
          ctx.lineTo(W/2 + Math.cos(a)*(R+8+len), H/2 + Math.sin(a)*(R+8+len));
          ctx.stroke();
        }
      }
    },

    // ---- a very serious countdown ----
    '000': { pass:'GOODBYE', title:'Terminal Sequence', foot:'',
      enter(){ destructAt = 0; destructDone = false; },
      draw(t, c){
        if (!destructAt) destructAt = t + 10;
        const left = destructAt - t;
        if (left > 0){
          const flash = Math.sin(t*9) > 0;
          ctx.fillStyle = flash ? 'rgba(255,60,60,.10)' : 'rgba(255,60,60,.03)';
          ctx.fillRect(0,0,W,H);
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(255,90,90,.95)';
          ctx.font = '700 ' + Math.round(Math.min(W,H)*0.3) + 'px ui-monospace, monospace';
          ctx.fillText(Math.ceil(left).toString(), W/2, H/2 + Math.min(W,H)*0.1);
          ctx.font = '14px ui-monospace, monospace';
          ctx.fillText('CORE OVERLOAD IMMINENT', W/2, H*0.2);
          ctx.font = '11px ui-monospace, monospace';
          ctx.fillStyle = 'rgba(255,90,90,.6)';
          ctx.fillText('ALL PERSONNEL EVACUATE', W/2, H*0.2 + 24);
        } else {
          if (!destructDone){
            destructDone = true;
            if (window.enderExpress) window.enderExpress('laugh');
          }
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(' + c + ',.95)';
          ctx.font = '700 ' + Math.round(Math.min(W,H)*0.09) + 'px ui-monospace, monospace';
          ctx.fillText('JUST KIDDING', W/2, H/2);
          ctx.font = '12px ui-monospace, monospace';
          ctx.fillStyle = 'rgba(' + c + ',.6)';
          ctx.fillText('you really pressed it · esc to disengage', W/2, H/2 + 34);
        }
      }
    }
  };

  // ---------------- deep scan: he scans you ----------------
  // Phases: align -> sweep -> analyse -> verdict. The mesh is the 478 points
  // the model has been producing all along, finally drawn.
  // The camera frame is 4:3. Matching that here keeps the mesh undistorted and
  // puts hands where they actually are relative to the face.
  function faceBox(){
    const w = Math.min(W * 0.52, H * 0.82 * 4/3);
    const h = w * 3/4;
    return { x:(W - w)/2 - W*0.06, y:(H - h)/2, w, h };
  }

  // thumb, index, middle, ring, pinky: tip further from the wrist than the joint
  const TIPS = [4,8,12,16,20], PIPS = [3,6,10,14,18];
  function fingersUp(hand){
    const w = hand[0];
    const far = i => Math.hypot(hand[i].x - w.x, hand[i].y - w.y);
    let n = 0;
    for (let i = 0; i < 5; i++) if (far(TIPS[i]) > far(PIPS[i]) * 1.08) n++;
    return n;
  }
  function gestureName(n){
    return ['fist','pointing','peace','three','four','open palm'][n] || 'unclear';
  }

  // MediaPipe gives faces a 2,600-triangle tessellation but hands only a
  // 21-point skeleton, so the surface has to be built here. Each finger gets a
  // tapered strip either side of its bones, plus a fan across the palm.
  const FINGERS = [[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]];
  const TAPER = [0.55, 0.42, 0.31, 0.19];        // narrower toward the tip
  function handMesh(hand, b){
    const P = i => pt(hand[i], b);
    const tris = [];
    // scale the whole thing off the span of the knuckles, so it tracks distance
    const wide = Math.hypot(P(5).x - P(17).x, P(5).y - P(17).y) * 0.26 || 4;
    for (const finger of FINGERS){
      const pts = finger.map(P);
      const left = [], right = [];
      for (let i = 0; i < pts.length; i++){
        const a = pts[Math.max(0, i-1)], z = pts[Math.min(pts.length-1, i+1)];
        let dx = z.x - a.x, dy = z.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        dx /= len; dy /= len;                     // unit along the bone
        const w = wide * TAPER[i];
        left.push({ x: pts[i].x - dy*w, y: pts[i].y + dx*w });   // perpendicular
        right.push({ x: pts[i].x + dy*w, y: pts[i].y - dx*w });
      }
      for (let i = 0; i < pts.length - 1; i++){
        tris.push([left[i], right[i], left[i+1]]);
        tris.push([right[i], right[i+1], left[i+1]]);
      }
    }
    // Palm, subdivided through a midpoint row. A plain fan from the wrist
    // leaves four long slivers that read as empty next to the fingers.
    const wrist = P(0), knuckles = [1,5,9,13,17].map(P);
    const mids = knuckles.map(k => ({ x:(wrist.x + k.x)/2, y:(wrist.y + k.y)/2 }));
    for (let i = 0; i < knuckles.length - 1; i++){
      tris.push([wrist, mids[i], mids[i+1]]);
      tris.push([mids[i], knuckles[i], mids[i+1]]);
      tris.push([knuckles[i], knuckles[i+1], mids[i+1]]);
    }
    tris.push([P(5), P(9), P(13)]);               // band across the knuckles
    tris.push([P(5), P(13), P(17)]);
    return tris;
  }
  function pt(lm, b){ return { x: b.x + (1 - lm.x) * b.w, y: b.y + lm.y * b.h }; }  // mirrored

  function headAngles(m){
    if (!m || !m.data) return null;
    const d = m.data;                      // column-major 4x4
    const yaw   = Math.atan2(-d[8], Math.hypot(d[9], d[10])) * 180/Math.PI;
    const pitch = Math.atan2(d[9], d[10]) * 180/Math.PI;
    const roll  = Math.atan2(d[4], d[0]) * 180/Math.PI;
    return { yaw, pitch, roll };
  }
  function topExpression(b){
    if (!b) return 'neutral';
    const watch = { mouthSmileLeft:'smiling', browInnerUp:'curious', browDownLeft:'frowning',
                    jawOpen:'mouth open', eyeSquintLeft:'squinting', mouthPucker:'pursed',
                    cheekPuff:'puffed', noseSneerLeft:'sneering' };
    let best = 'neutral', score = 0.16;
    for (const k in watch){ if ((b[k]||0) > score){ score = b[k]; best = watch[k]; } }
    return best;
  }

  const scan = { phase:'align', at:0, verdict:'', asking:false, held:0, reveal:0 };

  async function askVerdict(facts){
    scan.asking = true;
    scan.verdict = 'ANALYSING…';
    try {
      const endpoint = ($('endpoint') && $('endpoint').value.trim()) || 'http://localhost:1234';
      const model = $('model') && $('model').value;
      if (!model) throw new Error('no model');
      const r = await fetch('/api/chat', { method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ endpoint, model, messages:[{ role:'user', content:
          'You just ran a face scan on the person in front of you. The readings: ' + facts +
          '. In two short smug sentences, tell them what you have concluded about them. ' +
          'Be playful and a little too pleased with yourself. No tags, plain text.' }] }) });
      const j = await r.json();
      scan.verdict = (j.text || 'INCONCLUSIVE').replace(/\s+/g,' ').trim().slice(0, 240);
      if (!($('textOnly') && $('textOnly').checked)){
        fetch('/api/speak', { method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ text: scan.verdict, voice: ($('piperVoice')||{}).value || 'en_US-lessac-medium',
                                 speed: Number(($('speed')||{}).value || 1) }) })
          .then(res => res.ok ? res.blob() : null)
          .then(b => { if (b) new Audio(URL.createObjectURL(b)).play().catch(()=>{}); })
          .catch(()=>{});
      }
      if (window.enderExpress) window.enderExpress('proud');
    } catch(err){
      scan.verdict = 'SUBJECT UNREADABLE · LANGUAGE CORE OFFLINE';
    }
  }

  const DEEPSCAN = { pass:'HOLDSTILL', title:'Deep Scan', foot:'hold still · esc to disengage',
    enter(){
      scan.phase='align'; scan.at=0; scan.verdict=''; scan.asking=false; scan.held=0; scan.reveal=0;
      if (window.ENDER_CAMERA) window.ENDER_CAMERA.wantHands = true;   // second model, on demand
    },
    exit(){ if (window.ENDER_CAMERA) window.ENDER_CAMERA.wantHands = false; },
    draw(t, c, dt){
      const cam = window.ENDER_CAMERA || {};
      const b = faceBox();
      ctx.font = '10px ui-monospace, monospace';
      ctx.textAlign = 'left';

      if (!cam.on){
        ctx.fillStyle = 'rgba(255,107,107,.9)'; ctx.textAlign='center';
        ctx.fillText('OPTIC OFFLINE — ENABLE CAMERA IN THE CONNECTION PANEL', W/2, H/2);
        return;
      }

      // faint video so you can line yourself up
      const v = $('cameraFeed');
      if (v && v.readyState >= 2){
        ctx.save(); ctx.globalAlpha = .12; ctx.translate(b.x + b.w, b.y); ctx.scale(-1, 1);
        ctx.drawImage(v, 0, 0, b.w, b.h); ctx.restore();
      }

      // say plainly when a model is missing, instead of just drawing nothing
      const missing = [];
      if (!cam.poseLinks) missing.push('BODY');
      if (!cam.handLinks) missing.push('HANDS');
      if (missing.length){
        ctx.fillStyle='rgba(255,107,107,.85)'; ctx.textAlign='center';
        ctx.fillText(missing.join(' + ') + ' MODEL NOT LOADED — PRESS D FOR DETAIL', W/2, H - 18);
        ctx.textAlign='left';
      }

      if (!cam.present || !cam.landmarks){
        scan.phase='align'; scan.held=0; scan.reveal=0;
        ctx.strokeStyle='rgba('+c+',.5)'; ctx.setLineDash([6,6]);
        ctx.strokeRect(b.x,b.y,b.w,b.h); ctx.setLineDash([]);
        ctx.fillStyle='rgba('+c+',.8)'; ctx.textAlign='center';
        ctx.fillText('ALIGN FACE WITH RETICLE', W/2, b.y - 14);
        return;
      }

      if (scan.phase === 'align'){
        scan.held += dt;
        ctx.strokeStyle='rgba('+c+',.8)'; ctx.strokeRect(b.x,b.y,b.w,b.h);
        ctx.fillStyle='rgba('+c+',.9)'; ctx.textAlign='center';
        const bits = ['SUBJECT ACQUIRED · HOLDING ' + scan.held.toFixed(1) + 's'];
        bits.push(cam.pose ? 'BODY LOCKED' : 'STEP BACK FOR FULL BODY');
        if (cam.hands && cam.hands.length) bits.push(cam.hands.length + ' HAND(S)');
        ctx.fillText(bits.join('  ·  '), W/2, b.y - 14);
        if (scan.held > 1.2){ scan.phase='sweep'; scan.at=t; if (window.enderExpress) window.enderExpress('focused'); }
      }

      const lms = cam.landmarks;
      if (scan.phase === 'sweep'){
        scan.reveal = Math.min(1, (t - scan.at) / 3.2);
        if (scan.reveal >= 1){ scan.phase='analyse'; scan.at=t; }
      } else if (scan.phase !== 'align'){ scan.reveal = 1; }

      // --- the mesh, revealed down to the scanline ---
      const cut = b.y + b.h * scan.reveal;
      if (cam.tess && scan.phase !== 'align'){
        ctx.strokeStyle='rgba('+c+',.30)'; ctx.lineWidth=.6; ctx.beginPath();
        for (const e of cam.tess){
          const a = lms[e.start], z = lms[e.end];
          if (!a || !z) continue;
          const p = pt(a,b), q = pt(z,b);
          if (p.y > cut || q.y > cut) continue;
          ctx.moveTo(p.x,p.y); ctx.lineTo(q.x,q.y);
        }
        ctx.stroke();
      }
      if (scan.phase !== 'align'){
        ctx.fillStyle='rgba('+c+',.75)';
        for (let i=0;i<lms.length;i+=3){
          const p = pt(lms[i],b);
          if (p.y > cut) continue;
          ctx.fillRect(p.x-.6,p.y-.6,1.2,1.2);
        }
      }

      // --- body: 33 points, drawn heaviest since it is the frame everything hangs on ---
      if (scan.phase !== 'align' && cam.pose && cam.poseLinks){
        const P = cam.pose;
        ctx.strokeStyle='rgba('+c+',.7)'; ctx.lineWidth=2.4; ctx.beginPath();
        for (const e of cam.poseLinks){
          const a = P[e.start], z = P[e.end];
          if (!a || !z) continue;
          if ((a.visibility != null && a.visibility < 0.5) || (z.visibility != null && z.visibility < 0.5)) continue;
          const p = pt(a,b), q = pt(z,b);
          if (p.y > cut || q.y > cut) continue;
          ctx.moveTo(p.x,p.y); ctx.lineTo(q.x,q.y);
        }
        ctx.stroke();
        for (let i=0;i<P.length;i++){
          const lm = P[i];
          if (lm.visibility != null && lm.visibility < 0.5) continue;
          const p = pt(lm,b);
          if (p.y > cut) continue;
          ctx.fillStyle='rgba(220,255,250,.9)';
          ctx.beginPath(); ctx.arc(p.x,p.y,2.2,0,6.2832); ctx.fill();
        }
      }

      // --- hands: mesh first, then the skeleton brighter on top of it ---
      if (scan.phase !== 'align' && cam.hands && cam.handLinks){
        cam.hands.forEach((hand, hi) => {
          const tris = handMesh(hand, b);
          ctx.strokeStyle='rgba('+c+',.32)'; ctx.lineWidth=.6; ctx.beginPath();
          for (const t of tris){
            if (t[0].y > cut || t[1].y > cut || t[2].y > cut) continue;
            ctx.moveTo(t[0].x,t[0].y); ctx.lineTo(t[1].x,t[1].y);
            ctx.lineTo(t[2].x,t[2].y); ctx.closePath();
          }
          ctx.stroke();
          ctx.fillStyle='rgba('+c+',.05)';
          ctx.beginPath();
          for (const t of tris){
            if (t[0].y > cut || t[1].y > cut || t[2].y > cut) continue;
            ctx.moveTo(t[0].x,t[0].y); ctx.lineTo(t[1].x,t[1].y);
            ctx.lineTo(t[2].x,t[2].y); ctx.closePath();
          }
          ctx.fill();

          ctx.strokeStyle='rgba('+c+',.85)'; ctx.lineWidth=1.6; ctx.beginPath();
          for (const e of cam.handLinks){
            const a = hand[e.start], z = hand[e.end];
            if (!a || !z) continue;
            const p = pt(a,b), q = pt(z,b);
            if (p.y > cut || q.y > cut) continue;
            ctx.moveTo(p.x,p.y); ctx.lineTo(q.x,q.y);
          }
          ctx.stroke();
          for (let i=0;i<hand.length;i++){
            const p = pt(hand[i],b);
            if (p.y > cut) continue;
            const joint = TIPS.indexOf(i) >= 0;
            ctx.fillStyle = joint ? 'rgba(220,255,250,.95)' : 'rgba('+c+',.8)';
            ctx.beginPath(); ctx.arc(p.x,p.y, joint?2.6:1.7, 0, 6.2832); ctx.fill();
          }
          const wrist = pt(hand[0], b);
          if (wrist.y <= cut){
            const side = (cam.handSides && cam.handSides[hi]) || '?';
            ctx.fillStyle='rgba('+c+',.75)';
            ctx.font='9px ui-monospace, monospace'; ctx.textAlign='center';
            ctx.fillText(side.toUpperCase() + ' · ' + gestureName(fingersUp(hand)).toUpperCase(), wrist.x, wrist.y + 16);
            ctx.font='10px ui-monospace, monospace';
          }
        });
      }
      if (scan.phase === 'sweep'){
        const grad = ctx.createLinearGradient(0,cut-30,0,cut+6);
        grad.addColorStop(0,'rgba('+c+',0)'); grad.addColorStop(1,'rgba('+c+',.35)');
        ctx.fillStyle=grad; ctx.fillRect(b.x-20,cut-30,b.w+40,36);
        ctx.strokeStyle='rgba(220,255,250,.95)'; ctx.lineWidth=1.5;
        ctx.beginPath(); ctx.moveTo(b.x-20,cut); ctx.lineTo(b.x+b.w+20,cut); ctx.stroke();
        ctx.fillStyle='rgba('+c+',.9)'; ctx.textAlign='center';
        ctx.fillText('SCANNING · ' + Math.round(scan.reveal*100) + '%', W/2, b.y - 14);
      }

      // --- annotations ---
      if (scan.phase === 'analyse' || scan.phase === 'verdict'){
        const ang = headAngles(cam.matrix);
        const hs = cam.hands || [];
        const P = cam.pose;
        const seen = P ? P.filter(l => l.visibility == null || l.visibility >= 0.5).length : 0;
        // shoulders are 11 and 12; their span is a rough build/distance cue
        let posture = '—';
        if (P && P[11] && P[12]){
          const span = Math.hypot(P[11].x-P[12].x, P[11].y-P[12].y);
          const tilt = Math.abs(P[11].y - P[12].y);
          posture = tilt > span*0.18 ? 'LEANING' : 'SQUARE';
        }
        const rows = [
          ['EXPRESSION', topExpression(cam.blend)],
          ['BLINK RATE', (cam.blinkRate||0) + ' / MIN'],
          ['EYE CONTACT', cam.seenSince ? ((performance.now()-cam.seenSince)/1000).toFixed(1)+'s' : '0.0s'],
          ['YAW', ang ? ang.yaw.toFixed(1)+'°' : '—'],
          ['SMILE', ((cam.blend&&cam.blend.mouthSmileLeft)||0).toFixed(2)],
          ['BODY', P ? seen + ' / 33 POINTS' : 'NOT DETECTED'],
          ['POSTURE', posture],
          ['HANDS', hs.length ? hs.length + ' · ' + (cam.handSides||[]).join('+') : 'NONE RAISED'],
          ['GESTURE', hs.length ? hs.map(h => gestureName(fingersUp(h))).join(' / ') : '—'],
          ['LANDMARKS', lms.length + (P?' + '+P.length:'') + (hs.length ? ' + ' + hs.length*21 : '')]
        ];
        ctx.textAlign='left';
        rows.forEach((r,i) => {
          const y = b.y + 18 + i*23;
          const x = b.x + b.w + 26;
          ctx.strokeStyle='rgba('+c+',.35)'; ctx.lineWidth=1;
          ctx.beginPath(); ctx.moveTo(b.x+b.w, y-4); ctx.lineTo(x-10, y-4); ctx.stroke();
          ctx.fillStyle='rgba('+c+',.5)'; ctx.fillText(r[0], x, y-8);
          ctx.fillStyle='rgba('+c+',1)'; ctx.font='13px ui-monospace, monospace';
          ctx.fillText(String(r[1]).toUpperCase(), x, y+9);
          ctx.font='10px ui-monospace, monospace';
        });
        if (scan.phase === 'analyse' && t - scan.at > 1.6){
          scan.phase = 'verdict';
          askVerdict(rows.map(r => r[0].toLowerCase()+' '+r[1]).join(', '));
        }
      }

      if (scan.phase === 'verdict'){
        ctx.textAlign='center';
        ctx.fillStyle='rgba('+c+',.55)';
        ctx.fillText('ASSESSMENT', W/2, H - 76);
        ctx.font='13px ui-monospace, monospace';
        ctx.fillStyle='rgba('+c+',.95)';
        const words = (scan.verdict||'').split(' ');
        const lines = []; let line = '';
        for (const w of words){ if ((line+' '+w).length > 74){ lines.push(line); line = w; } else line = line ? line+' '+w : w; }
        if (line) lines.push(line);
        lines.slice(-3).forEach((l,i) => ctx.fillText(l, W/2, H - 54 + i*18));
        ctx.font='10px ui-monospace, monospace';
      }
    }
  };

  MODES['555'] = DEEPSCAN;

  // bomber mode lives in its own file; this just unlocks it
  const BOMBER = { combo:'014', pass:'LETSGOGAMBLING' };

  // ======================= shell =======================
  function size(){
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    canvas.width = W*dpr; canvas.height = H*dpr;
    ctx.setTransform(dpr,0,0,dpr,0,0);
  }

  function frame(now){
    raf = requestAnimationFrame(frame);
    if (!mode) return;
    if (!t0) t0 = now;
    const t = (now - t0)/1000;
    const dt = Math.min(0.05, (now - (frame.last || now))/1000);
    frame.last = now;
    ctx.clearRect(0,0,W,H);
    try { MODES[mode].draw(t, eye(), dt); } catch(err){ /* a dropped frame is not fatal */ }
  }

  function enter(code){
    mode = code; api.mode = code; t0 = 0; frame.last = 0;
    shell.hidden = false;
    document.body.classList.add('bombing');          // reuse: hides the ordinary chrome
    document.getElementById('stage').classList.add('bombing');
    size();
    const m = MODES[code];
    $('secretTitle').textContent = m.title;
    $('secretFoot').textContent = m.foot || 'esc to disengage';
    if (m.enter) m.enter();
  }
  function exit(){
    const m = mode && MODES[mode];
    if (m && m.exit) m.exit();
    mode = null; api.mode = null;
    shell.hidden = true;
    document.body.classList.remove('bombing');
    document.getElementById('stage').classList.remove('bombing');
  }

  // ======================= the way in =======================
  let typed = '', pending = null;
  function ask(target){
    pending = target;
    auth.hidden = false;
    $('secretMsg').textContent = '';
    const f = $('secretPass'); f.value = '';
    setTimeout(() => f.focus(), 50);
  }
  function closeAuth(){ auth.hidden = true; $('secretPass').value = ''; pending = null; }

  addEventListener('keydown', e => {
    if (e.key === 'Escape'){
      if (!auth.hidden){ closeAuth(); return; }
      if (mode){ exit(); return; }
    }
    if (!e.altKey || mode || !auth.hidden) return;
    if (!/^[0-9]$/.test(e.key)){ typed = ''; return; }
    if (!(window.ENDER_HUD && window.ENDER_HUD.on)) return;   // only from JARVIS mode
    e.preventDefault();
    typed = (typed + e.key).slice(-3);
    if (MODES[typed]) ask(typed);
    else if (typed === BOMBER.combo) ask('bomber');
  });

  $('secretPass').addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape'){ closeAuth(); return; }
    if (e.key !== 'Enter') return;
    const want = pending === 'bomber' ? BOMBER.pass : (MODES[pending] && MODES[pending].pass);
    if ($('secretPass').value.trim().toUpperCase() === want){
      const target = pending;
      closeAuth();
      typed = '';
      if (target === 'bomber'){ if (window.ENDER_BOMBER && window.ENDER_BOMBER.open) window.ENDER_BOMBER.open(); }
      else enter(target);
    } else {
      $('secretMsg').textContent = 'AUTHORIZATION REJECTED';
      $('secretPass').value = '';
      auth.classList.remove('deny'); void auth.offsetWidth; auth.classList.add('deny');
    }
  });

  canvas.addEventListener('pointerdown', e => {
    const m = mode && MODES[mode];
    if (!m || !m.click) return;
    const r = canvas.getBoundingClientRect();
    m.click(e.clientX - r.left, e.clientY - r.top);
  });

  addEventListener('resize', () => { if (mode) size(); });
  raf = requestAnimationFrame(frame);
})();
