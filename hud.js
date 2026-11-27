/* JARVIS mode: a heads-up frame around Ender's eyes.
   Every readout is real state pulled from the running app - no decorative
   filler. Text refreshes 4x a second so it never competes with the 60fps face. */
(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const hud = $('hud');
  if (!hud) return;

  const state = window.ENDER_HUD = { on:false };
  const set = (id, text, warn) => {
    const el = $(id);
    if (!el) return;
    if (el.textContent !== text) el.textContent = text;
    el.classList.toggle('warn', !!warn);
  };

  // ---- frame ticks: small glowing marks along the border ----------------
  (function ticks(){
    const frame = $('hudFrame');
    if (!frame) return;
    for (let i = 0; i < 24; i++){
      const t = document.createElement('div');
      t.className = 'tick';
      const along = 6 + (i % 12) * 7.6;
      const long = i % 4 === 0;
      if (i < 12){                                   // top edge
        t.style.left = along + '%'; t.style.top = '0';
        t.style.width = '1px'; t.style.height = (long ? 9 : 4) + 'px';
      } else {                                       // bottom edge
        t.style.left = along + '%'; t.style.bottom = '0';
        t.style.width = '1px'; t.style.height = (long ? 9 : 4) + 'px';
      }
      frame.appendChild(t);
    }
  })();

  // ---- frames per second, measured rather than claimed -------------------
  let frames = 0, fpsAt = performance.now(), fps = 0;
  (function count(){ frames++; requestAnimationFrame(count); })();

  const pad = n => (n < 10 ? '0' : '') + n;
  const ms  = v => (v == null ? '—' : Math.round(v) + ' MS');

  function refresh(){
    const now = performance.now();
    if (now - fpsAt >= 1000){ fps = Math.round(frames * 1000 / (now - fpsAt)); frames = 0; fpsAt = now; }
    if (!state.on) return;

    const S   = window.ENDER || {};
    const V   = window.ENDER_VOICE || {};
    const C   = window.ENDER_CAMERA || {};
    const met = V.metrics || {};

    // --- system -----------------------------------------------------------
    const model = ($('model') && $('model').value) || '';
    set('hudModel', V.connected && model ? model.split('/').pop().slice(0,18) : 'OFFLINE', !V.connected);
    set('hudBridge', V.connected ? 'ONLINE' : 'NO LINK', !V.connected);
    const textOnly = $('textOnly') && $('textOnly').checked;
    set('hudVoice', textOnly ? 'TEXT ONLY' : 'PIPER TTS');
    set('hudFps', fps ? fps + ' FPS' : '—', fps && fps < 30);

    // --- sensors ----------------------------------------------------------
    set('hudMic', S.listenMode ? (V.paused ? 'PAUSED' : (S.hearing ? 'HEARING' : 'LISTENING')) : 'STANDBY');
    set('hudOptic', C.on ? (C.present ? 'TRACKING' : 'SEARCHING') : 'OFFLINE');
    set('hudSubject', C.on ? (C.present ? 'PRESENT' : 'ABSENT') : '—');
    set('hudBlink', C.on ? (C.closed ? 'CLOSED' : (C.score != null ? C.score.toFixed(2) : '0.00')) : '—');

    // --- affect -----------------------------------------------------------
    set('hudMood', (S.mood || '—').toUpperCase());
    let chroma = 'TEAL';
    if (S.colTarget){
      const p = { teal:'53,230,208', blue:'64,140,255', purple:'176,96,255', green:'92,240,126',
                  red:'255,86,86', gold:'255,196,64', pink:'255,110,199', white:'224,246,255' };
      const key = Object.keys(p).find(k => p[k] === S.colTarget.join(','));
      chroma = (key || 'custom').toUpperCase();
    }
    set('hudChroma', chroma);
    set('hudPhase', (V.phase || 'idle').toUpperCase());
    const gx = S.gx == null ? 0 : S.gx, gy = S.gy == null ? 0 : S.gy;
    set('hudGaze', (gx >= 0 ? '+' : '') + gx.toFixed(2) + ' ' + (gy >= 0 ? '+' : '') + gy.toFixed(2));

    // --- telemetry --------------------------------------------------------
    set('hudFirst', ms(met.firstText));
    set('hudGen',   ms(met.generation));
    set('hudSynth', ms(met.lastSynthesis));
    let act = 'IDLE';
    if (S.game) act = (S.game.name === 'rps' ? 'RPS ' + S.rps.w + '-' + S.rps.l
                      : S.game.name === 'simon' ? 'MEMORY R' + S.game.seq.length
                      : S.game.name.toUpperCase());
    set('hudAct', act);

    // --- title + alert ----------------------------------------------------
    const d = new Date();
    set('hudTitle', 'local companion · ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()));

    let alert = 'ALL SYSTEMS NOMINAL', bad = false;
    if (!V.connected){ alert = 'LANGUAGE MODEL OFFLINE'; bad = true; }
    else if (C.error){ alert = 'OPTIC FAULT · ' + C.error.toUpperCase(); bad = true; }
    else if (fps && fps < 30){ alert = 'RENDER DEGRADED'; bad = true; }
    else if (S.game && S.game.name === 'stare'){ alert = 'STARING CONTEST ENGAGED · DO NOT BLINK'; }
    else if (V.phase === 'thinking'){ alert = 'PROCESSING'; }
    else if (V.phase === 'speaking'){ alert = 'SPEAKING'; }
    else if (C.on && !C.present){ alert = 'NO SUBJECT IN VIEW'; }
    set('hudAlert', alert, bad);
  }

  function show(on){
    state.on = on;
    hud.classList.toggle('on', on);
    hud.setAttribute('aria-hidden', String(!on));
    // the HUD already reports model and bridge, so the plain status line and
    // the keyboard hint would just collide with the title capsule
    ['voiceStatus','hint'].forEach(id => {
      const el = $(id);
      if (el) el.style.visibility = on ? 'hidden' : '';
    });
    if (on) refresh();
  }
  window.enderHud = show;

  addEventListener('keydown', e => {
    if (e.target && e.target.closest && e.target.closest('input, select, textarea, button')) return;
    if (e.key && e.key.toLowerCase() === 'j'){ e.preventDefault(); show(!state.on); }
  });

  setInterval(refresh, 250);
})();
