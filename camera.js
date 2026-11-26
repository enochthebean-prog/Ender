/* Ender camera: blink detection with MediaPipe Face Landmarker.
   The video never leaves this machine - the model runs in WebAssembly inside
   the page. Only a yes/no "they blinked" ever reaches the rest of the app. */
(() => {
  'use strict';

  const VERSION = '1.2.3';
  const BUNDLE  = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@' + VERSION + '/vision_bundle.mjs';
  const WASM    = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@' + VERSION + '/wasm';
  const MODEL   = 'https://huggingface.co/litert-community/MediaPipe-FaceLandmarker/resolve/main/face_landmarker.task';

  const $ = id => document.getElementById(id);
  const state = window.ENDER_CAMERA = { on:false, ready:false, present:false, closed:false, score:0, error:'' };

  const DETECT_MS = 66;      // ~15 detections a second, so the eyes keep 60fps
  const SHUT = 0.45;         // score above this counts as closed...
  const OPEN = 0.25;         // ...and must fall below this to count as open again
  const FRAMES = 2;          // consecutive closed detections before it counts

  let landmarker = null, video = null, stream = null, raf = 0;
  let lastFrameTime = -1, lastDetect = 0, closedRun = 0, prevClosed = false, fired = false;
  let loading = false, lastSaid = '', smoothX = 0, smoothY = 0;

  function say(text){
    if (text === lastSaid) return;
    lastSaid = text;
    const el = $('cameraInfo');
    if (el) el.textContent = text;
  }

  async function load(){
    if (landmarker) return landmarker;
    say('Loading the face model (about 3 MB, first time only)…');
    const { FilesetResolver, FaceLandmarker } = await import(BUNDLE);
    const vision = await FilesetResolver.forVisionTasks(WASM);
    landmarker = await FaceLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: MODEL, delegate: 'GPU' },
      runningMode: 'VIDEO',
      numFaces: 1,
      outputFaceBlendshapes: true
    });
    return landmarker;
  }

  async function start(){
    if (state.on || loading) return;
    loading = true; state.error = '';
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { width:640, height:480, facingMode:'user' } });
      video = $('cameraFeed');
      video.srcObject = stream;
      await video.play();
      await load();
      state.on = true; state.ready = true;
      lastFrameTime = -1; lastDetect = 0; closedRun = 0; prevClosed = false; fired = false;
      say('Watching. Nothing is uploaded — this runs on your machine.');
      raf = requestAnimationFrame(loop);
    } catch(err){
      state.error = err && err.name ? err.name : String(err);
      say(state.error === 'NotAllowedError'
        ? 'Camera permission was refused. Allow it from the padlock in the address bar, then tick the box again.'
        : state.error === 'NotFoundError'
          ? 'No camera was found on this computer.'
          : 'The camera would not start (' + state.error + ').');
      halt();
      const box = $('cameraOn'); if (box) box.checked = false;
    } finally { loading = false; }
  }

  // Release the device properly, so the camera light actually goes out.
  function halt(){
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (stream){ stream.getTracks().forEach(t => t.stop()); stream = null; }
    if (video) video.srcObject = null;
    state.on = false; state.ready = false; state.present = false; state.closed = false; state.score = 0;
  }
  function stop(){ halt(); say('Camera off.'); }

  function loop(){
    raf = requestAnimationFrame(loop);
    if (!state.on || !landmarker || !video) return;

    const now = performance.now();
    if (now - lastDetect < DETECT_MS) return;
    if (video.readyState < 2 || video.currentTime === lastFrameTime) return;
    lastDetect = now; lastFrameTime = video.currentTime;

    let result;
    try { result = landmarker.detectForVideo(video, now); }
    catch(err){ return; }                       // a dropped frame is not worth reporting

    state.present = !!(result.faceLandmarks && result.faceLandmarks.length);
    const shapes = result.faceBlendshapes && result.faceBlendshapes[0];
    if (!state.present || !shapes || !shapes.categories){
      closedRun = 0; prevClosed = false; fired = false;
      if (window.enderLookAtFace) window.enderLookAtFace(0, 0, false);
      say('No face in view.');
      return;
    }

    let left = 0, right = 0;
    for (const c of shapes.categories){
      if (c.categoryName === 'eyeBlinkLeft') left = c.score;
      else if (c.categoryName === 'eyeBlinkRight') right = c.score;
    }
    // Both eyes, so a wink cannot end a staring contest. Mirroring the image
    // swaps left/right, which taking the minimum makes irrelevant.
    const score = Math.min(left, right);
    state.score = score;

    const closed = prevClosed ? score > OPEN : score > SHUT;   // hysteresis
    prevClosed = closed;
    state.closed = closed;

    if (closed){
      closedRun++;
      if (closedRun >= FRAMES && !fired){ fired = true; if (window.enderSawBlink) window.enderSawBlink(); }
    } else {
      closedRun = 0; fired = false;
    }

    // ---- where your face is, for his gaze -----------------------------
    // Landmark 1 is the nose tip, normalised 0..1 across the frame.
    const nose = result.faceLandmarks[0][1];
    if (nose){
      const box = $('cameraMirror');
      const mirror = box ? box.checked : true;
      // centre, widen a little (heads move less than cursors), soften the middle
      let nx = (nose.x - 0.5) * 2 * (mirror ? -1 : 1) * 1.5;
      let ny = (nose.y - 0.5) * 2 * 1.3;
      nx = Math.max(-1, Math.min(1, nx));
      ny = Math.max(-1, Math.min(1, ny));
      nx = Math.sign(nx) * Math.pow(Math.abs(nx), 0.85);
      ny = Math.sign(ny) * Math.pow(Math.abs(ny), 0.85);
      // low-pass: raw landmarks jitter, and the gaze spring would pass it on
      smoothX += (nx - smoothX) * 0.3;
      smoothY += (ny - smoothY) * 0.3;
      if (window.enderLookAtFace) window.enderLookAtFace(smoothX, smoothY, true);
    }

    say('Watching — eyes ' + (closed ? 'CLOSED' : 'open'));
  }

  function wire(){
    const box = $('cameraOn');
    if (!box) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.isSecureContext){
      box.disabled = true;
      say('This page cannot use a camera here. Open it through http://localhost:8765.');
      return;
    }
    box.onchange = () => { if (box.checked) start(); else { state.error = ''; stop(); } };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})();
