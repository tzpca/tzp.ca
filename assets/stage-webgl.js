/* WebGL recessed chamber + off-axis asymmetric frustum + eye state owner.
   Three.js 0.170.0 is imported from jsDelivr only when WebGL is available and the
   stage is not flat. Any failure falls back silently to the CSS chamber. */
(function () {
  "use strict";

  var THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";
  var root = document.documentElement;
  var stage = document.querySelector(".stage");
  if (!stage) return;

  var EZ0 = 3.0;
  var HALF_H = 1;
  var TAU = 0.120; /* seconds */
  var reducedMq = window.matchMedia("(prefers-reduced-motion: reduce)");
  var fineMq = window.matchMedia("(pointer: fine)");
  var stackedMq = window.matchMedia("(max-width: 900px)");

  var halfW = Math.max(0.1, stage.clientWidth / Math.max(1, stage.clientHeight));

  var target = { x: 0, y: 0, z: EZ0 };
  var current = { x: 0, y: 0, z: EZ0 };
  var mode = "scroll"; /* scroll | eye | flat */
  var listeners = [];

  var THREE = null;
  var renderer = null, scene = null, camera = null;
  var canvas = null;
  var webglState = "idle"; /* idle | loading | on | failed | skipped */
  var raf = 0;
  var lastT = 0;
  var frames = 0, fpsT = 0, fps = 60;

  function debug() {
    if (window.console && typeof console.debug === "function") console.debug.apply(console, arguments);
  }

  function isFlat() {
    return root.getAttribute("data-flat") === "true";
  }

  function saveData() {
    return !!(navigator.connection && navigator.connection.saveData);
  }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  /* ---------- Status text ---------- */
  function statusText() {
    var el = document.querySelector(".z-rail-status");
    if (!el) return;
    if (mode === "flat" || isFlat()) { el.textContent = "FLAT 2D"; return; }
    if (mode === "eye") {
      var s = window.TZPEye && typeof window.TZPEye.getState === "function" ? window.TZPEye.getState() : "tracking";
      el.textContent = s === "paused" ? "EYE TRACKING · PAUSED" : s === "lost" ? "EYE TRACKING · FACE LOST" : "EYE TRACKING · LOCAL";
      return;
    }
    el.textContent = webglState === "on" ? "OFF-AXIS FRUSTUM READY · " + Math.round(fps) + " FPS" : "CSS DEPTH STAGE";
  }

  /* ---------- DOM sync ---------- */
  function syncDom() {
    if (mode === "flat" || isFlat() || reducedMq.matches) {
      root.style.setProperty("--eye-x", "0");
      root.style.setProperty("--eye-y", "0");
      root.style.setProperty("--eye-z", "1");
      return;
    }
    var ex = clamp(current.x / halfW, -1, 1);
    var ey = clamp(-current.y / HALF_H, -1, 1);
    root.style.setProperty("--eye-x", ex.toFixed(4));
    root.style.setProperty("--eye-y", ey.toFixed(4));
    root.style.setProperty("--eye-z", (current.z / EZ0).toFixed(4));
  }

  /* ---------- Off-axis frustum ---------- */
  function applyOffAxis(cam, ex, ey, ez, hw, hh, near, far) {
    near = near || 0.1; far = far || 50;
    var left = near * (-hw - ex) / ez;
    var right = near * (hw - ex) / ez;
    var top = near * (hh - ey) / ez;
    var bottom = near * (-hh - ey) / ez;
    cam.projectionMatrix.makePerspective(left, right, top, bottom, near, far, cam.coordinateSystem);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    cam.position.set(ex, ey, ez);
    cam.quaternion.identity();
    cam.updateMatrixWorld(true);
  }

  /* ---------- Chamber ---------- */
  function buildChamber() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0f19);
    scene.fog = new THREE.FogExp2(0x070a12, 0.085);
    scene.add(new THREE.AmbientLight(0x94a3b8, 0.45));
    var key = new THREE.DirectionalLight(0xe2e8f0, 1.1);
    key.position.set(0, 4.5, 1.5);
    scene.add(key);

    var hw = halfW, hh = HALF_H;
    var depth = 5;
    var backScale = 0.55;
    function scaleAt(z) { return 1 - (1 - backScale) * (-z / depth); }

    var ribMat = new THREE.LineBasicMaterial({ color: 0x171e2e, transparent: true, opacity: 0.55 });
    for (var i = 1; i <= 5; i++) {
      var z = -i;
      var s = scaleAt(z);
      var w = hw * s, h = hh * s;
      var pts = [
        new THREE.Vector3(-w, -h, z), new THREE.Vector3(w, -h, z),
        new THREE.Vector3(w, h, z), new THREE.Vector3(-w, h, z),
        new THREE.Vector3(-w, -h, z)
      ];
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ribMat));
    }
    var corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    var convMat = new THREE.LineBasicMaterial({ color: 0x1b2438, transparent: true, opacity: 0.7 });
    corners.forEach(function (c) {
      var pts = [
        new THREE.Vector3(c[0] * hw, c[1] * hh, 0),
        new THREE.Vector3(c[0] * hw * backScale, c[1] * hh * backScale, -depth)
      ];
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), convMat));
    });

    /* Backplane dot matrix */
    var dots = [];
    var bw = hw * backScale, bh = hh * backScale;
    var stepX = (2 * hw) / Math.max(1, Math.round(stage.clientWidth / 24));
    var stepY = (2 * hh) / Math.max(1, Math.round(stage.clientHeight / 24));
    for (var x = -bw; x <= bw + 1e-6; x += stepX) {
      for (var y = -bh; y <= bh + 1e-6; y += stepY) dots.push(x, y, -depth);
    }
    var dotGeo = new THREE.BufferGeometry();
    dotGeo.setAttribute("position", new THREE.Float32BufferAttribute(dots, 3));
    scene.add(new THREE.Points(dotGeo, new THREE.PointsMaterial({ color: 0x1e263a, size: 2, sizeAttenuation: false, transparent: true, opacity: 0.35 })));

    /* Soft indigo accent: faint additive glow behind the backplane centre */
    var glowCanvas = document.createElement("canvas");
    glowCanvas.width = glowCanvas.height = 128;
    var g = glowCanvas.getContext("2d");
    if (g) {
      var grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      grad.addColorStop(0, "rgba(129,140,248,0.22)");
      grad.addColorStop(1, "rgba(129,140,248,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
      var tex = new THREE.CanvasTexture(glowCanvas);
      var sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      sprite.position.set(0, 0, -depth + 0.05);
      sprite.scale.set(bw * 2.2, bh * 2.2, 1);
      scene.add(sprite);
    }

    /* Subtle focal rim */
    var rimMat = new THREE.LineBasicMaterial({ color: 0x818cf8, transparent: true, opacity: 0.18 });
    var rw = hw * 0.985, rh = hh * 0.985;
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-rw, -rh, -0.02), new THREE.Vector3(rw, -rh, -0.02),
      new THREE.Vector3(rw, rh, -0.02), new THREE.Vector3(-rw, rh, -0.02), new THREE.Vector3(-rw, -rh, -0.02)
    ]), rimMat));

    camera = new THREE.PerspectiveCamera();
  }

  function resize() {
    if (!renderer) return;
    var w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    var next = w / h;
    if (Math.abs(next - halfW) > 0.001 && THREE) {
      halfW = next;
      try {
        scene.traverse(function (o) {
          if (o.geometry) o.geometry.dispose();
          if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
        });
      } catch (e) { /* ignore */ }
      buildChamber();
    }
    halfW = next;
    requestRender();
  }

  function renderOnce() {
    if (!renderer || !scene || !camera) return;
    applyOffAxis(camera, current.x, current.y, current.z, halfW, HALF_H);
    renderer.render(scene, camera);
  }

  function settled() {
    return Math.abs(target.x - current.x) < 0.0005 && Math.abs(target.y - current.y) < 0.0005 && Math.abs(target.z - current.z) < 0.0005;
  }

  function animate() { return !stackedMq.matches && !reducedMq.matches; }

  function tick(t) {
    raf = 0;
    if (document.hidden || isFlat() || mode === "flat") return;
    var dt = lastT ? Math.min(0.1, (t - lastT) / 1000) : 1 / 60;
    lastT = t;
    if (animate()) {
      var k = 1 - Math.exp(-dt / TAU);
      current.x += (target.x - current.x) * k;
      current.y += (target.y - current.y) * k;
      current.z += (target.z - current.z) * k;
    } else {
      current.x = 0; current.y = 0; current.z = EZ0;
    }
    if (settled()) { current.x = target.x * (animate() ? 1 : 0); current.y = target.y * (animate() ? 1 : 0); current.z = animate() ? target.z : EZ0; }
    syncDom();
    renderOnce();
    frames++;
    if (!fpsT) fpsT = t;
    if (t - fpsT > 1000) {
      /* Only report FPS while frames are actually being drawn; an idle,
         settled stage is not dropping frames. */
      if (frames >= 10) fps = frames * 1000 / (t - fpsT);
      frames = 0; fpsT = t;
      if (mode === "scroll") statusText();
    }
    if (!settled()) schedule();
  }

  function schedule() {
    if (raf || document.hidden || isFlat() || mode === "flat") return;
    raf = requestAnimationFrame(tick);
  }

  function requestRender() {
    lastT = 0;
    schedule();
    if (!renderer) syncDom();
  }

  /* A canvas can only ever hand out one context type, so after a probe or a
     renderer the same element cannot be reused reliably. Hide the original and
     swap in a fresh element when WebGL is (re)started. */
  function retireCanvas() {
    if (!canvas) return;
    if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    canvas = null;
  }
  function freshCanvas() {
    var existing = document.getElementById("stage-gl");
    if (existing && !existing.__tzpUsed) { existing.__tzpUsed = true; canvas = existing; return canvas; }
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
    var c = document.createElement("canvas");
    c.id = "stage-gl";
    c.className = "stage-gl";
    c.setAttribute("aria-hidden", "true");
    c.__tzpUsed = true;
    stage.insertBefore(c, stage.firstChild);
    canvas = c;
    return c;
  }

  function teardownWebGL(reason) {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (renderer) {
      try { renderer.dispose(); } catch (e) { /* ignore */ }
      try { renderer.forceContextLoss(); } catch (e) { /* ignore */ }
    }
    retireCanvas();
    renderer = null; scene = null; camera = null;
    root.removeAttribute("data-webgl");
    if (reason) webglState = reason;
    statusText();
  }

  function webglAvailable(c) {
    try {
      var gl = c.getContext("webgl2") || c.getContext("webgl");
      return !!gl;
    } catch (e) {
      return false;
    }
  }

  function shouldUseWebGL() {
    return !isFlat() && !reducedMq.matches && !saveData();
  }

  function startWebGL() {
    if (webglState === "loading" || webglState === "on") return;
    if (!shouldUseWebGL()) { webglState = "skipped"; statusText(); return; }
    canvas = freshCanvas();
    if (!webglAvailable(canvas)) { webglState = "failed"; retireCanvas(); statusText(); return; }
    webglState = "loading";
    import(THREE_URL).then(function (mod) {
      if (!shouldUseWebGL() || !canvas) { webglState = "skipped"; retireCanvas(); statusText(); return; }
      THREE = mod;
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: "low-power" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      halfW = stage.clientWidth / Math.max(1, stage.clientHeight);
      buildChamber();
      canvas.addEventListener("webglcontextlost", function (e) {
        e.preventDefault();
        teardownWebGL("failed");
      });
      renderer.setSize(stage.clientWidth, stage.clientHeight, false);
      webglState = "on";
      root.setAttribute("data-webgl", "on");
      statusText();
      requestRender();
    }).catch(function (err) {
      debug("WebGL chamber unavailable; using CSS chamber.", err && err.message);
      teardownWebGL("failed");
    });
  }

  /* ---------- Eye API ---------- */
  function clampEye(ex, ey, ez) {
    return {
      x: clamp(ex, -0.6 * halfW, 0.6 * halfW),
      y: clamp(ey, -0.6 * HALF_H, 0.6 * HALF_H),
      z: clamp(ez, 1.6, 5.0)
    };
  }

  function setEye(ex, ey, ez, source) {
    if (mode === "flat" || isFlat()) return;
    if (source === "pointer" && mode !== "scroll") return;
    var c = clampEye(Number(ex) || 0, Number(ey) || 0, typeof ez === "number" ? ez : EZ0);
    target = c;
    if (!animate()) { target = { x: 0, y: 0, z: EZ0 }; }
    requestRender();
    try { document.dispatchEvent(new CustomEvent("tzp:eye", { detail: { ex: c.x, ey: c.y, ez: c.z, source: source || "neutral" } })); } catch (e) { /* ignore */ }
  }

  function setMode(m) {
    if (["scroll", "eye", "flat"].indexOf(m) === -1) return;
    mode = m;
    if (m !== "eye" && m !== "scroll") { /* flat */ }
    if (m === "scroll" || m === "flat") { target = { x: 0, y: 0, z: EZ0 }; }
    statusText();
    listeners.forEach(function (fn) { try { fn(mode); } catch (e) { /* ignore */ } });
    requestRender();
  }

  var api = window.TZPStage || {};
  api.setEye = setEye;
  api.getEye = function () { return { ex: current.x, ey: current.y, ez: current.z, target: { ex: target.x, ey: target.y, ez: target.z }, halfW: halfW, halfH: HALF_H, ez0: EZ0 }; };
  api.setMode = setMode;
  api.getMode = function () { return mode; };
  api.onChange = function (fn) { if (typeof fn === "function") listeners.push(fn); };
  api.getWebGLState = function () { return webglState; };
  api.getCamera = function () { return camera; };
  api.applyOffAxis = applyOffAxis;
  api.refreshStatus = statusText;
  window.TZPStage = api;

  /* ---------- Pointer parallax ---------- */
  var pointerBound = false;
  function onPointerMove(e) {
    if (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen") return;
    if (!fineMq.matches || mode !== "scroll" || isFlat() || reducedMq.matches || !animate()) return;
    var nx = (e.clientX / window.innerWidth) * 2 - 1;
    var ny = (e.clientY / window.innerHeight) * 2 - 1;
    setEye(nx * 0.18 * halfW, -ny * 0.18 * HALF_H, EZ0, "pointer");
  }
  function onPointerLeave() {
    if (mode === "scroll") setEye(0, 0, EZ0, "neutral");
  }
  function bindPointer(on) {
    if (on && !pointerBound) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      document.documentElement.addEventListener("pointerleave", onPointerLeave);
      window.addEventListener("blur", onPointerLeave);
      pointerBound = true;
    } else if (!on && pointerBound) {
      window.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("blur", onPointerLeave);
      pointerBound = false;
    }
  }

  /* ---------- Flat / visibility ---------- */
  function syncFlat() {
    if (isFlat()) {
      mode = "flat";
      bindPointer(false);
      target = { x: 0, y: 0, z: EZ0 };
      current = { x: 0, y: 0, z: EZ0 };
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      if (renderer) teardownWebGL("skipped");
      syncDom();
    } else {
      if (mode === "flat") mode = "scroll";
      bindPointer(true);
      if (!renderer) startWebGL();
      requestRender();
    }
    statusText();
  }

  function onReducedChange() {
    if (reducedMq.matches) {
      target = { x: 0, y: 0, z: EZ0 };
      current = { x: 0, y: 0, z: EZ0 };
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      if (renderer || canvas) teardownWebGL("skipped");
      syncDom();
    } else {
      if (!isFlat() && !renderer) startWebGL();
      requestRender();
    }
    statusText();
  }
  if (typeof reducedMq.addEventListener === "function") reducedMq.addEventListener("change", onReducedChange);
  else if (typeof reducedMq.addListener === "function") reducedMq.addListener(onReducedChange);

  document.addEventListener("tzp:flat-change", syncFlat);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
    } else {
      requestRender();
    }
  });
  window.addEventListener("resize", function () {
    halfW = stage.clientWidth / Math.max(1, stage.clientHeight);
    resize();
    requestRender();
  });
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(function () { resize(); }).observe(stage);
  }

  function init() {
    syncDom();
    syncFlat();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
