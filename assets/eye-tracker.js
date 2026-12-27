/* Opt-in local eye/head tracking. MediaPipe is loaded only after the user clicks
   "Enable Local Eye Tracking". Camera frames never leave the browser.
   No gyroscope / device orientation is used anywhere. */
(function () {
  "use strict";

  var VISION_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/vision_bundle.mjs";
  var WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";
  var MODEL_URL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
  var PRIVACY = "Camera video stays 100% local in your browser — nothing is recorded, stored, or sent to any server.";

  var pill = document.querySelector(".pill-eye");
  if (!pill) return;
  var root = document.documentElement;
  var badge = pill.querySelector(".opt-badge");

  var state = "off"; /* off | loading | tracking | paused | unavailable */
  var faceLost = false;
  var stream = null;
  var video = null;
  var landmarker = null;
  var loopHandle = 0;
  var loopKind = "";
  var lastInfer = 0;
  var lastFaceAt = 0;
  var lastActivity = 0;
  var stableFrames = 0;
  var calib = null; /* { iod0, sx0, my0 } in memory only */
  var recalibrate = false;
  var smooth = { x: 0.5, y: 0.5, z: 1 };
  var session = 0; /* increments on every stop to cancel pending starts */
  var popover = null;
  var els = {};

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

  /* ---------- Popover ---------- */
  function make(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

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

    popover.append(title, privacy, cdn, statusRow, els.message, actions);
    var host = pill.parentNode;
    host.classList.add("has-eye-popover");
    host.appendChild(popover);

    els.enable.addEventListener("click", function () { start("enable"); });
    els.resume.addEventListener("click", function () { start("resume"); });
    els.stop.addEventListener("click", function () { stop("off"); });
    els.recenter.addEventListener("click", function () { recalibrate = true; stableFrames = 0; });
    els.close.addEventListener("click", function () { closePopover(true); });
  }

  function openPopover() {
    popover.hidden = false;
    pill.setAttribute("aria-expanded", "true");
    updateUi();
    var first = !els.enable.hidden ? els.enable : (!els.resume.hidden ? els.resume : els.close);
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

  function statusLabel() {
    if (state === "loading") return "Loading model…";
    if (state === "tracking") return faceLost ? "Tracking (Local) · Face lost" : "Tracking (Local)";
    if (state === "paused") return "Paused";
    if (state === "unavailable") return "Camera unavailable";
    return "Off";
  }

  function updateUi() {
    if (els.status) els.status.textContent = statusLabel();
    if (popover) popover.setAttribute("data-eye-state", state);
    var running = state === "tracking" || state === "loading";
    if (els.enable) els.enable.hidden = !(state === "off" || state === "unavailable");
    if (els.stop) els.stop.hidden = !(running || state === "paused");
    if (els.resume) els.resume.hidden = state !== "paused";
    if (els.recenter) els.recenter.hidden = state !== "tracking";
    if (badge) badge.textContent = state === "tracking" ? "ON" : state === "paused" ? "PAUSED" : "OPT-IN";
    pill.classList.toggle("is-on", state === "tracking");
    var s = stageApi();
    if (s && typeof s.refreshStatus === "function") s.refreshStatus();
  }

  /* ---------- Camera + model ---------- */
  function supported() {
    return !!(window.isSecureContext && navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === "function");
  }

  function loadLandmarker() {
    if (landmarker) return Promise.resolve(landmarker);
    return import(VISION_URL).then(function (vision) {
      return vision.FilesetResolver.forVisionTasks(WASM_URL).then(function (fileset) {
        var opts = function (delegate) {
          return {
            baseOptions: { modelAssetPath: MODEL_URL, delegate: delegate },
            runningMode: "VIDEO",
            numFaces: 1,
            outputFaceBlendshapes: false,
            outputFacialTransformationMatrixes: false
          };
        };
        return vision.FaceLandmarker.createFromOptions(fileset, opts("GPU")).catch(function () {
          return vision.FaceLandmarker.createFromOptions(fileset, opts("CPU"));
        });
      });
    }).then(function (lm) { landmarker = lm; return lm; });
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
    video.playsInline = true;
    video.autoplay = true;
    video.setAttribute("muted", "");
    video.setAttribute("playsinline", "");
    video.setAttribute("aria-hidden", "true");
    video.className = "eye-video";
    video.srcObject = s;
    return new Promise(function (resolve) {
      if (video.readyState >= 2) { resolve(); return; }
      video.addEventListener("loadeddata", function () { resolve(); }, { once: true });
      var p = video.play();
      if (p && typeof p.catch === "function") p.catch(function () { /* ignore */ });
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
      return attachVideo(s).then(function () { return loadLandmarker(); });
    }).then(function (lm) {
      if (!lm || mySession !== session) return;
      state = "tracking";
      faceLost = false;
      calib = null;
      stableFrames = 0;
      smooth = { x: 0.5, y: 0.5, z: 1 };
      lastFaceAt = performance.now();
      lastActivity = performance.now();
      var s = stageApi();
      if (s && typeof s.setMode === "function") s.setMode("eye");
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
    if (now - lastInfer >= minInterval && video.readyState >= 2) {
      lastInfer = now;
      try { infer(now); } catch (e) { debug("Eye tracking frame failed.", e && e.message); }
    }
    if (now - lastActivity > 60000 || (faceLost && now - lastFaceAt > 60000)) {
      pause("idle");
      return;
    }
    scheduleFrame();
  }

  function pt(lm, i) { return lm[i]; }

  function infer(now) {
    var res = landmarker.detectForVideo(video, now);
    var faces = res && res.faceLandmarks;
    if (!faces || !faces.length) {
      stableFrames = 0;
      if (now - lastFaceAt > 400 && !faceLost) {
        faceLost = true;
        var s = stageApi();
        if (s && typeof s.setEye === "function") s.setEye(0, 0, ez0(), "eye");
        updateUi();
      }
      return;
    }
    var lm = faces[0];
    var l, r;
    if (lm.length > 473) {
      l = pt(lm, 468); r = pt(lm, 473);
    } else {
      l = { x: (lm[33].x + lm[133].x) / 2, y: (lm[33].y + lm[133].y) / 2 };
      r = { x: (lm[362].x + lm[263].x) / 2, y: (lm[362].y + lm[263].y) / 2 };
    }
    var mx = (l.x + r.x) / 2;
    var my = (l.y + r.y) / 2;
    var sx = 1 - mx;
    var vw = video.videoWidth || 320, vh = video.videoHeight || 240;
    var iodN = Math.hypot((r.x - l.x) * vw, (r.y - l.y) * vh) / vw;
    if (!(iodN > 0)) return;

    lastFaceAt = now;
    if (faceLost) { faceLost = false; updateUi(); }

    if (!calib || recalibrate) {
      stableFrames++;
      if (stableFrames >= 15) {
        calib = { iod0: iodN, sx0: sx, my0: my };
        smooth = { x: sx, y: my, z: iodN };
        recalibrate = false;
      }
      return;
    }

    var a = 0.25;
    smooth.x += (sx - smooth.x) * a;
    smooth.y += (my - smooth.y) * a;
    smooth.z += (iodN - smooth.z) * a;

    var hw = halfW();
    var ex = (smooth.x - calib.sx0) * 2 * 1.6 * hw;
    var ey = -(smooth.y - calib.my0) * 2 * 1.6;
    var ez = ez0() * (calib.iod0 / smooth.z);
    var s2 = stageApi();
    if (s2 && typeof s2.setEye === "function") s2.setEye(ex, ey, ez, "eye");
  }

  /* ---------- Wiring ---------- */
  function markActivity() { lastActivity = performance.now(); }

  function init() {
    pill.removeAttribute("aria-disabled");
    pill.removeAttribute("title");
    pill.setAttribute("aria-expanded", "false");
    pill.setAttribute("aria-controls", "eye-popover");
    buildPopover();
    updateUi();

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
      if (popover && !popover.hidden && !popover.contains(e.target) && !pill.contains(e.target)) closePopover(false);
    }, true);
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
    privacyText: PRIVACY
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
