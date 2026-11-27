/* Hidden "bomber" mode: a targeting-computer Easter egg.
   Entry: be in JARVIS mode, hold ALT and press 0 1 4, then the passphrase.
   Everything it does is animation - rings on a dot map and a strike log. */
(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const root = $("bomber"), canvas = $("bomberMap");
  if (!root || !canvas) return;

  const state = window.ENDER_BOMBER = { on:false, armed:false, strikes:0 };

  // ---- a rough dot-matrix world, as column ranges per 5-degree row -------
  const COLS = 64, ROWS = 28;
  const LAND = [
    [], [[24,27],[43,58]], [[6,20],[24,28],[33,35],[39,58]], [[5,21],[24,28],[32,36],[38,59]],
    [[4,21],[31,37],[38,60]], [[4,21],[29,30],[32,38],[39,60]], [[5,21],[30,38],[39,60]],
    [[6,20],[31,39],[40,60]], [[6,20],[30,38],[40,59]], [[7,19],[29,40],[41,57]],
    [[8,18],[29,41],[42,54]], [[10,17],[29,42],[44,52]], [[11,16],[29,42],[45,51]],
    [[13,17],[29,43],[45,50],[51,55]], [[14,18],[30,42],[45,49],[51,56]],
    [[18,21],[30,41],[51,57]], [[18,24],[31,40],[52,58]], [[18,25],[31,39],[53,58]],
    [[18,25],[31,38],[54,58]], [[19,25],[31,38],[53,59]], [[19,25],[31,38],[52,60]],
    [[19,24],[32,37],[52,60]], [[19,23],[32,36],[53,59]], [[20,23],[33,35],[54,57]],
    [[20,22],[61,62]], [[20,22],[61,62]], [[20,21]], [[20,21]]
  ];

  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, cell = 0, ox = 0, oy = 0, raf = 0, t0 = 0;
  let cursor = null;
  const impacts = [];

  function size(){
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = Math.round(r.width); H = Math.round(r.height);
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cell = Math.min(W / COLS, H / ROWS);
    ox = (W - cell * COLS) / 2;
    oy = (H - cell * ROWS) / 2;
  }

  const eye = () => (getComputedStyle(document.documentElement)
                      .getPropertyValue('--eye-rgb') || '53,230,208').trim();

  function toLatLon(px, py){
    const col = (px - ox) / cell, row = (py - oy) / cell;
    return { lon: col / COLS * 360 - 180, lat: 80 - row * 5 };
  }
  const fmt = p => Math.abs(p.lat).toFixed(1) + '°' + (p.lat >= 0 ? 'N' : 'S') + '  ' +
                   Math.abs(p.lon).toFixed(1) + '°' + (p.lon >= 0 ? 'E' : 'W');

  function draw(now){
    raf = requestAnimationFrame(draw);
    if (!state.on) return;
    if (!t0) t0 = now;
    const t = (now - t0) / 1000;
    const c = eye();
    ctx.clearRect(0, 0, W, H);

    // --- land dots ---
    const d = Math.max(1.1, cell * 0.3);
    ctx.fillStyle = 'rgba(' + c + ',.38)';
    for (let r = 0; r < ROWS; r++){
      for (const [a, b] of LAND[r]){
        for (let col = a; col <= b; col++){
          ctx.beginPath();
          ctx.arc(ox + col * cell + cell / 2, oy + r * cell + cell / 2, d / 2, 0, 6.2832);
          ctx.fill();
        }
      }
    }

    const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.46;

    // --- range rings and graticule ---
    ctx.strokeStyle = 'rgba(' + c + ',.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 4; i++){
      ctx.beginPath(); ctx.arc(cx, cy, R * i / 4, 0, 6.2832); ctx.stroke();
    }
    ctx.setLineDash([4, 6]);
    ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy);
    ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
    ctx.setLineDash([]);

    // --- sweeping beam ---
    const a = t * 0.9 % 6.2832;
    const g = ctx.createConicGradient ? ctx.createConicGradient(a, cx, cy) : null;
    if (g){
      g.addColorStop(0, 'rgba(' + c + ',.42)');
      g.addColorStop(0.08, 'rgba(' + c + ',0)');
      g.addColorStop(1, 'rgba(' + c + ',0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, 0, 6.2832); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(' + c + ',.9)';
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.stroke();

    // --- cursor reticle ---
    if (cursor){
      ctx.strokeStyle = 'rgba(' + c + ',.85)';
      const s = 11;
      ctx.beginPath();
      ctx.moveTo(cursor.x - s, cursor.y); ctx.lineTo(cursor.x - 4, cursor.y);
      ctx.moveTo(cursor.x + 4, cursor.y); ctx.lineTo(cursor.x + s, cursor.y);
      ctx.moveTo(cursor.x, cursor.y - s); ctx.lineTo(cursor.x, cursor.y - 4);
      ctx.moveTo(cursor.x, cursor.y + 4); ctx.lineTo(cursor.x, cursor.y + s);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(' + c + ',.4)';
      ctx.strokeRect(cursor.x - s, cursor.y - s, s * 2, s * 2);
    }

    // --- impacts: expanding shockwave rings ---
    for (let i = impacts.length - 1; i >= 0; i--){
      const im = impacts[i];
      const age = t - im.t;
      if (age > 2.6){ impacts.splice(i, 1); continue; }
      for (let k = 0; k < 3; k++){
        const p = age - k * 0.22;
        if (p < 0) continue;
        const rad = p * 150;
        ctx.strokeStyle = 'rgba(' + c + ',' + Math.max(0, 0.75 - p / 2.4).toFixed(3) + ')';
        ctx.lineWidth = 2 - k * 0.5;
        ctx.beginPath(); ctx.arc(im.x, im.y, rad, 0, 6.2832); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(' + c + ',' + Math.max(0, 0.9 - age).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(im.x, im.y, Math.max(0, 5 - age * 2), 0, 6.2832); ctx.fill();
      ctx.lineWidth = 1;
    }
  }

  function strike(x, y){
    const p = toLatLon(x, y);
    impacts.push({ x, y, t: (performance.now() - t0) / 1000 });
    state.strikes++;
    $('bmrCount').textContent = String(state.strikes).padStart(3, '0');
    const row = document.createElement('div');
    row.textContent = String(state.strikes).padStart(3, '0') + '  ' + fmt(p);
    const log = $('bmrLog');
    log.prepend(row);
    while (log.children.length > 9) log.lastChild.remove();
    $('bmrStatus').textContent = 'IMPACT CONFIRMED';
    setTimeout(() => { if (state.on) $('bmrStatus').textContent = 'AWAITING DESIGNATION'; }, 1600);
    // he is enjoying this far too much
    if (window.enderExpress) window.enderExpress(state.strikes % 3 === 0 ? 'laugh' : 'mischief');
  }

  // ---- open / close ------------------------------------------------------
  function open(){
    state.on = true; root.hidden = false; t0 = 0; impacts.length = 0;
    document.getElementById('stage').classList.add('bombing');
    document.body.classList.add('bombing');
    size();
    $('bmrStatus').textContent = 'AWAITING DESIGNATION';
    if (window.enderExpress) window.enderExpress('mischief');
  }
  function close(){
    state.on = false; root.hidden = true; cursor = null;
    document.getElementById('stage').classList.remove('bombing');
    document.body.classList.remove('bombing');
    if (window.enderExpress) window.enderExpress('neutral');
  }

  // Unlocking lives in secrets.js now, so every code shares one prompt.
  state.open = open;
  state.close = close;
  addEventListener('keydown', e => { if (state.on && e.key === 'Escape') close(); });

  canvas.addEventListener('pointermove', e => {
    const r = canvas.getBoundingClientRect();
    cursor = { x: e.clientX - r.left, y: e.clientY - r.top };
    $('bmrCoords').textContent = fmt(toLatLon(cursor.x, cursor.y));
  });
  canvas.addEventListener('pointerleave', () => { cursor = null; });
  canvas.addEventListener('pointerdown', e => {
    const r = canvas.getBoundingClientRect();
    strike(e.clientX - r.left, e.clientY - r.top);
  });

  addEventListener('resize', () => { if (state.on) size(); });
  raf = requestAnimationFrame(draw);
})();
