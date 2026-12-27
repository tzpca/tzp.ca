/* 3D Off-Axis "Fish Tank VR" demo. Three.js 0.170.0 recessed grid chamber with
   depth targets. Camera-off input: mouse move (fine pointers) or touch drag.
   Camera-on input: the shared local eye tracker (assets/eye-tracker.js) via
   window.TZPStage.setEye. No gyroscope / device orientation is used. */
(function () {
  "use strict";

  var THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";
  var root = document.documentElement;
  var main = document.getElementById("demo");
  var canvas = document.getElementById("demo-gl");
  if (!main || !canvas) return;

  var EZ0 = 3.0;
  var HALF_H = 1;
  var DEPTH = 6;
  var TAU = 0.060; /* single smoothing stage (tracker EMA removed in PR #5) */
  var reducedMq = window.matchMedia("(prefers-reduced-motion: reduce)");
  var fineMq = window.matchMedia("(pointer: fine)");
  var coarseMq = window.matchMedia("(pointer: coarse)");

  var THREE = null, renderer = null, scene = null, camera = null;
  var spinners = [];
  var halfW = 1;
  var target = { x: 0, y: 0, z: EZ0 };
  var current = { x: 0, y: 0, z: EZ0 };
  var mode = "scroll"; /* scroll = camera off (mouse/touch), eye = tracking */
  var webglState = "idle";
  var raf = 0, lastT = 0, lastInteraction = 0;
  var inputLabel = document.querySelector("[data-demo-input]");
  var readout = document.querySelector("[data-eye-readout]");
  var lastReadout = 0;

  function debug() { if (window.console && console.debug) console.debug.apply(console, arguments); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function isFlat() { return root.getAttribute("data-flat") === "true"; }
  function motionAllowed() { return !isFlat() && !reducedMq.matches; }
  function isMobileView() { return window.innerWidth <= 900 || coarseMq.matches; }

  function size() {
    var r = main.getBoundingClientRect();
    return { w: Math.max(1, Math.round(r.width)), h: Math.max(1, Math.round(r.height)) };
  }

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

  function line(pts, color, opacity) {
    return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map(function (p) { return new THREE.Vector3(p[0], p[1], p[2]); })), new THREE.LineBasicMaterial({ color: color, transparent: true, opacity: opacity }));
  }

  function segments(list, color, opacity) {
    var arr = [];
    list.forEach(function (s) { arr.push(s[0][0], s[0][1], s[0][2], s[1][0], s[1][1], s[1][2]); });
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(arr, 3));
    return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: color, transparent: true, opacity: opacity }));
  }

  function buildScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0f19);
    scene.fog = new THREE.FogExp2(0x070a12, 0.06);
    /* Architectural lighting so faceted solids show directional shading */
    scene.add(new THREE.AmbientLight(0x94a3b8, 0.55));
    var keyLight = new THREE.DirectionalLight(0xe2e8f0, 1.4);
    keyLight.position.set(2.4, 3.2, 4.0);
    scene.add(keyLight);
    var rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
    rimLight.position.set(-2.8, -1.6, 1.5);
    scene.add(rimLight);
    var accentLight = new THREE.PointLight(0xfbbf24, 0.45, 10);
    accentLight.position.set(1.5, 1.4, -0.8);
    scene.add(accentLight);
    spinners = [];
    var hw = halfW, hh = HALF_H;
    var W = hw, H = hh; /* walls meet the screen window at z = 0 */
    var fit = Math.min(1, hw / 0.95); /* shrink/reposition targets on narrow canvases so none crosses a side wall */

    /* Glass outline at z = 0 (the window frame) */
    scene.add(line([[-hw, -hh, 0], [hw, -hh, 0], [hw, hh, 0], [-hw, hh, 0], [-hw, -hh, 0]], 0x818cf8, 0.55));

    var segs = [];
    /* Ribs every 0.5 z on floor, ceiling, left and right walls */
    for (var z = -0.5; z >= -DEPTH - 1e-6; z -= 0.5) {
      segs.push([[-W, -H, z], [W, -H, z]]);
      segs.push([[-W, H, z], [W, H, z]]);
      segs.push([[-W, -H, z], [-W, H, z]]);
      segs.push([[W, -H, z], [W, H, z]]);
    }
    /* Longitudinal lines converging to the back */
    var n = 8;
    for (var i = 0; i <= n; i++) {
      var x = -W + (2 * W * i) / n;
      segs.push([[x, -H, 0], [x, -H, -DEPTH]]);
      segs.push([[x, H, 0], [x, H, -DEPTH]]);
    }
    var m = 6;
    for (var j = 0; j <= m; j++) {
      var y = -H + (2 * H * j) / m;
      segs.push([[-W, y, 0], [-W, y, -DEPTH]]);
      segs.push([[W, y, 0], [W, y, -DEPTH]]);
    }
    scene.add(segments(segs, 0x1f2738, 0.95));

    /* Back wall grid */
    var back = [];
    var bx = W, by = H;
    for (var gx = -bx; gx <= bx + 1e-6; gx += 0.25) back.push([[gx, -by, -DEPTH], [gx, by, -DEPTH]]);
    for (var gy = -by; gy <= by + 1e-6; gy += 0.25) back.push([[-bx, gy, -DEPTH], [bx, gy, -DEPTH]]);
    scene.add(segments(back, 0x384563, 0.9));

    /* Back wall ring */
    var ring = new THREE.Mesh(new THREE.TorusGeometry(0.62 * fit, 0.012 * fit, 8, 96), new THREE.MeshBasicMaterial({ color: 0x818cf8 }));
    ring.position.set(0, 0, -DEPTH + 0.01);
    scene.add(ring);
    var ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.30 * fit, 0.008 * fit, 8, 64), new THREE.MeshBasicMaterial({ color: 0x818cf8, transparent: true, opacity: 0.6 }));
    ring2.position.set(0, 0, -DEPTH + 0.01);
    scene.add(ring2);

    function stalk(x, yTop, z, color) {
      return line([[x, -H, z], [x, yTop, z]], color, 0.45);
    }

    /* Lit faceted solid: shaded mesh plus a crisp edge overlay */
    function solidShape(geometry, faceColor, emissiveColor, edgeColor, opacity) {
      var group = new THREE.Group();
      var mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
        color: faceColor,
        emissive: emissiveColor,
        emissiveIntensity: 0.32,
        roughness: 0.36,
        metalness: 0.2,
        flatShading: true,
        transparent: opacity < 1,
        opacity: opacity
      }));
      var edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 1), new THREE.LineBasicMaterial({ color: edgeColor, transparent: true, opacity: 0.92 }));
      edges.scale.setScalar(1.004);
      group.add(mesh);
      group.add(edges);
      return group;
    }

    /* Mid-chamber lit cube on a depth stalk at z = -4.5 */
    var cubeX = -Math.min(0.55 * Math.min(hw, 1.2), 0.40 * hw) * fit;
    var cube = solidShape(new THREE.BoxGeometry(0.42 * fit, 0.42 * fit, 0.42 * fit), 0x0c4a6e, 0x082f49, 0x38bdf8, 0.86);
    cube.position.set(cubeX, -0.25 * fit, -4.5);
    cube.rotation.set(0.42, 0.55, 0.15);
    scene.add(cube);
    scene.add(stalk(cubeX, -0.46 * fit, -4.5, 0x38bdf8));
    spinners.push({ obj: cube, speed: 0.25 });

    /* Mid-chamber lit octahedron on a stalk at z = -3.0 */
    var octX = Math.min(0.55 * Math.min(hw, 1.2), 0.46 * hw) * fit;
    var oct = solidShape(new THREE.OctahedronGeometry(0.30 * fit), 0x065f46, 0x022c22, 0x34d399, 0.86);
    oct.position.set(octX, -0.20 * fit, -3.0);
    oct.rotation.set(-0.38, 0.50, 0.22);
    scene.add(oct);
    scene.add(stalk(octX, -0.5 * fit, -3.0, 0x34d399));
    spinners.push({ obj: oct, speed: -0.35 });

    /* Foreground lit solids at z = -1.6, left (cube) and right (icosahedron) */
    var tx = Math.min(0.62 * Math.min(hw * 1.1, 1.3) * fit, 0.54 * hw);
    var fgLeft = solidShape(new THREE.BoxGeometry(0.24 * fit, 0.24 * fit, 0.24 * fit), 0x92400e, 0x451a03, 0xfbbf24, 0.96);
    fgLeft.position.set(-tx, 0.36 * fit, -1.6);
    fgLeft.rotation.set(0.52, 0.68, 0.22);
    scene.add(fgLeft);
    scene.add(stalk(-tx, 0.36 * fit - 0.14 * fit, -1.6, 0xfbbf24));
    spinners.push({ obj: fgLeft, speed: 0.22 });

    var fgRight = solidShape(new THREE.IcosahedronGeometry(0.16 * fit, 0), 0x0e7490, 0x083344, 0x38bdf8, 0.96);
    fgRight.position.set(tx, 0.36 * fit, -1.6);
    fgRight.rotation.set(0.45, -0.60, 0.18);
    scene.add(fgRight);
    scene.add(stalk(tx, 0.36 * fit - 0.16 * fit, -1.6, 0x38bdf8));
    spinners.push({ obj: fgRight, speed: -0.26 });

    /* Near-glass lit octahedron slightly in front of the glass, lower-left */
    var near = solidShape(new THREE.OctahedronGeometry(0.15 * fit, 0), 0x3730a3, 0x1e1b4b, 0x818cf8, 0.96);
    near.position.set(-Math.min(hw * 0.56, 0.62 * fit), -0.56 * fit, 0.20);
    near.rotation.set(0.48, 0.62, 0.25);
    scene.add(near);
    spinners.push({ obj: near, speed: 0.20 });

    camera = new THREE.PerspectiveCamera();
  }

  function fmt(v) { var n = Number(v) || 0; return (n >= 0 ? "+" : "\u2212") + Math.abs(n).toFixed(2); }

  var lastVars = {};
  function writeVar(name, value) {
    if (lastVars[name] === value) return;
    root.style.setProperty(name, value);
    lastVars[name] = value;
  }

  function updateReadout(force) {
    var now = performance.now();
    if (!force && now - lastReadout < 100) return;
    lastReadout = now;
    var x = clamp(current.x / halfW, -1, 1);
    var y = clamp(-current.y / HALF_H, -1, 1);
    writeVar("--eye-x", x.toFixed(4));
    writeVar("--eye-y", y.toFixed(4));
    writeVar("--eye-z", (current.z / EZ0).toFixed(4));
    var txt = "(" + fmt(x) + ", " + fmt(y) + ", " + (current.z / EZ0).toFixed(2) + ")";
    if (readout && readout.textContent !== txt) readout.textContent = txt;
  }

  function updateInputLabel() {
    if (!inputLabel) return;
    if (!motionAllowed()) { inputLabel.textContent = "Flat 2D is on"; return; }
    if (mode === "eye") { inputLabel.textContent = "Input: Camera (local)"; return; }
    inputLabel.textContent = coarseMq.matches && !fineMq.matches ? "Input: Touch" : "Input: Mouse / Touch";
  }

  function settled() {
    return Math.abs(target.x - current.x) < 0.0004 && Math.abs(target.y - current.y) < 0.0004 && Math.abs(target.z - current.z) < 0.0004;
  }

  function idleSpinAllowed() {
    return motionAllowed() && performance.now() - lastInteraction > 2500;
  }

  function tick(t) {
    raf = 0;
    if (document.hidden) return;
    var dt = lastT ? Math.min(0.1, (t - lastT) / 1000) : 1 / 60;
    lastT = t;
    if (motionAllowed()) {
      var k = 1 - Math.exp(-dt / TAU);
      current.x += (target.x - current.x) * k;
      current.y += (target.y - current.y) * k;
      current.z += (target.z - current.z) * k;
    } else {
      current.x = 0; current.y = 0; current.z = EZ0;
      target = { x: 0, y: 0, z: EZ0 };
    }
    if (settled()) { current.x = target.x; current.y = target.y; current.z = target.z; }
    var spinning = idleSpinAllowed();
    if (spinning) {
      spinners.forEach(function (s) {
        if (s.axis === "z") s.obj.rotation.z += s.speed * dt;
        else { s.obj.rotation.y += s.speed * dt; s.obj.rotation.x += s.speed * 0.6 * dt; }
      });
    }
    updateReadout(false);
    if (renderer && scene && camera) {
      applyOffAxis(camera, current.x, current.y, current.z, halfW, HALF_H);
      renderer.render(scene, camera);
    }
    if (!settled() || spinning) schedule();
  }

  function schedule() {
    if (raf || document.hidden) return;
    raf = requestAnimationFrame(tick);
  }
  function requestRender() { lastT = 0; schedule(); }

  function pixelRatioCap() {
    var mobile = window.innerWidth <= 900 || coarseMq.matches;
    return Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 2);
  }

  function resize() {
    if (renderer) renderer.setPixelRatio(pixelRatioCap());
    var s = size();
    var next = s.w / s.h;
    if (renderer) {
      renderer.setSize(s.w, s.h, false);
      if (Math.abs(next - halfW) > 0.001 && THREE) {
        halfW = next;
        scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
        buildScene();
      }
    }
    halfW = next;
    requestRender();
  }

  function webglAvailable(c) {
    try { return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { return false; }
  }

  function fallback(on) {
    root.setAttribute("data-demo-webgl", on ? "off" : "on");
  }

  function startWebGL() {
    if (webglState === "loading" || webglState === "on") return;
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.id = "demo-gl";
      canvas.className = "demo-gl";
      canvas.setAttribute("aria-hidden", "true");
      main.insertBefore(canvas, main.firstChild);
    }
    if (!webglAvailable(canvas)) {
      webglState = "failed";
      canvas.remove(); canvas = null;
      fallback(true);
      return;
    }
    webglState = "loading";
    import(THREE_URL).then(function (mod) {
      THREE = mod;
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: "low-power" });
      renderer.setPixelRatio(pixelRatioCap());
      var s = size();
      halfW = s.w / s.h;
      buildScene();
      renderer.setSize(s.w, s.h, false);
      canvas.addEventListener("webglcontextlost", function (e) {
        e.preventDefault();
        webglState = "failed";
        renderer = null;
        if (canvas) { canvas.remove(); canvas = null; }
        fallback(true);
      });
      bindCanvasInput();
      webglState = "on";
      fallback(false);
      requestRender();
    }).catch(function (err) {
      debug("Demo WebGL unavailable; showing fallback chamber.", err && err.message);
      webglState = "failed";
      if (canvas) { canvas.remove(); canvas = null; }
      fallback(true);
    });
  }

  /* ---------- Eye API (shared with eye-tracker.js) ---------- */
  function setEye(ex, ey, ez, source) {
    if (!motionAllowed()) return;
    if (source === "pointer" && mode === "eye") return;
    var gain = source === "eye" && isMobileView() ? 1.35 : 1;
    var x = (Number(ex) || 0) * gain, y = (Number(ey) || 0) * gain;
    var xLim = 0.95 * Math.max(halfW, 1.0);
    var yLim = 0.90;
    target = {
      x: clamp(x, -xLim, xLim),
      y: clamp(y, -yLim, yLim),
      z: clamp(typeof ez === "number" ? ez : EZ0, 2.4, 3.6)
    };
    lastInteraction = performance.now();
    requestRender();
  }
  function setMode(m) {
    if (["scroll", "eye", "flat"].indexOf(m) === -1) return;
    mode = m;
    if (m !== "eye") target = { x: 0, y: 0, z: EZ0 };
    if (m === "eye") root.setAttribute("data-eye", "on"); else root.removeAttribute("data-eye");
    updateInputLabel();
    requestRender();
  }

  window.TZPStage = Object.assign(window.TZPStage || {}, {
    setEye: setEye,
    getEye: function () { return { ex: current.x, ey: current.y, ez: current.z, target: { ex: target.x, ey: target.y, ez: target.z }, halfW: halfW, halfH: HALF_H, ez0: EZ0 }; },
    setMode: setMode,
    getMode: function () { return mode; },
    getCamera: function () { return camera; },
    getWebGLState: function () { return webglState; },
    applyOffAxis: applyOffAxis,
    refreshStatus: function () { updateReadout(true); },
    getDebug: function () {
      return {
        mode: mode,
        webgl: webglState,
        current: { ex: current.x, ey: current.y, ez: current.z },
        target: { ex: target.x, ey: target.y, ez: target.z },
        halfW: halfW,
        projection: camera ? [camera.projectionMatrix.elements[8], camera.projectionMatrix.elements[9]] : null,
        cameraPosition: camera ? [camera.position.x, camera.position.y, camera.position.z] : null
      };
    }
  });

  /* ---------- Mouse / touch fallback ---------- */
  function onPointerMove(e) {
    if (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen") return;
    if (!fineMq.matches || mode === "eye" || !motionAllowed()) return;
    var nx = (e.clientX / window.innerWidth) * 2 - 1;
    var ny = (e.clientY / window.innerHeight) * 2 - 1;
    setEye(nx * 0.5 * halfW, -ny * 0.5, EZ0, "pointer");
  }
  function onLeave() { if (mode !== "eye") setEye(0, 0, EZ0, "neutral"); }

  var drag = null;
  function bindCanvasInput() {
    if (!canvas) return;
    canvas.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" || mode === "eye" || !motionAllowed()) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    canvas.addEventListener("pointermove", function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = (e.clientX - drag.x) / window.innerWidth;
      var dy = (e.clientY - drag.y) / window.innerHeight;
      setEye(clamp(dx * 2, -1, 1) * 0.5 * halfW, -clamp(dy * 2, -1, 1) * 0.5, EZ0, "pointer");
    });
    function end(e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      drag = null;
      onLeave();
    }
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
  }

  window.addEventListener("pointermove", onPointerMove, { passive: true });
  document.documentElement.addEventListener("pointerleave", onLeave);
  window.addEventListener("blur", onLeave);
  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange", resize);
  if (typeof ResizeObserver === "function") new ResizeObserver(resize).observe(main);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
    else requestRender();
  });
  function onModeChange() {
    if (!motionAllowed()) { target = { x: 0, y: 0, z: EZ0 }; current = { x: 0, y: 0, z: EZ0 }; }
    root.classList.toggle("demo-static", !motionAllowed());
    updateInputLabel();
    requestRender();
  }
  document.addEventListener("tzp:flat-change", onModeChange);
  if (reducedMq.addEventListener) reducedMq.addEventListener("change", onModeChange);

  function init() {
    var s = size();
    halfW = s.w / s.h;
    root.classList.toggle("demo-static", !motionAllowed());
    updateInputLabel();
    updateReadout(true);
    startWebGL();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
