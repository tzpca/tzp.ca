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

  var EZ0 = 3.0; /* default resting distance; live value is tune.ez0 */
  var HALF_H = 1;
  var DEPTH = 6;
  var TAU = 0.060; /* default smoothing; live value is tune.smoothMs / 1000 (single smoothing stage, tracker EMA removed in PR #5) */
  /* Demo tuning (PR #7), changed only by the Tuning panel or window.TZPStage.setTuning. */
  var tune = { maxRange: 0.95, smoothMs: 60, ez0: 3.0 };
  var STAGE_TUNING_RANGE = { maxRange: [0.3, 4.0], smoothMs: [5, 300], ez0: [1.5, 12.0] };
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
    near = near || FLOAT_NEAR; far = far || 50;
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
    staticGroup = new THREE.Group();
    floatingGroup = new THREE.Group();
    scene.add(staticGroup);
    scene.add(floatingGroup);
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

    /* Calm dark interior: opaque back wall and four chamber walls (slight tone differences) */
    var backWall = new THREE.Mesh(new THREE.PlaneGeometry(2 * hw, 2 * hh), new THREE.MeshBasicMaterial({ color: 0x080b12 }));
    backWall.position.set(0, 0, -DEPTH);
    scene.add(backWall);
    var floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * hw, DEPTH), new THREE.MeshBasicMaterial({ color: 0x090d15 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -hh, -DEPTH / 2);
    scene.add(floor);
    var ceiling = new THREE.Mesh(new THREE.PlaneGeometry(2 * hw, DEPTH), new THREE.MeshBasicMaterial({ color: 0x0c111b }));
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, hh, -DEPTH / 2);
    scene.add(ceiling);
    var leftWall = new THREE.Mesh(new THREE.PlaneGeometry(DEPTH, 2 * hh), new THREE.MeshBasicMaterial({ color: 0x0a0e16 }));
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-hw, 0, -DEPTH / 2);
    scene.add(leftWall);
    var rightWall = new THREE.Mesh(new THREE.PlaneGeometry(DEPTH, 2 * hh), new THREE.MeshBasicMaterial({ color: 0x0a0e16 }));
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(hw, 0, -DEPTH / 2);
    scene.add(rightWall);

    /* Receding interior grid over the dark walls: ribs every 0.5 z plus longitudinal lines */
    var eps = 0.002; /* lift the lines just off the opaque walls to avoid z-fighting */
    var segs = [];
    for (var z = -0.5; z >= -DEPTH - 1e-6; z -= 0.5) {
      segs.push([[-W, -H + eps, z], [W, -H + eps, z]]);
      segs.push([[-W, H - eps, z], [W, H - eps, z]]);
      segs.push([[-W + eps, -H, z], [-W + eps, H, z]]);
      segs.push([[W - eps, -H, z], [W - eps, H, z]]);
    }
    var n = 8;
    for (var i = 0; i <= n; i++) {
      var x = -W + (2 * W * i) / n;
      segs.push([[x, -H + eps, 0], [x, -H + eps, -DEPTH]]);
      segs.push([[x, H - eps, 0], [x, H - eps, -DEPTH]]);
    }
    var m = 6;
    for (var j = 0; j <= m; j++) {
      var y = -H + (2 * H * j) / m;
      segs.push([[-W + eps, y, 0], [-W + eps, y, -DEPTH]]);
      segs.push([[W - eps, y, 0], [W - eps, y, -DEPTH]]);
    }
    scene.add(segments(segs, 0x1e293b, 0.70));

    /* Back-wall grid at 0.25 spacing */
    var back = [];
    var bx = W, by = H;
    for (var gx = -bx; gx <= bx + 1e-6; gx += 0.25) back.push([[gx, -by, -DEPTH + eps], [gx, by, -DEPTH + eps]]);
    for (var gy = -by; gy <= by + 1e-6; gy += 0.25) back.push([[-bx, gy, -DEPTH + eps], [bx, gy, -DEPTH + eps]]);
    scene.add(segments(back, 0x2f3e59, 0.65));

    /* Thick stepped outer bezel at z = 0 (no center mullions) */
    var bezelScale = Math.max(0.75, fit);
    var bw = 0.11 * bezelScale, bd = 0.08;
    var lw = 0.022 * bezelScale, ld = 0.028;
    var tw = 0.005;
    var frameMat = new THREE.MeshStandardMaterial({ color: 0x182030, metalness: 0.55, roughness: 0.38 });
    function bar(w, h, d, x, y, zz, mat) {
      var b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      b.position.set(x, y, zz);
      scene.add(b);
      return b;
    }
    bar(bw, 2 * hh, bd, -(hw - bw / 2), 0, 0, frameMat);
    bar(bw, 2 * hh, bd, hw - bw / 2, 0, 0, frameMat);
    bar(2 * hw, bw, bd, 0, hh - bw / 2, 0, frameMat);
    bar(2 * hw, bw, bd, 0, -(hh - bw / 2), 0, frameMat);
    /* Stepped inner bevel lip, slightly toward the viewer */
    var lipMat = new THREE.MeshStandardMaterial({ color: 0x36445c, metalness: 0.6, roughness: 0.32 });
    var lipX = hw - bw - lw / 2, lipY = hh - bw - lw / 2;
    bar(lw, 2 * (hh - bw), ld, -lipX, 0, 0.012, lipMat);
    bar(lw, 2 * (hh - bw), ld, lipX, 0, 0.012, lipMat);
    bar(2 * (hw - bw), lw, ld, 0, lipY, 0.012, lipMat);
    bar(2 * (hw - bw), lw, ld, 0, -lipY, 0.012, lipMat);
    /* Crisp inner highlight trim */
    var trimMat = new THREE.MeshStandardMaterial({ color: 0x4f6282, metalness: 0.6, roughness: 0.32 });
    var trimX = hw - bw - lw - tw / 2, trimY = hh - bw - lw - tw / 2;
    var trimD = 0.012, trimZ = 0.012 + ld / 2 - trimD / 2 + 0.001;
    bar(tw, 2 * (hh - bw - lw), trimD, -trimX, 0, trimZ, trimMat);
    bar(tw, 2 * (hh - bw - lw), trimD, trimX, 0, trimZ, trimMat);
    bar(2 * (hw - bw - lw), tw, trimD, 0, trimY, trimZ, trimMat);
    bar(2 * (hw - bw - lw), tw, trimD, 0, -trimY, trimZ, trimMat);

    /* Faint glass pane across the inner opening, drawn after the solids so they can occlude it */
    var openW = 2 * (hw - bw - lw - tw), openH = 2 * (hh - bw - lw - tw);
    var glass = new THREE.Mesh(new THREE.PlaneGeometry(openW, openH), new THREE.MeshBasicMaterial({ color: 0x9fb4d8, transparent: true, opacity: 0.035, depthWrite: false, depthTest: true }));
    glass.position.set(0, 0, -0.004);
    glass.renderOrder = 3;
    scene.add(glass);

    /* Back wall ring */
    var ring = new THREE.Mesh(new THREE.TorusGeometry(0.62 * fit, 0.012 * fit, 8, 96), new THREE.MeshBasicMaterial({ color: 0x818cf8, transparent: true, opacity: 0.8 }));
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
    staticGroup.add(cube);
    staticGroup.add(stalk(cubeX, -0.46 * fit, -4.5, 0x38bdf8));
    spinners.push({ obj: cube, speed: 0.25 });

    /* Mid-chamber lit octahedron on a stalk at z = -3.0 */
    var octX = Math.min(0.55 * Math.min(hw, 1.2), 0.46 * hw) * fit;
    var oct = solidShape(new THREE.OctahedronGeometry(0.30 * fit), 0x065f46, 0x022c22, 0x34d399, 0.86);
    oct.position.set(octX, -0.20 * fit, -3.0);
    oct.rotation.set(-0.38, 0.50, 0.22);
    staticGroup.add(oct);
    staticGroup.add(stalk(octX, -0.5 * fit, -3.0, 0x34d399));
    spinners.push({ obj: oct, speed: -0.35 });

    /* Foreground lit solids at z = -1.6, left (cube) and right (icosahedron) */
    var tx = Math.min(0.62 * Math.min(hw * 1.1, 1.3) * fit, 0.54 * hw);
    var fgLeft = solidShape(new THREE.BoxGeometry(0.24 * fit, 0.24 * fit, 0.24 * fit), 0x92400e, 0x451a03, 0xfbbf24, 0.96);
    fgLeft.position.set(-tx, 0.36 * fit, -1.6);
    fgLeft.rotation.set(0.52, 0.68, 0.22);
    staticGroup.add(fgLeft);
    staticGroup.add(stalk(-tx, 0.36 * fit - 0.14 * fit, -1.6, 0xfbbf24));
    spinners.push({ obj: fgLeft, speed: 0.22 });

    var fgRight = solidShape(new THREE.IcosahedronGeometry(0.16 * fit, 0), 0x0e7490, 0x083344, 0x38bdf8, 0.96);
    fgRight.position.set(tx, 0.36 * fit, -1.6);
    fgRight.rotation.set(0.45, -0.60, 0.18);
    staticGroup.add(fgRight);
    staticGroup.add(stalk(tx, 0.36 * fit - 0.16 * fit, -1.6, 0x38bdf8));
    spinners.push({ obj: fgRight, speed: -0.26 });

    /* Near-glass lit octahedron slightly in front of the glass, lower-left */
    var near = solidShape(new THREE.OctahedronGeometry(0.15 * fit, 0), 0x3730a3, 0x1e1b4b, 0x818cf8, 0.96);
    near.position.set(-Math.min(hw * 0.56, 0.62 * fit), -0.56 * fit, 0.20);
    near.rotation.set(0.48, 0.62, 0.25);
    staticGroup.add(near);
    spinners.push({ obj: near, speed: 0.20 });

    buildFloaters(fit);
    applySceneStyle();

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
    writeVar("--eye-z", (current.z / tune.ez0).toFixed(4));
    var txt = "(" + fmt(x) + ", " + fmt(y) + ", " + (current.z / tune.ez0).toFixed(2) + ")";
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
      var k = 1 - Math.exp(-dt / (tune.smoothMs / 1000));
      current.x += (target.x - current.x) * k;
      current.y += (target.y - current.y) * k;
      current.z += (target.z - current.z) * k;
    } else {
      current.x = 0; current.y = 0; current.z = tune.ez0;
      target = { x: 0, y: 0, z: tune.ez0 };
    }
    if (settled()) { current.x = target.x; current.y = target.y; current.z = target.z; }
    var spinning = idleSpinAllowed();
    if (spinning && !(staticGroup && staticGroup.visible === false)) {
      spinners.forEach(function (s) {
        if (s.axis === "z") s.obj.rotation.z += s.speed * dt;
        else { s.obj.rotation.y += s.speed * dt; s.obj.rotation.x += s.speed * 0.6 * dt; }
      });
    }
    var floatingActive = !!(floatingGroup && floatingGroup.visible && webglState === "on");
    if (floatingActive) {
      floatClock += dt * (motionAllowed() ? 1 : 0.5);
      updateFloaters();
    }
    updateReadout(false);
    if (renderer && scene && camera) {
      applyOffAxis(camera, current.x, current.y, current.z, halfW, HALF_H);
      renderer.render(scene, camera);
    }
    if (!settled() || spinning || floatingActive) schedule();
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

  function zLo() { return Math.max(1.2, tune.ez0 * 0.8); }
  function zHi() { return tune.ez0 * 1.2; }

  function getStageTuning() {
    return { maxRange: tune.maxRange, smoothMs: tune.smoothMs, ez0: tune.ez0 };
  }
  function setStageTuning(partial) {
    if (partial && typeof partial === "object") {
      var ez0Changed = false;
      Object.keys(STAGE_TUNING_RANGE).forEach(function (k) {
        var v = partial[k];
        if (typeof v !== "number" || !isFinite(v)) return;
        v = clamp(v, STAGE_TUNING_RANGE[k][0], STAGE_TUNING_RANGE[k][1]);
        if (k === "ez0" && v !== tune.ez0) ez0Changed = true;
        tune[k] = v;
      });
      if (ez0Changed) {
        if (mode !== "eye") target.z = tune.ez0;
        target.z = clamp(target.z, zLo(), zHi());
      }
      if (partial.maxRange !== undefined) {
        var xLim = tune.maxRange * Math.max(halfW, 1.0);
        var yLim = tune.maxRange * (0.90 / 0.95);
        target.x = clamp(target.x, -xLim, xLim);
        target.y = clamp(target.y, -yLim, yLim);
      }
    }
    requestRender();
    updateReadout(true);
    return getStageTuning();
  }

  /* ---------- Eye API (shared with eye-tracker.js) ---------- */
  function setEye(ex, ey, ez, source) {
    if (!motionAllowed()) return;
    if (source === "pointer" && mode === "eye") return;
    var gain = source === "eye" && isMobileView() ? 1.35 : 1;
    var x = (Number(ex) || 0) * gain, y = (Number(ey) || 0) * gain;
    var xLim = tune.maxRange * Math.max(halfW, 1.0);
    var yLim = tune.maxRange * (0.90 / 0.95);
    target = {
      x: clamp(x, -xLim, xLim),
      y: clamp(y, -yLim, yLim),
      z: clamp(typeof ez === "number" ? ez : tune.ez0, zLo(), zHi())
    };
    lastInteraction = performance.now();
    requestRender();
  }
  function setMode(m) {
    if (["scroll", "eye", "flat"].indexOf(m) === -1) return;
    mode = m;
    if (m !== "eye") target = { x: 0, y: 0, z: tune.ez0 };
    if (m === "eye") root.setAttribute("data-eye", "on"); else root.removeAttribute("data-eye");
    updateInputLabel();
    requestRender();
  }

  window.TZPStage = Object.assign(window.TZPStage || {}, {
    setEye: setEye,
    getEye: function () { return { ex: current.x, ey: current.y, ez: current.z, target: { ex: target.x, ey: target.y, ez: target.z }, halfW: halfW, halfH: HALF_H, ez0: tune.ez0 }; },
    setMode: setMode,
    setTuning: setStageTuning,
    getTuning: getStageTuning,
    getMode: function () { return mode; },
    getCamera: function () { return camera; },
    getWebGLState: function () { return webglState; },
    applyOffAxis: applyOffAxis,
    refreshStatus: function () { updateReadout(true); },
    getSceneStyle: function () { return sceneStyle; },
    getDebug: function () {
      return {
        mode: mode,
        sceneStyle: sceneStyle,
        staticVisible: staticGroup ? staticGroup.visible : null,
        floatingVisible: floatingGroup ? floatingGroup.visible : null,
        floaterCount: floaters.length,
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
    setEye(nx * 0.5 * halfW, -ny * 0.5, tune.ez0, "pointer");
  }
  function onLeave() { if (mode !== "eye") setEye(0, 0, tune.ez0, "neutral"); }

  var drag = null;
  function bindCanvasInput() {
    if (!canvas) return;
    canvas.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" || mode === "eye" || !motionAllowed()) return;
      if (pinch || suppressDrag || touchPoints.size > 0) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    canvas.addEventListener("pointermove", function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = (e.clientX - drag.x) / window.innerWidth;
      var dy = (e.clientY - drag.y) / window.innerHeight;
      setEye(clamp(dx * 2, -1, 1) * 0.5 * halfW, -clamp(dy * 2, -1, 1) * 0.5, tune.ez0, "pointer");
    });
    function end(e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      drag = null;
      onLeave();
    }
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
    bindPinchZoom();
  }

  /* ---------- Pinch-to-zoom adjusts ez0 (canvas only) ---------- */
  var touchPoints = new Map();
  var pinch = null;
  var suppressDrag = false;
  var applyPinchEz0 = function () {};
  var showZoomPill = function () {};
  var scheduleZoomPillHide = function () {};

  function touchDist() {
    var pts = [];
    touchPoints.forEach(function (pt) { pts.push(pt); });
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }
  function roundEz0(v) { return Math.round(clamp(v, 1.5, 12.0) * 10) / 10; }

  function bindPinchZoom() {
    if (!canvas) return;
    canvas.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" || isFlat()) return;
      touchPoints.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchPoints.size === 2 && !pinch) {
        drag = null; /* cancel 1-finger drag without snapping back to neutral */
        var d = touchDist();
        if (d >= 4) {
          pinch = { startDist: d, startEz0: tune.ez0 };
          suppressDrag = true;
          showZoomPill(tune.ez0);
        }
      }
    });
    canvas.addEventListener("pointermove", function (e) {
      if (e.pointerType === "mouse" || !touchPoints.has(e.pointerId)) return;
      touchPoints.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!pinch || touchPoints.size < 2) return;
      var d = touchDist();
      if (!(d > 0)) return;
      applyPinchEz0(roundEz0(pinch.startEz0 * (d / pinch.startDist)));
      showZoomPill(tune.ez0);
    });
    function endTouch(e) {
      if (!e || e.pointerType === "mouse") return;
      if (!touchPoints.has(e.pointerId)) return;
      touchPoints.delete(e.pointerId);
      if (pinch && touchPoints.size < 2) {
        pinch = null;
        saveTuning();
        scheduleZoomPillHide();
      }
      if (touchPoints.size === 0) suppressDrag = false;
    }
    canvas.addEventListener("pointerup", endTouch);
    canvas.addEventListener("pointercancel", endTouch);
    canvas.addEventListener("lostpointercapture", endTouch);

    var wheelEz0 = null;
    var wheelTimer = 0;
    canvas.addEventListener("wheel", function (e) {
      if (!e.ctrlKey || isFlat()) return;
      e.preventDefault();
      var dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 16;
      dy = clamp(dy, -60, 60);
      if (wheelEz0 === null) wheelEz0 = tune.ez0;
      wheelEz0 = clamp(wheelEz0 * Math.exp(-dy * 0.008), 1.5, 12.0);
      applyPinchEz0(roundEz0(wheelEz0));
      showZoomPill(tune.ez0);
      if (wheelTimer) clearTimeout(wheelTimer);
      wheelTimer = setTimeout(function () {
        wheelTimer = 0;
        wheelEz0 = null;
        saveTuning();
        scheduleZoomPillHide();
      }, 250);
    }, { passive: false });

    ["gesturestart", "gesturechange", "gestureend"].forEach(function (name) {
      canvas.addEventListener(name, function (e) { e.preventDefault(); }, { passive: false });
    });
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
    if (!motionAllowed() && sceneStyle === "floating") { sceneStyle = "static"; applySceneStyle(); }
    if (!motionAllowed()) { target = { x: 0, y: 0, z: tune.ez0 }; current = { x: 0, y: 0, z: tune.ez0 }; }
    root.classList.toggle("demo-static", !motionAllowed());
    updateInputLabel();
    requestRender();
  }
  document.addEventListener("tzp:flat-change", onModeChange);
  if (reducedMq.addEventListener) reducedMq.addEventListener("change", onModeChange);

  /* ---------- Static / Floating scene style ---------- */
  /* Floating is the default when motion is allowed; reduced motion / Flat 2D start in Static. Never persisted. */
  var sceneStyle = motionAllowed() ? "floating" : "static";
  var staticGroup = null, floatingGroup = null;
  var floaters = [];
  var floatClock = 0; /* seconds of floating animation time; kept across rebuilds */
  var floatHw = 1, floatFit = 1;
  var sceneButtons = [];

  var FLOAT_Z_BACK = -DEPTH + 0.15;
  /* Each floater ends at current.z + radius + 0.05, so its rear passes the eye before it wraps. */
  var FLOAT_END_MARGIN = 0.05;
  var FLOAT_NEAR = 0.045;
  /* Per-fragment front-to-back fade in view depth: opaque at >= FADE_START, gone at <= FADE_END. */
  var FADE_START = 0.065, FADE_END = 0.050;

  function makeFadeUniforms() {
    return { uBackFade: { value: 0 }, uFadeStart: { value: FADE_START }, uFadeEnd: { value: FADE_END } };
  }

  function attachFaceFade(mat, fu) {
    mat.onBeforeCompile = function (shader) {
      shader.uniforms.uBackFade = fu.uBackFade;
      shader.uniforms.uFadeStart = fu.uFadeStart;
      shader.uniforms.uFadeEnd = fu.uFadeEnd;
      shader.fragmentShader = "uniform float uBackFade;\nuniform float uFadeStart;\nuniform float uFadeEnd;\n" +
        shader.fragmentShader.replace("#include <opaque_fragment>",
          "float demoFade = smoothstep(uFadeEnd, uFadeStart, vViewPosition.z) * uBackFade;\n" +
          "diffuseColor.a *= demoFade;\n" +
          "if (diffuseColor.a < 0.01) discard;\n" +
          "#include <opaque_fragment>");
    };
    mat.customProgramCacheKey = function () { return "demo-face-depth-fade"; };
  }

  function attachEdgeFade(mat, fu) {
    mat.onBeforeCompile = function (shader) {
      shader.uniforms.uBackFade = fu.uBackFade;
      shader.uniforms.uFadeStart = fu.uFadeStart;
      shader.uniforms.uFadeEnd = fu.uFadeEnd;
      shader.vertexShader = "varying float vDemoViewDepth;\n" +
        shader.vertexShader.replace("#include <project_vertex>",
          "#include <project_vertex>\nvDemoViewDepth = - mvPosition.z;");
      shader.fragmentShader = "uniform float uBackFade;\nuniform float uFadeStart;\nuniform float uFadeEnd;\nvarying float vDemoViewDepth;\n" +
        shader.fragmentShader.replace("#include <opaque_fragment>",
          "float demoFade = smoothstep(uFadeEnd, uFadeStart, vDemoViewDepth) * uBackFade;\n" +
          "diffuseColor.a *= demoFade;\n" +
          "if (diffuseColor.a < 0.01) discard;\n" +
          "#include <opaque_fragment>");
    };
    mat.customProgramCacheKey = function () { return "demo-edge-depth-fade"; };
  }
  var FLOAT_PALETTE = [
    [0x0c4a6e, 0x082f49, 0x38bdf8],
    [0x065f46, 0x022c22, 0x34d399],
    [0x92400e, 0x451a03, 0xfbbf24],
    [0x0e7490, 0x083344, 0x38bdf8],
    [0x3730a3, 0x1e1b4b, 0x818cf8]
  ];

  function smoothstep(a, b, x) {
    var t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  /* Deterministic pseudo-random value in [0, 1) from an integer seed. */
  function seeded(n) {
    var x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  function buildFloaters(fit) {
    floaters = [];
    floatHw = halfW;
    floatFit = fit;
    var count = isMobileView() ? 12 : 16;
    var geos = [
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.OctahedronGeometry(1, 0),
      new THREE.IcosahedronGeometry(1, 0)
    ];
    var radii = [Math.sqrt(3) / 2, 1, 1];
    var laneScale = Math.min(halfW, 1.2);
    for (var i = 0; i < count; i++) {
      var gi = i % 3;
      var pal = FLOAT_PALETTE[i % FLOAT_PALETTE.length];
      var geo = geos[gi];
      var group = new THREE.Group();
      var meshMat = new THREE.MeshStandardMaterial({
        color: pal[0], emissive: pal[1], emissiveIntensity: 0.32, roughness: 0.36, metalness: 0.2,
        flatShading: true, transparent: true, opacity: 0.9, depthWrite: true
      });
      var edgeMat = new THREE.LineBasicMaterial({ color: pal[2], transparent: true, opacity: 0.92, depthWrite: true });
      var fadeUniforms = makeFadeUniforms();
      attachFaceFade(meshMat, fadeUniforms);
      attachEdgeFade(edgeMat, fadeUniforms);
      var mesh = new THREE.Mesh(geo, meshMat);
      mesh.renderOrder = 1;
      var edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 1), edgeMat);
      edges.scale.setScalar(1.004);
      edges.renderOrder = 2;
      group.add(mesh);
      group.add(edges);
      var size = 0.16 + 0.14 * seeded(i * 7 + 1);
      group.scale.setScalar(size * fit);
      floatingGroup.add(group);
      /* Lanes: spread across x, alternating sides so neighbours in phase are far apart. */
      var laneT = ((i * 5) % count) / (count - 1); /* 0..1, scrambled order */
      var laneX = (-0.62 + 1.24 * laneT) * laneScale;
      var laneY = -0.55 + 1.10 * seeded(i * 7 + 2);
      /* Dead-centre lanes so a close pass fills the canvas. */
      if ((count === 12 && (i === 1 || i === 6)) || (count === 16 && (i === 8 || i === 11))) { laneX = 0; laneY = 0; }
      var sign = i % 2 === 0 ? 1 : -1;
      floaters.push({
        obj: group,
        meshMat: meshMat,
        edgeMat: edgeMat,
        fadeUniforms: fadeUniforms,
        baseOpacity: 0.9,
        edgeOpacity: 0.92,
        radius: radii[gi] * size * fit,
        laneX: laneX,
        laneY: laneY,
        phase: (i / count + 0.37 / count * seeded(i * 7 + 3)) % 1,
        speed: 0.030 + 0.018 * seeded(i * 7 + 4),
        orbitRx: 0.04 + 0.08 * seeded(i * 7 + 5),
        orbitRy: 0.04 + 0.08 * seeded(i * 7 + 6),
        orbitRate: 0.25 + 0.25 * seeded(i * 7 + 7),
        orbitPhase: seeded(i * 7 + 8) * Math.PI * 2,
        spinX: sign * (0.12 + 0.23 * seeded(i * 7 + 9)),
        spinY: -sign * (0.12 + 0.23 * seeded(i * 7 + 10)),
        spinZ: (i % 3 === 0 ? -1 : 1) * (0.12 + 0.23 * seeded(i * 7 + 11)),
        rot0x: seeded(i * 7 + 12) * Math.PI,
        rot0y: seeded(i * 7 + 13) * Math.PI,
        rot0z: seeded(i * 7 + 14) * Math.PI
      });
    }
    updateFloaters();
  }

  /* In-place updates only: no allocations per frame. */
  function updateFloaters() {
    for (var i = 0; i < floaters.length; i++) {
      var s = floaters[i];
      var u = s.phase + floatClock * s.speed;
      u = u - Math.floor(u);
      var zEnd = current.z + s.radius + FLOAT_END_MARGIN;
      var pathLen = zEnd - FLOAT_Z_BACK;
      var refLen = 3.0 + s.radius + FLOAT_END_MARGIN - FLOAT_Z_BACK;
      if (pathLen > 0) {
        u = s.phase + floatClock * s.speed * (refLen / pathLen);
        u = u - Math.floor(u);
      }
      var z = FLOAT_Z_BACK + pathLen * u;
      var orbitScale = 1 - smoothstep(0.62, 0.88, u);
      var x = s.laneX + orbitScale * s.orbitRx * Math.sin(s.orbitPhase + floatClock * s.orbitRate);
      var y = s.laneY + orbitScale * s.orbitRy * Math.cos(s.orbitPhase * 1.3 + floatClock * s.orbitRate * 0.8);
      var xLim = 0.9 * floatHw - s.radius;
      var yLim = 0.88 * HALF_H - s.radius;
      if (xLim < 0) xLim = 0;
      if (yLim < 0) yLim = 0;
      x = clamp(x, -xLim, xLim);
      y = clamp(y, -yLim, yLim);
      s.obj.position.set(x, y, z);
      s.obj.rotation.set(s.rot0x + floatClock * s.spinX, s.rot0y + floatClock * s.spinY, s.rot0z + floatClock * s.spinZ);
      var backFade = smoothstep(0, 0.10, u);
      s.fadeUniforms.uBackFade.value = backFade;
      s.obj.visible = backFade > 0.01;
    }
  }

  function applySceneStyle() {
    if (staticGroup) staticGroup.visible = sceneStyle === "static";
    if (floatingGroup) floatingGroup.visible = sceneStyle === "floating";
    for (var i = 0; i < sceneButtons.length; i++) {
      sceneButtons[i].setAttribute("aria-pressed", sceneButtons[i].getAttribute("data-scene-style") === sceneStyle ? "true" : "false");
    }
  }

  function setSceneStyle(s) {
    if ((s !== "static" && s !== "floating") || s === sceneStyle) return;
    sceneStyle = s;
    applySceneStyle();
    requestRender();
  }

  function initSceneToggle() {
    /* Re-evaluate here: the Flat 2D preference is applied by site.js before this runs. */
    if (!motionAllowed()) sceneStyle = "static";
    sceneButtons = Array.prototype.slice.call(document.querySelectorAll("[data-scene-toggle] [data-scene-style]"));
    sceneButtons.forEach(function (b) {
      b.addEventListener("click", function () { setSceneStyle(b.getAttribute("data-scene-style")); });
    });
    applySceneStyle();
  }

  /* ---------- Tuning panel (PR #7) ---------- */
  var TUNE_KEY = "tzp-demo-tuning-v1";
  var TUNE_DEFAULTS = { xyGain: 4.4, zGain: 0.35, headTurnBlend: 0.0, maxRange: 0.95, smoothMs: 60, ez0: 3.0 };
  var TUNE_RANGE = { xyGain: [0.5, 16.0], zGain: [0.0, 3.0], headTurnBlend: [0.0, 3.0], maxRange: [0.3, 4.0], smoothMs: [5, 300], ez0: [1.5, 12.0] };
  var TUNE_DECIMALS = { xyGain: 1, zGain: 2, headTurnBlend: 2, maxRange: 2, smoothMs: 0, ez0: 1 };
  var TRACKER_KEYS = ["xyGain", "zGain", "headTurnBlend"];
  var STAGE_KEYS = ["maxRange", "smoothMs", "ez0"];
  var tuneValues = {};
  var tuneEdited = false;
  var tuneIpd = true; /* demo default: IPD-normalized X/Y on */
  Object.keys(TUNE_DEFAULTS).forEach(function (k) { tuneValues[k] = TUNE_DEFAULTS[k]; });

  function trackerApi() { return window.TZPEyeTracker || null; }
  function cleanTuneValue(k, v) {
    if (typeof v !== "number" || !isFinite(v)) return TUNE_DEFAULTS[k];
    return clamp(v, TUNE_RANGE[k][0], TUNE_RANGE[k][1]);
  }
  function loadStoredTuning() {
    var raw = null;
    try { raw = window.localStorage.getItem(TUNE_KEY); } catch (e) { raw = null; }
    if (!raw) return false;
    var obj = null;
    try { obj = JSON.parse(raw); } catch (e) { obj = null; }
    if (!obj || typeof obj !== "object") return false;
    Object.keys(TUNE_DEFAULTS).forEach(function (k) { tuneValues[k] = cleanTuneValue(k, obj[k]); });
    tuneIpd = typeof obj.ipdNormalize === "boolean" ? obj.ipdNormalize : true;
    return true;
  }
  function saveTuning() {
    var out = {};
    Object.keys(TUNE_DEFAULTS).forEach(function (k) { out[k] = tuneValues[k]; });
    out.ipdNormalize = tuneIpd;
    try { window.localStorage.setItem(TUNE_KEY, JSON.stringify(out)); } catch (e) { /* storage unavailable */ }
  }
  function pushTuning() {
    var t = trackerApi();
    if (t && typeof t.setTuning === "function") {
      var a = {};
      TRACKER_KEYS.forEach(function (k) { a[k] = tuneValues[k]; });
      a.ipdNormalize = tuneIpd;
      t.setTuning(a);
    }
    var b = {};
    STAGE_KEYS.forEach(function (k) { b[k] = tuneValues[k]; });
    setStageTuning(b);
  }

  function initTuningPanel() {
    var panel = document.getElementById("demo-tune-panel");
    var toggle = document.querySelector("[data-tune-toggle]");
    if (!panel || !toggle) return;
    var closeBtn = panel.querySelector("[data-tune-close]");
    var copyBtn = panel.querySelector("[data-tune-copy]");
    var resetBtn = panel.querySelector("[data-tune-reset]");
    var showBtn = panel.querySelector("[data-tune-show-text]");
    var statusEl = panel.querySelector("[data-tune-copy-status]");
    var textEl = panel.querySelector("[data-tune-text]");
    var zoomPill = document.querySelector("[data-zoom-pill]");
    var zoomHideTimer = 0;
    var zoomFadeTimer = 0;
    var reduceMotionMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    showZoomPill = function (v) {
      if (!zoomPill) return;
      if (zoomHideTimer) { clearTimeout(zoomHideTimer); zoomHideTimer = 0; }
      if (zoomFadeTimer) { clearTimeout(zoomFadeTimer); zoomFadeTimer = 0; }
      zoomPill.classList.remove("is-fading");
      zoomPill.textContent = "ez0 " + v.toFixed(1);
      zoomPill.hidden = false;
    };
    scheduleZoomPillHide = function () {
      if (!zoomPill) return;
      if (zoomHideTimer) clearTimeout(zoomHideTimer);
      zoomHideTimer = setTimeout(function () {
        zoomHideTimer = 0;
        if (reduceMotionMq.matches) { zoomPill.hidden = true; return; }
        zoomPill.classList.add("is-fading");
        zoomFadeTimer = setTimeout(function () {
          zoomFadeTimer = 0;
          zoomPill.hidden = true;
          zoomPill.classList.remove("is-fading");
        }, 300);
      }, 1100);
    };
    applyPinchEz0 = function (v) {
      v = cleanTuneValue("ez0", v);
      tuneEdited = true;
      tuneValues.ez0 = v;
      setStageTuning({ ez0: v });
      if (inputs.ez0) inputs.ez0.value = String(v);
      if (outputs.ez0) outputs.ez0.textContent = v.toFixed(TUNE_DECIMALS.ez0);
    };

    var ipdInput = panel.querySelector("[data-tune-ipd]");
    var ipdOut = panel.querySelector("[data-tune-ipd-val]");
    var inputs = {};
    var outputs = {};
    Object.keys(TUNE_DEFAULTS).forEach(function (k) {
      inputs[k] = panel.querySelector('[data-tune="' + k + '"]');
      outputs[k] = panel.querySelector('[data-tune-val="' + k + '"]');
    });

    function syncControls() {
      Object.keys(TUNE_DEFAULTS).forEach(function (k) {
        if (inputs[k]) inputs[k].value = String(tuneValues[k]);
        if (outputs[k]) outputs[k].textContent = tuneValues[k].toFixed(TUNE_DECIMALS[k]);
      });
      if (ipdInput) ipdInput.checked = tuneIpd;
      if (ipdOut) ipdOut.textContent = tuneIpd ? "on" : "off";
    }
    function setOpen(open) {
      panel.hidden = !open;
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    }
    toggle.addEventListener("click", function () { setOpen(panel.hidden); });
    if (closeBtn) closeBtn.addEventListener("click", function () { setOpen(false); toggle.focus(); });
    panel.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !panel.hidden) { setOpen(false); toggle.focus(); }
    });

    Object.keys(TUNE_DEFAULTS).forEach(function (k) {
      if (!inputs[k]) return;
      inputs[k].addEventListener("input", function () {
        tuneEdited = true;
        tuneValues[k] = cleanTuneValue(k, parseFloat(inputs[k].value));
        if (outputs[k]) outputs[k].textContent = tuneValues[k].toFixed(TUNE_DECIMALS[k]);
        if (TRACKER_KEYS.indexOf(k) !== -1) {
          var t = trackerApi();
          var a = {};
          a[k] = tuneValues[k];
          if (t && typeof t.setTuning === "function") t.setTuning(a);
        } else {
          var b = {};
          b[k] = tuneValues[k];
          setStageTuning(b);
        }
        saveTuning();
      });
    });

    if (ipdInput) ipdInput.addEventListener("change", function () {
      tuneEdited = true;
      tuneIpd = !!ipdInput.checked;
      if (ipdOut) ipdOut.textContent = tuneIpd ? "on" : "off";
      var t = trackerApi();
      if (t && typeof t.setTuning === "function") t.setTuning({ ipdNormalize: tuneIpd });
      saveTuning();
    });

    if (resetBtn) resetBtn.addEventListener("click", function () {
      tuneEdited = true;
      tuneIpd = true;
      Object.keys(TUNE_DEFAULTS).forEach(function (k) { tuneValues[k] = TUNE_DEFAULTS[k]; });
      syncControls();
      pushTuning();
      try { window.localStorage.removeItem(TUNE_KEY); } catch (e) { /* storage unavailable */ }
    });

    var statusTimer = 0;
    function setStatus(text, clearAfter) {
      if (!statusEl) return;
      if (statusTimer) { clearTimeout(statusTimer); statusTimer = 0; }
      statusEl.textContent = text;
      if (clearAfter) statusTimer = setTimeout(function () { statusEl.textContent = ""; statusTimer = 0; }, clearAfter);
    }
    function buildPayload() {
      var t = trackerApi();
      var tt = t && typeof t.getTuning === "function" ? t.getTuning() : { xyGain: TUNE_DEFAULTS.xyGain, zGain: TUNE_DEFAULTS.zGain, headTurnBlend: TUNE_DEFAULTS.headTurnBlend };
      var st = getStageTuning();
      var calibSnap = t && typeof t.getCalibration === "function" ? t.getCalibration() : { ready: false, mx0: null, my0: null, iod0: null, yaw0: null, pitch0: null, video: null };
      var w = window.innerWidth, h = window.innerHeight;
      return {
        tuning: { xyGain: tt.xyGain, zGain: tt.zGain, headTurnBlend: tt.headTurnBlend, maxRange: st.maxRange, smoothMs: st.smoothMs, ez0: st.ez0, ipdNormalize: typeof tt.ipdNormalize === "boolean" ? tt.ipdNormalize : tuneIpd },
        calib: calibSnap,
        viewport: { w: w, h: h, dpr: window.devicePixelRatio || 1, orientation: h >= w ? "portrait" : "landscape" }
      };
    }
    function showFallback() {
      if (textEl) {
        textEl.hidden = false;
        if (showBtn) showBtn.setAttribute("aria-expanded", "true");
        try { textEl.focus(); textEl.select(); textEl.setSelectionRange(0, 99999); } catch (e) { /* ignore */ }
      }
      setStatus("Copy failed \u2014 select and copy the text below.", 0);
    }
    if (copyBtn) copyBtn.addEventListener("click", function () {
      var text = JSON.stringify(buildPayload(), null, 2);
      if (textEl) textEl.value = text;
      var clip = navigator.clipboard;
      if (clip && typeof clip.writeText === "function") {
        var pr;
        try { pr = clip.writeText(text); } catch (e) { pr = null; }
        if (pr && typeof pr.then === "function") {
          pr.then(function () { setStatus("Copied!", 2000); }, function () { showFallback(); });
        } else {
          showFallback();
        }
      } else {
        showFallback();
      }
    });
    if (showBtn && textEl) showBtn.addEventListener("click", function () {
      var show = textEl.hidden;
      if (show) textEl.value = JSON.stringify(buildPayload(), null, 2);
      textEl.hidden = !show;
      showBtn.setAttribute("aria-expanded", show ? "true" : "false");
    });

    var hadStored = loadStoredTuning();
    syncControls();
    var ipdTries = 0;
    (function pushIpdDefault() {
      var t = trackerApi();
      if (t && typeof t.setTuning === "function") { t.setTuning({ ipdNormalize: tuneIpd }); return; }
      if (++ipdTries < 150) setTimeout(pushIpdDefault, 20);
    })();
    if (hadStored) {
      pushTuning();
      /* eye-tracker.js is a separate module and may initialise after this script
         (its tuning starts at defaults), so re-apply until its hook exists. */
      var tries = 0;
      (function pushWhenTrackerReady() {
        if (trackerApi()) { if (!tuneEdited) pushTuning(); return; }
        if (++tries < 100) setTimeout(pushWhenTrackerReady, 20);
      })();
    }
    setOpen(false);
  }


  /* ---------- Hide HUD / Controls pill ---------- */
  var setHudHidden = function () {};

  function initHudVisibility() {
    var hud = document.getElementById("demo-hud");
    var hideBtn = document.querySelector("[data-hud-hide]");
    var showBtn = document.querySelector("[data-hud-show]");
    if (!hud || !hideBtn || !showBtn) return;
    var tunePanel = document.getElementById("demo-tune-panel");
    var tuneToggle = document.querySelector("[data-tune-toggle]");

    function setHudVisible(visible) {
      hud.hidden = !visible;
      showBtn.hidden = visible;
      hideBtn.setAttribute("aria-expanded", visible ? "true" : "false");
      showBtn.setAttribute("aria-expanded", visible ? "true" : "false");
    }

    hideBtn.addEventListener("click", function () {
      if (tunePanel && !tunePanel.hidden) {
        tunePanel.hidden = true; /* close drawer without moving focus to Tune */
        if (tuneToggle) tuneToggle.setAttribute("aria-expanded", "false");
      }
      setHudVisible(false);
      showBtn.focus();
    });

    showBtn.addEventListener("click", function () {
      setHudVisible(true);
      hideBtn.focus();
    });

    setHudHidden = function (hidden) {
      if (hidden && tunePanel && !tunePanel.hidden) {
        tunePanel.hidden = true;
        if (tuneToggle) tuneToggle.setAttribute("aria-expanded", "false");
      }
      setHudVisible(!hidden);
    };

    setHudVisible(true); /* always visible on load; never persisted */
  }

  /* ---------- Fullscreen toggle ---------- */
  function initFullscreen() {
    var btn = document.querySelector("[data-fullscreen-toggle]");
    if (!btn) return;
    var fsRoot = document.documentElement;
    var fsSupported = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled) && !!(fsRoot.requestFullscreen || fsRoot.webkitRequestFullscreen);
    var active = false;
    var native = false;

    function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement || null; }

    function syncButton() {
      btn.textContent = active ? "Exit Fullscreen" : "Fullscreen";
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    }

    function apply(on) {
      active = on;
      fsRoot.classList.toggle("demo-fullscreen", on);
      syncButton();
      setHudHidden(on);
      requestAnimationFrame(function () { resize(); });
    }

    function enterFallback() {
      native = false;
      apply(true);
    }

    function enter() {
      if (!fsSupported) { enterFallback(); return; }
      var req = fsRoot.requestFullscreen || fsRoot.webkitRequestFullscreen;
      try {
        var ret = req.call(fsRoot);
        if (ret && typeof ret.then === "function") {
          ret.then(function () {
            native = !!fsElement();
            if (!active) apply(true);
          }, function () { enterFallback(); });
        } else {
          native = true;
          if (!active) apply(true);
        }
      } catch (e) {
        enterFallback();
      }
    }

    function exit() {
      if (native && fsElement()) {
        var ex = document.exitFullscreen || document.webkitExitFullscreen;
        try {
          var ret = ex ? ex.call(document) : null;
          if (ret && typeof ret.catch === "function") ret.catch(function () { native = false; apply(false); });
        } catch (e) {
          native = false;
          apply(false);
        }
        return; /* fullscreenchange finishes the exit */
      }
      native = false;
      apply(false);
    }

    function onFsChange() {
      if (fsElement()) {
        native = true;
        if (!active) apply(true);
        else requestAnimationFrame(function () { resize(); });
      } else if (native || active) {
        native = false;
        if (active) apply(false);
        else resize();
      } else {
        resize();
      }
    }

    btn.addEventListener("click", function () { if (active) exit(); else enter(); });
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && active && !native) exit();
    });
    syncButton();
  }

  function init() {
    var s = size();
    halfW = s.w / s.h;
    root.classList.toggle("demo-static", !motionAllowed());
    updateInputLabel();
    updateReadout(true);
    initTuningPanel();
    initSceneToggle();
    initHudVisibility();
    initFullscreen();
    startWebGL();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
