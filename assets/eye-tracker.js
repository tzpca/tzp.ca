/* Opt-in local eye/head tracking. MediaPipe is loaded only after the user clicks
   "Enable Local Eye Tracking" (site) or "Start Camera" (demo page).
   Camera frames never leave the browser.
   No gyroscope / device orientation is used anywhere.

   Works on index.html / blog.html (header pill + popover + mobile status chip)
   and on demo.html (HUD controls marked with data-eye-*). */
(function () {
  "use strict";

  var VISION_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/vision_bundle.mjs";
  var WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";
  var MODEL_URL = "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";
  var PRIVACY = "Camera video stays 100% local in your browser — nothing is recorded, stored, or sent to any server.";

  var pill = document.querySelector(".pill-eye");
  var hud = document.querySelector("[data-eye-hud]");
  if (!pill && !hud) return;
  var isDemo = !pill && !!hud;
  var root = document.documentElement;
  var badge = pill ? pill.querySelector(".opt-badge") : null;

  var state = "off"; /* off | loading | tracking | paused | unavailable | error */
  var faceLost = false;
  var seenFace = false;
  var stream = null;
  var video = null;
  var detector = null;
  var visionMod = null;
  var fileset = null;
  var delegate = "GPU";
  var detectErrors = 0;
  var cpuRetried = false;
  var loopHandle = 0;
  var loopKind = "";
  var lastInfer = 0;
  var lastTs = 0;
  var lastVideoTime = -1;
  var lastFaceAt = 0;
  var lastActivity = 0;
  var trackingStartedAt = 0;
  var framesAnalysed = 0;
  var facesSeen = 0;
  var stableFrames = 0;
  var calib = null; /* { iod0, sx0, my0 } in memory only */
  var recalibrate = false;
  var session = 0; /* increments on every stop to cancel pending starts */
  var lastReadoutAt = 0;
  var popover = null;
  var chip = null;
  var els = {};
  var subscribers = [];

  function debug() {
    if (window.console && typeof console.debug === "function") console.debug.apply(console, arguments);
  }
  function isFlat() { return root.getAttribute("data-flat") === "true"; }
  function isMobile() { return window.matchMedia("(max-width: 900px)").matches; }
  function stageApi() { return window.TZPStage || null; }
  function halfW() {
    var s = stageApi();
    if (s && typeof s.getEye === "function") return s.getEye().halfW || 1.6;
    return 1.6;
  }
  function ez0() {
    var s = stageApi();
    if (s && typeof s.getEye === "function") return s.getEye().ez0 || 3.0;
    return 3.0;
  }
  function trackerError(step, cause) {
    var e = new Error(step);
    e.name = "TrackerLoadError";
    e.step = step;
    e.causeMessage = cause && cause.message;
    return e;
  }

  function make(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  /* ---------- Popover (site pages) ---------- */
  function buildPopover() {
    popover = make("div", "eye-popover");
    popover.id = "eye-popover";
    popover.setAttribute("role", "dialog");
    popover.setAttribute("aria-labelledby", "eye-popover-title");
    popover.hidden = true;

    var title = make("h2", "eye-popover-title", "Parallax · Eye-Track");
    title.id = "eye-popover-title";
    var privacy = make("p", "eye-privacy", PRIVACY);
    var cdn = make("p", "eye-note", "The tracking model is downloaded once from a public CDN; camera frames are processed on your device only.");

    var statusRow = make("p", "eye-status");
    var dot = make("span", "eye-status-dot");
    dot.setAttribute("aria-hidden", "true");
    els.status = make("span", "eye-status-text", "Off");
    statusRow.append(dot, document.createTextNode("Status: "), els.status);
    statusRow.setAttribute("aria-live", "polite");

    els.readout = make("p", "eye-readout", "");
    els.readout.setAttribute("aria-live", "off");
    els.readout.hidden = true;
    els.diag = make("p", "eye-diag", "Frames analysed: 0 · Faces: 0");
    els.diag.hidden = true;

    els.message = make("p", "eye-message");
    els.message.hidden = true;

    var actions = make("div", "eye-actions");
    els.enable = make("button", "btn btn-primary", "Enable Local Eye Tracking");
    els.enable.type = "button";
    els.stop = make("button", "btn", "Stop Camera");
    els.stop.type = "button";
    els.resume = make("button", "btn btn-primary", "Resume");
    els.resume.type = "button";
    els.recenter = make("button", "btn", "Recenter");
    els.recenter.type = "button";
    els.close = make("button", "btn eye-close", "Close");
    els.close.type = "button";
    actions.append(els.enable, els.resume, els.recenter, els.stop, els.close);

    var demoLink = make("a", "eye-demo-link", "Open 3D Demo →");
    demoLink.href = "demo.html";

    popover.append(title, privacy, cdn, statusRow, els.readout, els.diag, els.message, actions, demoLink);
    var host = pill.parentNode;
    host.classList.add("has-eye-popover");
    host.appendChild(popover);

    els.enable.addEventListener("click", function () { start("enable"); });
    els.resume.addEventListener("click", function () { start("resume"); });
    els.stop.addEventListener("click", function () { stop("off"); });
    els.recenter.addEventListener("click", recenter);
    els.close.addEventListener("click", function () { closePopover(true); });

    /* Mobile status chip */
    chip = make("button", "eye-chip");
    chip.type = "button";
    chip.setAttribute("data-eye-chip", "");
    chip.hidden = true;
    chipDot = make("span", "eye-status-dot");
    chipDot.setAttribute("aria-hidden", "true");
    chipText = make("span", "eye-chip-text", "");
    chip.append(chipDot, chipText);
    chip.addEventListener("click", function () { if (popover.hidden) openPopover(); else closePopover(false); });
    document.body.appendChild(chip);
  }
  var chipDot = null, chipText = null;

  /* ---------- HUD (demo page) ---------- */
  function bindHud() {
    els.status = hud.querySelector("[data-eye-status]");
    els.readout = hud.querySelector("[data-eye-readout]");
    els.diag = hud.querySelector("[data-eye-diag]");
    els.message = hud.querySelector("[data-eye-message]");
    els.enable = hud.querySelector("[data-eye-start]");
    els.stop = hud.querySelector("[data-eye-stop]");
    els.recenter = hud.querySelector("[data-eye-recenter]");
    if (els.enable) els.enable.addEventListener("click", function () { start("enable"); });
    if (els.stop) els.stop.addEventListener("click", function () { stop("off"); });
    if (els.recenter) els.recenter.addEventListener("click", recenter);
  }

  function openPopover() {
    if (!popover) return;
    popover.hidden = false;
    pill.setAttribute("aria-expanded", "true");
    updateUi();
    var first = els.enable && !els.enable.hidden ? els.enable : (els.resume && !els.resume.hidden ? els.resume : els.close);
    try { first.focus({ preventScroll: true }); } catch (e) { first.focus(); }
  }

  function closePopover(restore) {
    if (!popover || popover.hidden) return;
    popover.hidden = true;
    pill.setAttribute("aria-expanded", "false");
    if (restore) { try { pill.focus({ preventScroll: true }); } catch (e) { pill.focus(); } }
  }

  function setMessage(text) {
    if (!els.message) return;
    els.message.textContent = text || "";
    els.message.hidden = !text;
  }

  function fmt(v) {
    var n = Number(v) || 0;
    return (n >= 0 ? "+" : "−") + Math.abs(n).toFixed(2);
  }

  function eyeReadout() {
    var s = stageApi();
    var x = 0, y = 0, z = 1;
    if (s && typeof s.getEye === "function") {
      var e = s.getEye();
      var hw = e.halfW || 1;
      x = Math.max(-1, Math.min(1, e.ex / hw));
      y = Math.max(-1, Math.min(1, -e.ey / (e.halfH || 1)));
      z = e.ez / (e.ez0 || 3);
    }
    return "(" + fmt(x) + ", " + fmt(y) + ", " + z.toFixed(2) + ")";
  }

  function noFramesYet() {
    return state === "tracking" && framesAnalysed === 0 && performance.now() - trackingStartedAt > 5000;
  }

  function stateLabel() {
    if (state === "loading") return "Loading tracker…";
    if (state === "tracking") {
      if (noFramesYet()) return "No camera frames analysed yet";
      if (faceLost) return (seenFace || performance.now() - trackingStartedAt > 1500) ? "No face detected" : "Waiting for face…";
      if (!calib || recalibrate) return seenFace ? "Calibrating… hold still" : "Waiting for face…";
      return "Tracking";
    }
    if (state === "paused") return "Paused";
    if (state === "unavailable") return "Camera unavailable";
    if (state === "error") return "Tracker error";
    return "Off";
  }

  function isTrackingFace() {
    return state === "tracking" && !faceLost && calib && !recalibrate;
  }

  function statusLabel() {
    var l = stateLabel();
    if (isTrackingFace()) return "Tracking " + eyeReadout();
    return l;
  }

  function updateUi() {
    var label = stateLabel();
    if (els.status && els.status.textContent !== label) els.status.textContent = label;
    var showReadout = state === "tracking" || (isDemo && state !== "loading");
    if (els.readout) {
      var r = isDemo ? eyeReadout() : (isTrackingFace() ? "Eye " + eyeReadout() : "");
      if (els.readout.textContent !== r) els.readout.textContent = r;
      if (!isDemo) els.readout.hidden = !r;
    }
    if (els.diag) {
      var d = "Frames analysed: " + framesAnalysed + " · Faces: " + facesSeen;
      if (els.diag.textContent !== d) els.diag.textContent = d;
      els.diag.hidden = !(state === "tracking" || framesAnalysed > 0);
    }
    if (popover) popover.setAttribute("data-eye-state", state);
    if (hud) hud.setAttribute("data-eye-state", state === "tracking" && faceLost ? "lost" : state);
    var running = state === "tracking" || state === "loading";
    if (els.enable) {
      if (isDemo) {
        els.enable.hidden = running;
        els.enable.textContent = state === "paused" ? "Resume" : "Start Camera";
      } else {
        els.enable.hidden = !(state === "off" || state === "unavailable" || state === "error");
      }
    }
    if (els.stop) els.stop.hidden = !(running || state === "paused");
    if (els.resume) els.resume.hidden = state !== "paused";
    if (els.recenter) els.recenter.hidden = isDemo ? false : state !== "tracking";
    if (badge) badge.textContent = state === "tracking" ? (faceLost ? "NO FACE" : "ON") : state === "paused" ? "PAUSED" : "OPT-IN";
    if (pill) pill.classList.toggle("is-on", state === "tracking");
    if (chip) {
      var active = state === "tracking" || state === "loading" || state === "paused";
      chip.hidden = !active;
      chip.setAttribute("data-eye-state", state === "tracking" && faceLost ? "lost" : state);
      var ct = statusLabel();
      if (chipText.textContent !== ct) chipText.textContent = ct;
    }
    var s = stageApi();
    if (s && typeof s.refreshStatus === "function") s.refreshStatus();
    subscribers.forEach(function (fn) {
      try { fn({ state: state, label: statusLabel(), frames: framesAnalysed, faces: facesSeen }); } catch (e) { /* ignore */ }
    });
  }

  function refreshReadout(now) {
    if (now - lastReadoutAt < 200) return;
    lastReadoutAt = now;
    updateUi();
  }

  function recenter() { recalibrate = true; stableFrames = 0; updateUi(); }

  /* ---------- Camera + model ---------- */
  function supported() {
    return !!(window.isSecureContext && navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === "function");
  }

  function createDetector(del) {
    return visionMod.FaceDetector.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate: del },
      runningMode: "VIDEO",
      minDetectionConfidence: 0.5,
      minSuppressionThreshold: 0.3
    });
  }

  function loadDetector() {
    if (detector) return Promise.resolve(detector);
    var p = visionMod ? Promise.resolve(visionMod) : import(VISION_URL).catch(function (err) {
      throw trackerError("module", err);
    });
    return p.then(function (vision) {
      visionMod = vision;
      if (fileset) return fileset;
      return vision.FilesetResolver.forVisionTasks(WASM_URL).catch(function (err) { throw trackerError("wasm", err); });
    }).then(function (fs) {
      fileset = fs;
      delegate = "GPU";
      return createDetector("GPU").catch(function () {
        delegate = "CPU";
        return createDetector("CPU");
      });
    }).catch(function (err) {
      if (err && err.name === "TrackerLoadError") throw err;
      throw trackerError("model", err);
    }).then(function (lm) { detector = lm; detectErrors = 0; cpuRetried = delegate === "CPU"; return lm; });
  }

  function requestCamera() {
    return navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 24, max: 30 } },
      audio: false
    });
  }

  function attachVideo(s) {
    video = document.createElement("video");
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.autoplay = true;
    video.setAttribute("muted", "");
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "");
    video.setAttribute("autoplay", "");
    video.setAttribute("aria-hidden", "true");
    video.className = "eye-video";
    video.srcObject = s;
    document.body.appendChild(video);
    var v = video;
    return new Promise(function (resolve, reject) {
      var done = false, retried = false, poll = 0, timer = 0;
      function ready() { return v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0; }
      function cleanup() {
        ["loadeddata", "loadedmetadata", "playing", "canplay"].forEach(function (ev) { v.removeEventListener(ev, check); });
        clearInterval(poll); clearTimeout(timer);
      }
      function check() {
        if (done) return;
        if (ready()) { done = true; cleanup(); resolve(); }
      }
      function tryPlay() {
        var p;
        try { p = v.play(); } catch (e) { p = null; }
        if (p && typeof p.catch === "function") {
          p.catch(function () {
            if (retried || done) return;
            retried = true;
            v.addEventListener("canplay", function () { try { var q = v.play(); if (q && q.catch) q.catch(function () {}); } catch (e) { /* ignore */ } }, { once: true });
          });
        }
      }
      ["loadeddata", "loadedmetadata", "playing", "canplay"].forEach(function (ev) { v.addEventListener(ev, check); });
      poll = setInterval(check, 100);
      timer = setTimeout(function () {
        if (done) return;
        done = true; cleanup();
        var e = new Error("no frames");
        e.name = "VideoStalledError";
        reject(e);
      }, 8000);
      tryPlay();
      check();
    });
  }

  function releaseCamera() {
    if (stream) {
      try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { /* ignore */ }
    }
    stream = null;
    if (video) {
      try { video.pause(); } catch (e) { /* ignore */ }
      video.srcObject = null;
      if (video.parentNode) video.parentNode.removeChild(video);
      video = null;
    }
  }

  function stopLoop() {
    if (!loopHandle) return;
    if (loopKind === "video" && video && typeof video.cancelVideoFrameCallback === "function") {
      try { video.cancelVideoFrameCallback(loopHandle); } catch (e) { /* ignore */ }
    } else {
      cancelAnimationFrame(loopHandle);
    }
    loopHandle = 0;
  }

  function neutralEye() {
    var s = stageApi();
    if (s && typeof s.setEye === "function") {
      if (s.getMode && s.getMode() === "eye" && typeof s.setMode === "function") s.setMode("scroll");
      s.setEye(0, 0, ez0(), "neutral");
    }
  }

  function start(reason) {
    if (state === "loading" || state === "tracking") return;
    if (isFlat()) { setMessage("Turn off Flat 2D to use local eye tracking."); return; }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setMessage("Eye tracking is off while reduced motion is enabled."); return; }
    if (!supported()) {
      state = "unavailable";
      setMessage("Eye tracking isn't available on this device or browser. The stage keeps using scroll and pointer parallax.");
      updateUi();
      return;
    }
    var mySession = ++session;
    state = "loading";
    setMessage("");
    updateUi();

    requestCamera().then(function (s) {
      if (mySession !== session) { s.getTracks().forEach(function (t) { t.stop(); }); return null; }
      stream = s;
      return attachVideo(s).then(function () { return loadDetector(); });
    }).then(function (lm) {
      if (!lm || mySession !== session) return;
      state = "tracking";
      faceLost = true;
      seenFace = false;
      calib = null;
      stableFrames = 0;
      framesAnalysed = 0;
      facesSeen = 0;
      lastVideoTime = -1;
      lastFaceAt = performance.now();
      lastActivity = performance.now();
      trackingStartedAt = performance.now();
      var s = stageApi();
      if (s && typeof s.setMode === "function") s.setMode("eye");
      if (s && typeof s.setEye === "function") s.setEye(0, 0, ez0(), "eye");
      updateUi();
      scheduleFrame();
    }).catch(function (err) {
      if (mySession !== session) return;
      releaseCamera();
      var name = err && err.name;
      if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
        state = "off";
        setMessage("Camera access was not granted. The stage keeps using scroll and pointer parallax.");
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError" || name === "NotReadableError") {
        state = "unavailable";
        setMessage("Eye tracking isn't available on this device or browser. The stage keeps using scroll and pointer parallax.");
      } else if (name === "VideoStalledError") {
        state = "error";
        setMessage("Camera started, but no video frames arrived. Close and reopen the camera.");
      } else if (name === "TrackerLoadError" && err.step === "module") {
        state = "error";
        setMessage("Tracker error: could not download the tracking library (network or CDN blocked).");
      } else if (name === "TrackerLoadError" && err.step === "wasm") {
        state = "error";
        setMessage("Tracker error: could not start the tracking engine (WebAssembly).");
      } else if (name === "TrackerLoadError" && err.step === "model") {
        state = "error";
        setMessage("Tracker error: could not download the face model.");
      } else {
        state = "off";
        setMessage("Eye tracking couldn't load. The stage keeps using scroll and pointer parallax.");
      }
      debug("Eye tracking could not start.", name || (err && err.message));
      neutralEye();
      updateUi();
    });
  }

  function pause(reason) {
    if (state !== "tracking" && state !== "loading") return;
    session++;
    stopLoop();
    releaseCamera();
    state = "paused";
    faceLost = false;
    neutralEye();
    updateUi();
  }

  function stop(next) {
    session++;
    stopLoop();
    releaseCamera();
    state = next || "off";
    faceLost = false;
    calib = null;
    setMessage("");
    neutralEye();
    updateUi();
  }

  function failRuntime(err) {
    session++;
    stopLoop();
    releaseCamera();
    state = "error";
    faceLost = false;
    setMessage("Tracker error: " + ((err && err.message) || "face detection failed") + ". The stage keeps using scroll and pointer parallax.");
    neutralEye();
    updateUi();
  }

  /* ---------- Inference ---------- */
  function scheduleFrame() {
    if (state !== "tracking" || !video) return;
    if (typeof video.requestVideoFrameCallback === "function") {
      loopKind = "video";
      loopHandle = video.requestVideoFrameCallback(function () { onFrame(); });
    } else {
      loopKind = "raf";
      loopHandle = requestAnimationFrame(function () { onFrame(); });
    }
  }

  function onFrame() {
    loopHandle = 0;
    if (state !== "tracking" || !video) return;
    var now = performance.now();
    var minInterval = isMobile() ? 1000 / 24 : 1000 / 30;
    if (now - lastInfer >= minInterval && video.readyState >= 2 && video.videoWidth > 0 && video.currentTime !== lastVideoTime) {
      lastInfer = now;
      lastVideoTime = video.currentTime;
      var ts = Math.max(now, lastTs + 1);
      lastTs = ts;
      var failed = false;
      try {
        infer(ts);
        detectErrors = 0;
        framesAnalysed++;
      } catch (e) {
        failed = true;
        detectErrors++;
        debug("Eye tracking frame failed.", e && e.message);
        if (detectErrors >= 3) {
          if (delegate === "GPU" && !cpuRetried) {
            cpuRetried = true;
            var mySession = session;
            try { if (detector && detector.close) detector.close(); } catch (e2) { /* ignore */ }
            detector = null;
            delegate = "CPU";
            createDetector("CPU").then(function (lm) {
              if (mySession !== session) return;
              detector = lm;
              detectErrors = 0;
            }).catch(function (e3) { if (mySession === session) failRuntime(e3); });
          } else {
            failRuntime(e);
            return;
          }
        }
      }
    }
    refreshReadout(now);
    if (now - lastActivity > 60000 || (faceLost && seenFace && now - lastFaceAt > 60000)) {
      pause("idle");
      return;
    }
    scheduleFrame();
  }

  function finitePoint(p) {
    return !!p && isFinite(p.x) && isFinite(p.y);
  }

  function infer(now) {
    if (!detector) return;
    var res = detector.detectForVideo(video, now);
    var dets = (res && res.detections) || [];
    var vw = video.videoWidth || 320, vh = video.videoHeight || 240;
    /* BlazeFace keypoints: [0] right eye, [1] left eye (normalized). Pick the
       closest face: the candidate with the largest inter-eye distance. */
    var best = null;
    for (var di = 0; di < dets.length; di++) {
      var kp = dets[di] && dets[di].keypoints;
      if (!kp || kp.length < 2 || !finitePoint(kp[0]) || !finitePoint(kp[1])) continue;
      var iodPxC = Math.hypot((kp[0].x - kp[1].x) * vw, (kp[0].y - kp[1].y) * vh);
      if (!best || iodPxC > best.iodPx) best = { r: kp[0], l: kp[1], iodPx: iodPxC };
    }
    if (!best) {
      stableFrames = 0;
      if (now - lastFaceAt > 400 && !faceLost) {
        faceLost = true;
        var s = stageApi();
        if (s && typeof s.setEye === "function") s.setEye(0, 0, ez0(), "eye");
        updateUi();
      } else if (!seenFace && !faceLost) {
        faceLost = true;
      }
      return;
    }
    facesSeen++;
    var l = best.l, r = best.r;
    var mx = (l.x + r.x) / 2;
    var my = (l.y + r.y) / 2;
    var sx = 1 - mx;
    var iodN = best.iodPx / vw;
    if (!(iodN > 0) || !isFinite(sx) || !isFinite(my)) return;

    lastFaceAt = now;
    var wasLost = faceLost;
    faceLost = false;
    seenFace = true;
    if (wasLost) updateUi();

    if (!calib || recalibrate) {
      stableFrames++;
      if (stableFrames >= 15) {
        calib = { iod0: iodN, sx0: sx, my0: my };
        recalibrate = false;
        updateUi();
      }
      return;
    }

    /* Raw per-detection mapping: the only smoothing stage is the render loop (TAU 60 ms). */
    var XY_GAIN = 4.4;
    var Z_GAIN = 0.35;
    var hw = halfW();
    var xSpan = Math.max(hw, 1.0); /* portrait: scale horizontal travel by HALF_H = 1, not by the narrow halfW */
    var ex = (sx - calib.sx0) * XY_GAIN * xSpan;
    var ey = -(my - calib.my0) * XY_GAIN;
    var ezRaw = ez0() * (calib.iod0 / iodN);
    var ez = ez0() + (ezRaw - ez0()) * Z_GAIN;
    if (!isFinite(ex) || !isFinite(ey) || !isFinite(ez)) return;
    var s2 = stageApi();
    if (s2 && typeof s2.setEye === "function") s2.setEye(ex, ey, ez, "eye");
  }

  /* ---------- Wiring ---------- */
  function markActivity() { lastActivity = performance.now(); }

  function init() {
    if (pill) {
      pill.removeAttribute("aria-disabled");
      pill.removeAttribute("title");
      pill.setAttribute("aria-expanded", "false");
      pill.setAttribute("aria-controls", "eye-popover");
      buildPopover();
      pill.addEventListener("click", function () {
        if (popover.hidden) openPopover();
        else closePopover(false);
      });
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && popover && !popover.hidden) {
          e.stopPropagation();
          closePopover(true);
        }
      }, true);
      document.addEventListener("pointerdown", function (e) {
        markActivity();
        if (popover && !popover.hidden && !popover.contains(e.target) && !pill.contains(e.target) && !(chip && chip.contains(e.target))) closePopover(false);
      }, true);
    } else {
      bindHud();
      document.addEventListener("pointerdown", markActivity, true);
    }
    updateUi();

    ["keydown", "wheel", "touchstart", "scroll"].forEach(function (ev) {
      window.addEventListener(ev, markActivity, { passive: true, capture: true });
    });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) pause("hidden");
    });
    window.addEventListener("pagehide", function () {
      session++;
      stopLoop();
      releaseCamera();
    });
    var rmq = window.matchMedia("(prefers-reduced-motion: reduce)");
    var onRm = function () {
      if (rmq.matches && (state === "tracking" || state === "loading" || state === "paused")) stop("off");
    };
    if (typeof rmq.addEventListener === "function") rmq.addEventListener("change", onRm);
    document.addEventListener("tzp:flat-change", function (e) {
      var flat = e.detail && e.detail.flat;
      if (flat && (state === "tracking" || state === "loading" || state === "paused")) stop("off");
    });
  }

  window.TZPEye = {
    getState: function () { return state === "tracking" && faceLost ? "lost" : state; },
    getStream: function () { return stream; },
    getVideo: function () { return video; },
    getStats: function () { return { frames: framesAnalysed, faces: facesSeen, delegate: delegate, calibrated: !!calib }; },
    privacyText: PRIVACY,
    start: function () { start("api"); },
    stop: function () { stop("off"); },
    recenter: recenter,
    subscribe: function (fn) { if (typeof fn === "function") subscribers.push(fn); }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
