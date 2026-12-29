# TZP.ca Inc. — Design

This document describes the design of the TZP.ca Inc. site as implemented. Part A covers the **Architectural Stage** redesign (Batch 1); Part A2 covers Batch 2 (WebGL chamber, off-axis frustum, opt-in local eye tracking). Part B keeps the previous landing-page and blog specification for reference; where the two differ, Part A wins.

## Decision log

| Date | Decision |
| --- | --- |
| 2026-12-24 | Landing page and blog structure: curated projects with live GitHub refresh, empty blog, light theme. |
| 2026-12-27 | Rebranded the Chinese lessons project card to **Chinese Practice Lessons**; the repository name stays only as the lookup key and link target. |
| 2026-12-27 | Architectural Stage redesign, Batch 1 (`feat/architectural-stage-v1`): dark stage, aperture chrome, four-plane Z-depth stack, Exhibit Bay with the hosted agent workflow schematic, dark blog. CSS 3D only; no Three.js, camera or CDN. The `Parallax · Eye-Track` pill is rendered inert (`aria-disabled="true"`) until Batch 2. |
| 2026-12-27 | Architectural Stage redesign, Batch 2 (`feat/off-axis-eye-tracking`): Three.js 0.170.0 recessed WebGL chamber behind the DOM, true off-axis asymmetric frustum driven by a smoothed viewer eye, desktop mouse parallax, and opt-in local MediaPipe 1.5.0 eye/head tracking that is lazy-loaded only after `Enable Local Eye Tracking`. Camera frames stay in the browser; tracks are released on hidden tab, 60 s idle, Flat 2D, reduced motion or stop. No gyroscope input. Overview focal card given more bottom clearance at 1280×800. |
| 2026-12-27 | PR #4 (`feat/mobile-eye-tracking-and-demo`): fixed mobile eye tracking, which turned the camera on but showed no motion because eye positions were reset on viewports ≤ 900px, mobile CSS had no eye-driven layer shifts, and the mobile chamber was sized to the full stacked page. Eye mode now animates on mobile, the chamber is pinned to the viewport, cards become translucent with layered shifts while tracking, and a mobile status chip shows live coordinates. Hardened the iOS video element and tracker diagnostics. Added the `demo.html` 3D Off-Axis Demo with mouse, touch-drag and opt-in local camera input, linked from the header and the Eye-Track panel. |
| 2026-12-27 | PR #5 (`perf/eye-tracking-and-demo-tuning`): JS-only tuning. Demo chamber walls anchored to the screen window (`W = halfW`, `H = halfH`) with depth targets fitted to narrow canvases; Z response compressed (`Z_GAIN 0.35`, `ez` clamp `[2.4, 3.6]`); tracker EMA removed so only the render-loop smoothing remains (`τ = 60 ms`); eye X/Y gain 4.4 with portrait horizontal travel scaled by `HALF_H`, clamps `±0.95·max(halfW, 1)` / `±0.90`; MediaPipe FaceDetector (BlazeFace short-range) replaces FaceLandmarker; mobile pixel ratio capped at 1.25; unchanged CSS variables and readouts are not rewritten. No HTML or CSS changes. |
| 2026-12-27 | PR #6 (`feat/demo-3d-foreground-shapes`): JS-only. Replaced the flat foreground circles in `demo.html` with lit, faceted 3D solids (amber cube and cyan icosahedron at z = −1.6, indigo octahedron at z = +0.20) and upgraded the mid-chamber wireframe cube and octahedron to lit solids. Each solid is a flat-shaded `MeshStandardMaterial` mesh with an edge overlay; added ambient, key, rim and accent lights. Foreground positions keep rotated solids inside `0.85 · halfW`. No HTML or CSS changes. |
| 2026-12-27 | PR #7 (`feat/demo-tuning-panel`): collapsible **Tuning** panel on `demo.html` with six live sliders (`xyGain`, `zGain`, `headTurnBlend`, `maxRange`, `smoothMs`, `ez0`), `localStorage` persistence (`tzp-demo-tuning-v1`), **Reset Defaults** and **Copy Settings** JSON with a textarea fallback. Adds `window.TZPEyeTracker` and `TZPStage.setTuning/getTuning`. Optional BlazeFace yaw/pitch head-turn blend, off by default. Main-site files unchanged; tracker and stage defaults reproduce PR #6. |

---

# Part A — Architectural Stage (Batch 1)

## A.1 Goals

- A precision dark "architectural observatory" stage: matte slate surfaces, hairline perspective guides, calm lighting, one accent (`#818cf8`).
- Four content planes arranged by depth (Z = 0.00 to Z = -3.00); the active plane sits flush at Z = 0.00 with 0° skew for crisp reading.
- An Exhibit Bay on the right hosting the multi-agent build workflow schematic, ready for future live status monitoring.
- Fully usable on mobile, with Flat 2D, with reduced motion, and with JavaScript disabled.
- Batch 2 will add a WebGL chamber, off-axis parallax and opt-in local eye tracking on top; nothing in Batch 1 depends on it.

## A.2 Files

| Path | Purpose |
| --- | --- |
| `index.html` | Aperture stage: header, four planes, Z ruler, bottom Z-depth rail, Exhibit Bay, footer. Curated cards are static HTML in both `#projects-grid` and `#projects-directory`. |
| `blog.html` | Dark stage chrome with the same header and footer; one focal plane holding the blog list or article. |
| `assets/styles.css` | Dark tokens and all stage, stacked, blog and exhibit styles. |
| `assets/site.js` | Shared helpers (`window.TZP`) plus the shared Flat 2D preference. |
| `assets/projects.js` | Builds one merged project list and renders it into the Overview (`#projects-grid`, curated entries only) and the Projects Directory (`#projects-directory`, all merged repos); live GitHub sync; HSK display guard; Build Log preview. |
| `assets/blog.js` | Blog filters, list and article view (unchanged behaviour). |
| `assets/depth-stack.js` | ES module. Plane state, navigation inputs, URL hash sync, layout mode (`stage` / `stacked`). |
| `assets/exhibit-bay.js` | ES module. Loads `data/agent-workflow-v2.json`, renders the schematic in three micro-depth layers, focus/close, `window.TZPExhibit` status API. |
| `assets/tzp-brand-mark.svg` | Brand mark, used as header logo and favicon. |
| `assets/agent-build-workflow-v2.svg` | Static schematic shown when JavaScript is off or the JSON fails to load. Contains no scripts, external references or agent ids. |
| `data/agent-workflow-v2.json` | Workflow graph (10 nodes, 24 edges; 3-row × 5-column layout with a shared `cloud` node for Fresh Cloud Coding Agents per PR, launched by the stateless `@Code` and `@Test` dispatchers) with every node's `details` object removed, because `details` held internal agent ids. |
| `data/projects.json`, `data/posts.json` | Unchanged from `main`. |

Classic scripts load with `defer`; the two new files are ES modules, which run after them, so `window.TZP` is available.

## A.3 Visual system

- Tokens are the dark palette from the visual direction: `--tzp-void #070a12`, `--tzp-canvas #0b0f19`, surfaces `#141926`→`#101521` (Z 0), `#0f1420` (Z -1), `#0c111c` (Z -2), `#090d16` (Z -3), hairlines `#232c40` / `#1f2738`, ink `#f1f5f9` / `#cbd5e1` / `#7c8aa5`, accent `#818cf8`. The old light variable names (`--bg`, `--surface`, `--text`, …) are kept as aliases.
- `--tzp-ink-dim #4b5770` is used only for decorative ruler ticks; readable labels use `--tzp-ink-muted` or lighter.
- Fonts: `"Geist", "Inter", -apple-system, …` and `"Geist Mono", "JetBrains Mono", ui-monospace, …`. No web fonts are downloaded.
- Aperture: 1px `#232c40` bezel, 14px radius, inset 20px on desktop (10px ≤ 900px, 6px ≤ 360px), four corner registration brackets (inline SVG, decorative), overhead wash, vignette, four nested chamber ribs, corner convergence lines and a 24px dot backplane.
- Focal plane: gradient fill, 1px `#384563` border, top specular line, 2px accent bar at the left, deep shadow. Receding planes step down in fill, opacity (0.84 / 0.60 / 0.36) and radius (13 / 12 / 11px). No blur filters.
- `<meta name="color-scheme" content="dark">` and `<meta name="theme-color" content="#0b0f19">`.

## A.4 Header and footer

- Left: brand mark + `TZP.ca` + `INC.`, linking to `index.html`, accessible name `TZP.ca Inc.`.
- Centre nav: `Overview` (`index.html#overview`), `Projects` (`index.html#projects`), `Build Log` (`index.html#build-log`), `Architecture` (`index.html#exhibit`, focuses the Exhibit Bay), `GitHub ↗` (`https://github.com/tzpca`). The active plane link gets `aria-current="location"`; on `blog.html`, `Build Log` gets `aria-current="page"`.
- Right: `Parallax · Eye-Track` pill with `OPT-IN` badge, `aria-disabled="true"`, title "Local eye tracking arrives in the next update"; it does nothing and never requests camera access. `Flat 2D` toggle with `aria-pressed`.
- Footer: `GitHub` link and the `#sync-status` timestamp only. No LinkedIn, Credly or email.

## A.5 Planes

| Index | Resting Z | Plane | Content |
| --- | --- | --- | --- |
| 0 | 0.00 | Overview | `TZP.ca Inc.`, curated subtitle and intro, `01 / ACTIVE PUBLIC REPOSITORIES (TZPCA)` with sync label, the two curated cards, `Step into Build Log Stack ↓`, `View All Projects →`, `FLUSH READING PLANE · 0° SKEW`. |
| 1 | -1.00 | Build Log | `Blog`, blog intro, latest 3 posts or the exact empty state, `Open Full Blog →`. |
| 2 | -2.00 | Projects Directory | `Projects`, projects intro, all merged public repositories. |
| 3 | -3.00 | Architecture | `Architecture`, short factual description of how the site is built, feature list, `Focus Exhibit Bay ↗`, `GitHub ↗`. |

Sync label: `SYNCED WITH GITHUB` after a successful live sync (network or fresh cache), otherwise `SAVED PROJECT DATA`.

Project cards: status dot + `Active`/`Quiet` (shown uppercase with CSS), language chip, title, full description, `Updated <date>` (UTC), `Live Site ↗` and `GitHub Repo ↗` (arrows `aria-hidden`; accessible names `Live Site: <title>` / `GitHub Repo: <title>`).

Each plane header row is a `<button class="plane-handle">` with a name such as `Bring Build Log to the front`; it is disabled and hidden from assistive tech when the plane is active or slid away.

## A.6 Stage geometry and layout modes

- `<html>` gets `stage-ready` and `data-layout="stage|stacked"` from `depth-stack.js`. Without JavaScript the default is the stacked document flow.
- **Stage** (viewport wider than 900px, not flat): `.stage` has `perspective: 1400px`. Stack on the left (~55%), Exhibit Bay on the right at `translateZ(-145px)` (the Z = -1.20 look). Non-looping model: relative depth `d = index - active`; planes before the active one slide up and fade (`data-depth="past"`, hidden, `inert`); planes after it recede up and to the left so their header rows peek out above the focal plane. Offsets: d1 `translate3d(-20px, -64px, -120px)`, d2 `(-38px, -132px, -265px)`, d3 `(-54px, -204px, -440px)`. Transition 520ms `cubic-bezier(.22, 1, .36, 1)`. The active plane has no transform.
- Non-active plane bodies are `inert` (fallback: `aria-hidden` + `tabindex="-1"`), so their links cannot be reached by Tab or pointer; only the header handle is interactive.
- On short desktop viewports (height ≤ 900px) the Overview spacing is tightened so its call-to-action row fits; if a plane's content still overflows it scrolls inside the plane.
- **Stacked** (≤ 900px, Flat 2D, `prefers-reduced-motion: reduce` before a manual choice, no JS): no transforms; sections in reading order — Overview, Exhibit Bay, Build Log, Projects Directory, Architecture. The Z-depth rail moves to the top as a sticky pill switcher (`0.0 Overview`, `-1.0 Build Log`, `-2.0 Projects`, `-3.0 Architecture`) that scrolls to the section (instant with reduced motion) and highlights the section in view via `IntersectionObserver`. Wheel/touch/keyboard plane stepping is off.

## A.7 Navigation inputs (stage layout)

- Bottom rail `Z-DEPTH NAV` buttons `0.0`, `-1.0`, `-2.0`, `-3.0` (`aria-label` Overview / Build Log / Projects Directory / Architecture, `aria-current="true"` on the active one) and the left ruler ticks `0`, `-1`, `-2`, `-3`.
- Click a receding plane header; header nav links; Overview CTAs.
- Wheel over the stack: one plane per gesture (threshold 40, 600ms lock). If the active plane's content can still scroll in that direction it scrolls first. At the first/last plane the wheel is not captured.
- Vertical touch swipe ≥ 48px.
- Keyboard: `↑`/`↓`, `PageUp`/`PageDown`, `1`–`4`, `Home`, `Escape` (closes a focused Exhibit Bay first, otherwise returns to plane 0). Ignored in inputs or with Ctrl/Meta/Alt.
- URL hash via `history.replaceState`: `#overview`, `#build-log`, `#projects`, `#architecture`; `#blog` is an alias of `#build-log`; `#exhibit` opens with the Exhibit Bay focused. The hash is honoured on load.
- Plane changes are announced in a visually hidden polite live region (`Build Log, plane 2 of 4`); keyboard and rail changes move focus to the active plane heading.

## A.8 Flat 2D

`tzp.flat2d` in `localStorage` (`"1"`/`"0"`). With no stored choice, `prefers-reduced-motion: reduce` starts flat. A manual choice always wins and is remembered. The preference is shared by `index.html` and `blog.html`. In flat mode the chamber ribs are faint and trace animations stop.

## A.9 Exhibit Bay

- Frame labels: `EXHIBIT 04 · AGENT WORKFLOW v2`, `Z = -1.20 · FOCUS ↗` (becomes `Z = 0.00 · FOCUSED` with a `Close` button), `HOSTED SCHEMATIC · MULTI-AGENT BUILD PIPELINE`, `DEPTH LAYERS: NODES Z 0.0 · TRACES Z -0.15 · DOT GRID Z -0.35`, footer note and `LIVE MONITOR READY` with a 6px pip.
- Inline SVG (`viewBox="0 0 800 600"`, `role="group"`, `aria-label="Multi-agent build pipeline schematic"`) built with `createElementNS`, inside a `preserve-3d` wrapper with `perspective: 900px`: dot grid at `translateZ(-35px)`, traces at `-15px`, nodes at `0`.
- All 10 nodes from the JSON are rendered on the 3-row × 5-column grid. Display labels: `gd` Design / SVG / Visuals, `curator` Curator / Digest, `human` Human / Owner, `pm` Project TZP / Orchestrator, `planner` Planner / Spec & Tasks, `code` Code / Dispatcher, `procurement` Procurement / Sources · Docs, `test` Test / QA / Dispatcher, `ci` CI / CD / Deploy, `cloud` Cloud Agents / Code · Unit · E2E. No personal name is shown.
- 24 edges: orthogonal elbow connectors from side midpoints, routed through the gaps when a direct elbow would cross a node, edge colour, dashed when `dashed`; solid edges get a slow flow animation (off in flat/reduced motion). Edge labels appear when focused. Pairs of edges between the same two nodes are offset so both are visible.
- Each node has an HTML `<button>` overlay with visually hidden text (label, subtitle, category, status). Hover or focus shows a small detail card. On touch layouts the buttons' hit area is extended vertically into the row gaps.
- Focus: `FOCUS ↗`, a click on the bay frame (not on a node), the `Architecture` nav item, the `Focus Exhibit Bay ↗` button, or `#exhibit` on load. In stage layout the bay moves to the centre at Z 0 and the stack dims and becomes `inert`. `Close` or `Escape` returns it to rest and restores focus to the opener. In stacked layout it expands in place.
- If the JSON fails, the static SVG fallback image stays; otherwise `Schematic unavailable.`.

### Live-monitor-ready API

```js
window.TZPExhibit = {
  ready,                        // Promise, resolves when rendered
  updateNodeStatus(nodeId, state), // "idle" | "active" | "waiting" | "done"; false for unknown id/state
  getNodeStatus(nodeId),
  resetStatuses(),
  setMonitorState(state),       // "ready" | "live" | "offline"
  focus(), close(), isFocused()
};
```

State is stored as `data-state` on the node group: idle/done green pip, active blue pip with soft pulse, waiting amber pip. Changes dispatch `CustomEvent("tzp:exhibit-status", { detail: { nodeId, state } })`. All nodes start `idle`; there is no network feed in this batch.

## A.10 HSK display guard

Zero visible or accessible `HSK` / `汉语水平考试` (case-insensitive) in rendered text, `aria-label`, `title`, `alt` or `document.title`. The repository slug appears only inside `href` values. Curated entries always show their curated title and description. For discovered repositories, a description matching `/hsk|汉语水平考试/i` is omitted, and a matching derived title has the token removed with separators collapsed (or becomes `Chinese Practice Lessons` if it is the curated lessons repository). The static HTML uses the curated text.

## A.11 Blog

Same dark header and footer, content on one focal plane. `<h1>Blog</h1>`, intro, `All` / `Build Log` / `Research` filters (`aria-pressed`, `?category=`), empty states, `?post=<slug>` article view with `← Back to blog`, body blocks, `Sources & Attributions`, `Post not found.`, document titles. `data/posts.json` stays `{ "schemaVersion": 1, "posts": [] }`.

## A.12 Invariants

Vanilla HTML/CSS/JS; DOM APIs only (`textContent`, `createElement`, `createElementNS`; CSS custom properties via `style.setProperty`); no inline styles, scripts or handlers; relative paths for `/tzp.ca/`; `.nojekyll`; no `CNAME`; no `.github/`; the only third-party request is the public GitHub API call on `index.html`.

### Implementation notes

- Branch name `feat/architectural-stage-v1` (the spec suggested `feat/architectural-stage`).
- The receding-plane offsets are larger than the spec's starting values so each receding header row is visible above the next; the depth (z) values are unchanged, so the 0.92 / 0.84 / 0.76 scale steps are kept.
- At 1280×800 the Overview call-to-action row sits at the bottom edge of the focal plane; at taller viewports it has room below.

---

# Part A2 — WebGL chamber, off-axis frustum and local eye tracking (Batch 2)

## A2.1 WebGL chamber

- `assets/stage-webgl.js` (loaded as a module after `depth-stack.js` and `exhibit-bay.js`) owns the eye state and extends `window.TZPStage` with `setEye(ex, ey, ez, source)`, `getEye()`, `setMode(mode)`, `getMode()` and `onChange(fn)` without replacing the Batch 1 methods.
- Three.js `0.170.0` is imported dynamically from the pinned jsDelivr ESM URL `https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js`, only after a WebGL check on `<canvas id="stage-gl">`. It is not loaded when Flat 2D is on, under `prefers-reduced-motion: reduce`, or when `navigator.connection.saveData` is true.
- Scene: background `0x0b0f19`, `FogExp2(0x070a12, 0.085)`, ambient `0x94a3b8` and an overhead key light; hairline rib loops at z = −1…−5, four corner convergence lines, a backplane dot matrix at z = −5, a soft indigo additive glow and a faint focal rim. Renderer: antialias, low-power, pixel ratio `min(devicePixelRatio, 2)` (mobile capped at 1.25 since PR #5).
- Fallback: import failure, missing WebGL or `webglcontextlost` removes the canvas, restores the CSS chamber and sets the status to `CSS DEPTH STAGE`, logging at most `console.debug`. `html[data-webgl="on"]` hides the CSS ribs while the WebGL chamber is shown.
- Rendering is on demand: frames run only while the eye is easing or the stage is resized, and stop when settled, when the document is hidden, or in Flat 2D. Stacked layouts render once from the neutral eye.

## A2.2 Off-axis asymmetric frustum

```js
left   = near * (-halfW - ex) / ez;
right  = near * ( halfW - ex) / ez;
top    = near * ( halfH - ey) / ez;
bottom = near * (-halfH - ey) / ez;
camera.projectionMatrix.makePerspective(left, right, top, bottom, near, far, camera.coordinateSystem);
camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
camera.position.set(ex, ey, ez);
camera.quaternion.identity(); // never rotate the camera
```

Neutral eye `(0, 0, 3.0)`; `halfH = 1`, `halfW = aspect`; `near = 0.1`, `far = 50`. Clamps: `ez ∈ [1.6, 5.0]`, `ex ∈ ±0.6·halfW`, `ey ∈ ±0.6·halfH` (superseded by PR #5: `ez ∈ [2.4, 3.6]`, `ex ∈ ±0.95·max(halfW, 1)`, `ey ∈ ±0.90`). At the neutral eye the projection is symmetric; an offset eye makes `elements[8]` / `elements[9]` non-zero.

DOM sync: `--eye-x = clamp(ex / halfW, -1, 1)`, `--eye-y = clamp(-ey / halfH, -1, 1)`, `--eye-z = ez / 3`. Stage `perspective-origin: calc(50% - var(--eye-x) * 6%) calc(50% - var(--eye-y) * 6%)`. Receding planes use the individual `translate` property with `--depth-shift` 6px, 12px and 18px for depths 1, 2 and 3; the Exhibit Bay at rest uses 6px. The active Z = 0 plane and a focused Exhibit Bay get no shift.

## A2.3 Input modes

| Mode | Eye source | Status |
| --- | --- | --- |
| `scroll` (default, camera off) | neutral + mouse parallax on fine pointers (`nx·0.18·halfW`, `−ny·0.18·halfH`) | `OFF-AXIS FRUSTUM READY · 60 FPS` or `CSS DEPTH STAGE` |
| `eye` | local MediaPipe eye/head estimate | `EYE TRACKING · LOCAL`, `EYE TRACKING · FACE LOST` |
| `flat` | none | `FLAT 2D` |

No gyroscope or device-orientation input is used anywhere.

## A2.4 Opt-in local eye tracking and privacy

- The `Parallax · Eye-Track` pill is enabled and controls `#eye-popover` (`role="dialog"`, `aria-expanded`, `aria-controls`). The panel states: “Camera video stays 100% local in your browser — nothing is recorded, stored, or sent to any server.” and notes that the model is downloaded once from a public CDN while frames are processed on the device only. Status values: `Off`, `Loading model…`, `Tracking (Local)`, `Paused`, `Camera unavailable`. The pill badge reads `ON` while tracking and `PAUSED` while paused.
- MediaPipe `@mediapipe/tasks-vision@1.5.0` (`vision_bundle.mjs`, its `wasm` directory) and `face_landmarker.task` (since PR #5: `blaze_face_short_range.tflite`) are fetched only after `Enable Local Eye Tracking`. GPU delegate first, CPU fallback. Camera: 320×240 ideal, `facingMode: "user"`, no audio, attached to a detached muted `playsinline` video.
- Landmarks → eye: iris centres 468/473 (fallback: eye-corner midpoints), mirrored `sx = 1 − mx`, exponential smoothing `α ≈ 0.25` (removed in PR #5), calibration after 15 stable frames (`sx0`, `my0`, `iod0`), `ez = 3.0 · iod0 / iodN`, gain 1.6. Face lost for more than 400 ms returns to neutral.
- Guardrails: tracks are stopped on `visibilitychange` to hidden (then `Paused` + `Resume`), after 60 s without interaction or face, on Flat 2D, on reduced motion, on `Stop Camera` and on `pagehide`. Nothing is written to storage. Failures show one of: “Camera access was not granted. The stage keeps using scroll and pointer parallax.”, “Eye tracking isn't available on this device or browser. The stage keeps using scroll and pointer parallax.”, “Eye tracking couldn't load. The stage keeps using scroll and pointer parallax.”

## A2.5 Batch 2 notes

- The privacy panel is built with DOM APIs by `assets/eye-tracker.js` rather than static markup; behaviour and accessibility match the specification.
- At 1280×800 the Overview action row and its note now share one line, ending about 18px above the focal card's bottom edge.
- Browsers themselves log blocked network requests (for example a blocked CDN) as console errors; page code does not.

---

# Part A3 — Mobile eye-tracking fix and 3D Off-Axis Demo (PR #4)

## A3.1 Mobile eye tracking

- `motionAllowed()` in `assets/stage-webgl.js`: false in Flat 2D or reduced motion; true while `mode === "eye"` (desktop and mobile); otherwise true only above 900px, so the default camera-off mobile view stays static.
- Stacked layouts: the WebGL canvas is moved to `<body>` as `.stage-gl.stage-gl-fixed` (`position: fixed; inset: 0; 100dvh`), sized to the viewport, with `halfW = viewport width / viewport height`. The aperture background becomes transparent while WebGL is on so the chamber is visible. Desktop keeps the stage-sized canvas.
- Mobile eye gain 1.35 on `source === "eye"` in stacked layouts, before the usual clamps.
- CSS while `html[data-eye="on"]` at ≤ 900px: translucent planes, Exhibit Bay and blog plane; `translate` shifts of 10px (planes, blog plane), 6px (project cards) and 4 / 9 / 14px (Exhibit Bay dots / traces / nodes); CSS chamber shifts −12px when WebGL is off. Disabled in Flat 2D and reduced motion.
- Mobile status chip `[data-eye-chip]`, fixed bottom-left, visible while loading, tracking or paused; opens the Eye-Track panel.

## A3.2 Tracker hardening

- Video element attached to `<body>` as `.eye-video` (2 × 2px, opacity 0.01, fixed, no pointer events), with `playsinline`, `webkit-playsinline`, `muted`, `autoplay`; removed on release.
- Readiness requires `readyState >= 2` and non-zero video dimensions; 8 s timeout → `VideoStalledError`. Inference skips frames whose `currentTime` has not advanced; timestamps are strictly increasing.
- Runtime GPU → CPU fallback after 3 consecutive `detectForVideo` errors; CPU failure stops with `Tracker error: …`.
- Specific load errors for the tracking library, the WebAssembly engine and the face model.
- Status labels and live `(x, y, z)` readout as listed in the README; diagnostics line `Frames analysed: N · Faces: M`.
- Demo support: when there is no `.pill-eye` but a `[data-eye-hud]` exists, the tracker binds to the HUD controls. `window.TZPEye` exposes `start()`, `stop()`, `recenter()`, `subscribe(fn)`, `getVideo()` and `getStats()`.

## A3.3 3D Off-Axis Demo

- Files: `demo.html`, `assets/demo-stage.js`, `assets/demo.css`; reuses `site.js` (Flat 2D) and `eye-tracker.js`.
- Scene: background `0x0b0f19`, `FogExp2(0x070a12, 0.06)`, glass outline at z = 0, wall ribs every 0.5 z with converging longitudinal lines, back wall grid and rings at z = −6, cube at −4.5, octahedron at −3.0, target rings at −1.8, near ring at +0.25. Pixel ratio capped at 2 (mobile 1.25 since PR #5). Slow idle rotation of floating shapes only when motion is allowed and input has been idle for 2.5 s.
- Input: mouse position maps to `ex ∈ ±0.5·halfW`, `ey ∈ ±0.5`; touch drag maps the drag offset and eases back on release; camera tracking uses the shared tracker. No gyroscope.
- `demo-stage.js` provides the `window.TZPStage` eye API (`setEye`, `getEye`, `setMode`, `getMode`, `getDebug`) for the tracker.

---

# Part A4 — Eye-tracking tuning (PR #5)

JS-only; HTML and CSS are unchanged from PR #4.

- **Tracker (`assets/eye-tracker.js`):** `FaceDetector` (`minDetectionConfidence 0.5`, `minSuppressionThreshold 0.3`, `runningMode: "VIDEO"`), model `blaze_face_short_range.tflite`. Keypoints `[0]` and `[1]` are the eyes; detections without two finite eye keypoints are ignored; with several faces the largest inter-eye distance wins. No per-detection smoothing. `XY_GAIN = 4.4`, `xSpan = max(halfW, 1)`, `Z_GAIN = 0.35`.
- **Clamps (site and demo):** `ex ∈ ±0.95·max(halfW, 1)`, `ey ∈ ±0.90`, `ez ∈ [2.4, 3.6]`. Mobile eye gain 1.35 kept.
- **Smoothing:** `TAU = 0.060` s in `stage-webgl.js` and `demo-stage.js`.
- **Demo geometry:** `W = halfW`, `H = halfH`; `fit = min(1, halfW / 0.95)` scales target sizes and x/y positions.
- **Performance:** pixel ratio cap 1.25 on mobile, 2 on desktop, re-applied on resize; dirty-checked `--eye-x/y/z` writes and demo readout text.

---

# Part B — Previous landing page and blog specification (reference)

# Design specification: TZP.ca Inc. landing page and blog

Target repository: `tzpca/tzp.ca` (default branch `main`)
Live URL: https://tzpca.github.io/tzp.ca/
Audience: @Code (implementation), then review.
Status: design only. Nothing in this document has been committed to the repository.

@Code must copy this design into the repository as `DESIGN.md` and summarise it in `README.md` (see section 12), so the repository documents its own design.

---

## 1. Current state (inspected read-only on Dec 27, 2026, UTC+8)

### `tzpca/tzp.ca`

| Item | Value |
| --- | --- |
| Visibility | Public |
| Description | Website source for TZP.ca Inc. (tzp.ca) |
| Default branch | `main` (the only branch) |
| Commits | One: `38a0fc1`, "Initial placeholder page for GitHub Pages testing", 2026-12-19 13:59 UTC+8 |
| Pull requests | None |
| Files | Only `index.html` (649 bytes). No `README.md`, no `CNAME`, no `.nojekyll`, no `data/`, no `assets/`, no `.github/` |
| GitHub Pages | Enabled, status `built`, legacy build from `main` / (root), HTTPS enforced, `cname: null`, published at https://tzpca.github.io/tzp.ca/ |

Current `index.html` is a placeholder: `<h1>TZP.ca Inc.</h1>`, the line "IT Infrastructure, Cloud & Operations Consulting — Oakville, Ontario, Canada." and "Website coming soon.", with inline CSS. The live page serves exactly this file.

Custom domain: the repository has **no `CNAME` file** and Pages has **no custom domain** configured. The domain `tzp.ca` currently resolves to an Amazon S3 bucket (HTTP returns the plain text "tzp.ca wwwroot"; HTTPS fails the TLS handshake), so it is **not** served by GitHub Pages today. Do not add a `CNAME` file and do not change DNS or Pages settings. Because the site is served from the project path `/tzp.ca/`, **every internal link and asset path must be relative** (`blog.html`, `assets/styles.css`, `data/projects.json`), never root-absolute (`/blog.html`).

### Public repositories under `tzpca`

`GET https://api.github.com/users/tzpca/repos?type=public` returns exactly three repositories:

| Repo | Description (GitHub) | pushed_at (UTC) | Language | has_pages | homepage | archived | fork |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `hsk4-chinese-lessons` | Mandarin Chinese HSK Level 4 practice lessons | 2026-12-24T16:21:41Z | JavaScript | true | null | false | false |
| `oakville-ravine-listings` | Oakville-area ravine & creek detached home listings tracker | 2026-12-21T01:41:08Z | HTML | true | null | false | false |
| `tzp.ca` | Website source for TZP.ca Inc. (tzp.ca) | 2026-12-19T05:59:59Z | HTML | true | null | false | false |

So there are **no other public project repositories** beyond the two curated ones. `tzp.ca` is the site itself and is always excluded from the Projects grid.

Pages for the two projects: https://tzpca.github.io/hsk4-chinese-lessons/ and https://tzpca.github.io/oakville-ravine-listings/ (both `built`, no custom domain).

The account also owns one **private** repository. It is not returned by the public endpoint and must never appear on the site. The client only ever calls the public, unauthenticated endpoint, so private repositories cannot leak.

Note: the GitHub descriptions differ from the curator-approved card descriptions. The curated descriptions in `data/projects.json` always win (section 6.4).

---

## 2. Goals and constraints

- Clean, fast, responsive static site for desktop (1280px) and mobile (390px and 320px).
- Understated technical aesthetic, strong typography, generous whitespace, one accent colour.
- Pure vanilla HTML, CSS and JavaScript. Zero external JS frameworks, zero CDN assets, zero web fonts, zero build step.
- Add an empty `.nojekyll` file at the repository root.
- **No `.github/` directory and no GitHub Actions workflows.** Deployment stays the existing legacy Pages build from `main` root.
- Do not add a `CNAME` (none exists today; if one appears before implementation, keep it unchanged).
- No LinkedIn, no Credly, no contact email anywhere on the site.
- Works when the GitHub API is unavailable, rate-limited or blocked, and renders meaningful content without JavaScript.

---

## 3. File layout

```
/
├── .nojekyll
├── index.html
├── blog.html
├── README.md
├── DESIGN.md
├── assets/
│   ├── styles.css
│   ├── site.js        shared: footer timestamp helpers, date formatting, safe DOM helpers
│   ├── projects.js    landing page: projects grid, live sync, blog preview
│   └── blog.js        blog page: filters, list, article view
└── data/
    ├── projects.json  static fallback + curated project metadata
    └── posts.json     { "schemaVersion": 1, "posts": [] }
```

All scripts are classic scripts loaded with `<script src="..." defer><\/script>` (no modules needed, no inline scripts). `site.js` may be merged into the other two files if @Code prefers, but shared helpers must not be duplicated with diverging behaviour.

---

## 4. Visual design

### 4.1 Colour tokens (CSS custom properties on `:root`)

| Token | Value | Use |
| --- | --- | --- |
| `--bg` | `#f8fafc` | Page background (warm off-white / slate-50) |
| `--surface` | `#ffffff` | Cards, header |
| `--text` | `#0f172a` | Primary text |
| `--text-muted` | `#475569` | Secondary text, intros, metadata |
| `--border` | `#e2e8f0` | Card and divider borders |
| `--accent` | `#1d4ed8` | The single accent: links, focus ring, active filter, brand mark |
| `--accent-hover` | `#1e40af` | Link hover |
| `--accent-soft` | `#eff6ff` | Active badge background, selected filter background |
| `--quiet-bg` | `#f1f5f9` | Quiet badge background |
| `--quiet-text` | `#475569` | Quiet badge text |

All text/background pairs must meet WCAG AA (4.5:1 for normal text, 3:1 for large text and UI boundaries). The values above do. Do not introduce a second accent hue. Status is conveyed by text ("Active" / "Quiet"), not by colour alone.

Optional: support `prefers-color-scheme: dark` only if it can be done with the same single accent and AA contrast; otherwise ship light only. Light is the required baseline.

### 4.2 Typography

- Sans (UI and body): `system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`.
- Monospace (metadata, language pills, dates, timestamps, small labels): `ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace`.
- Base size 16px, body line-height 1.6.
- Hero title: `clamp(2.25rem, 5vw, 3.5rem)`, weight 700, letter-spacing -0.02em.
- Section headings: `clamp(1.5rem, 3vw, 2rem)`, weight 650–700.
- Card titles: 1.125–1.25rem, weight 600.
- Metadata: 0.8125–0.875rem monospace.

### 4.3 Layout and spacing

- Content container: `max-width: 1080px`, centred, horizontal padding `24px` desktop, `20px` at ≤ 640px, `16px` at ≤ 360px.
- Section vertical spacing: `72px` desktop, `48px` mobile.
- Cards: 1px `--border`, radius `12px`, padding `24px` (20px mobile), very subtle shadow optional (`0 1px 2px rgba(15,23,42,.04)`).
- Projects grid: CSS Grid, `grid-template-columns: repeat(auto-fill, minmax(300px, 1fr))`, gap `20px`. Two columns at 1280px, one column at 390px and 320px. Cards in a row share height; the link row sits at the bottom of each card (`margin-top: auto`).
- No horizontal scrolling at 320px. Long URLs or repo names must wrap (`overflow-wrap: anywhere` on metadata).
- Respect `prefers-reduced-motion`: no non-essential animation. Transitions, if any, ≤ 150ms.

### 4.4 Header

- Minimal, not sticky (or sticky only if it does not cover focus targets). Bottom border `1px --border`, background `--surface`.
- Left: brand `TZP.ca` linking to `index.html`, weight 700.
- Right: `Projects` → `index.html#projects`, `Blog` → `blog.html`, `GitHub` → `https://github.com/tzpca` with `rel="noopener noreferrer"`.
- On `blog.html`, the Blog link gets `aria-current="page"`.
- Mobile: brand and links stay on one row if they fit at 320px; otherwise links may wrap to a second row. Every link has a hit area of at least 44×44px on touch viewports (padding, not font size).
- Skip link as the first focusable element: `Skip to content`, targeting `#main`, visually hidden until focused.

### 4.5 Footer

- Top border, muted small text, two items: `GitHub` link (https://github.com/tzpca, `rel="noopener noreferrer"`) and the timestamp (section 6.7).
- Nothing else. No LinkedIn, no Credly, no email, no copyright block required.

---

## 5. Exact copy (curator-approved — do not alter a single character)

Use these strings verbatim, including capitalisation, the ampersand (encoded as `&amp;` in HTML) and the em dash "—".

### Header
- Brand: `TZP.ca`
- Links: `Projects`, `Blog`, `GitHub`

### Hero (`index.html`)
- Title (`<h1>`): `TZP.ca Inc.`
- Subtitle: `IT Infrastructure, Cloud & Operations Consulting — Oakville, Ontario, Canada`
- Intro: `A live hub for the projects, tools, and experiments we're building in the open.`

### Projects section (`index.html#projects`)
- Heading (`<h2>`): `Projects`
- Intro: `Public repositories and live sites under tzpca, updated with recent GitHub activity.`

Curated project cards, in this order:

1. Title: `Chinese Practice Lessons`
   Description: `Interactive Mandarin Chinese lessons with vocabulary cards, stroke-order writing practice, flashcards, pinyin toggle, and clickable word popovers across multiple levels.`
   GitHub Repo: `https://github.com/tzpca/hsk4-chinese-lessons`
   Live Site: `https://tzpca.github.io/hsk4-chinese-lessons/`
2. Title: `Oakville Ravine Listings`
   Description: `Tracker for detached home listings backing onto ravines and creeks in the Oakville area.`
   GitHub Repo: `https://github.com/tzpca/oakville-ravine-listings`
   Live Site: `https://tzpca.github.io/oakville-ravine-listings/`

Card link labels: `Live Site` and `GitHub Repo`. Badge labels: `Active` and `Quiet`.

### Blog section (landing page and `blog.html`)
- Heading: `Blog`
- Intro: `Notes from the project manager, covering key build milestones and research with sources.`
- Empty state: `No posts published yet. Check back soon for build logs and research notes.`

### Footer
- `GitHub` link and the timestamp. No other links.

Functional UI labels that are not curator copy (keep them exactly as written here for consistency): `Live Site`, `GitHub Repo`, `Active`, `Quiet`, `All`, `Build Log`, `Research`, `View all posts →`, `← Back to blog`, `Sources & Attributions`, `Post not found.`, `Skip to content`, `Updated`.

The Chinese lessons project is shown under the rebranded title "Chinese Practice Lessons". The repository name stays only as the lookup key and link target until the repository is renamed; it must not appear in visible or accessible page text.

---

## 6. Projects: static fallback plus live sync

### 6.1 `data/projects.json`

Initial content (the `syncedAt` value is the time @Code generates the file; `pushedAt` values below are the values observed on Dec 27, 2026 and should be refreshed from the API when the file is written):

```json
{
  "schemaVersion": 1,
  "syncedAt": "2026-12-27T02:10:00Z",
  "projects": [
    {
      "repo": "hsk4-chinese-lessons",
      "title": "Chinese Practice Lessons",
      "description": "Interactive Mandarin Chinese lessons with vocabulary cards, stroke-order writing practice, flashcards, pinyin toggle, and clickable word popovers across multiple levels.",
      "repoUrl": "https://github.com/tzpca/hsk4-chinese-lessons",
      "liveUrl": "https://tzpca.github.io/hsk4-chinese-lessons/",
      "pushedAt": "2026-12-24T16:21:41Z",
      "language": "JavaScript"
    },
    {
      "repo": "oakville-ravine-listings",
      "title": "Oakville Ravine Listings",
      "description": "Tracker for detached home listings backing onto ravines and creeks in the Oakville area.",
      "repoUrl": "https://github.com/tzpca/oakville-ravine-listings",
      "liveUrl": "https://tzpca.github.io/oakville-ravine-listings/",
      "pushedAt": "2026-12-21T01:41:08Z",
      "language": "HTML"
    }
  ]
}
```

Field rules:
- `repo`: GitHub repository name, the merge key (compare case-insensitively).
- `title`, `description`, `liveUrl`: curated overrides. Never replaced by API data.
- `repoUrl`: optional; if absent, build `https://github.com/tzpca/<repo>`.
- `pushedAt`, `language`: fallback values, replaced by live API values when available.
- `hidden`: optional boolean; `true` keeps a repo off the grid even if the API returns it.
- `syncedAt`: ISO 8601 UTC timestamp of when the fallback data was last refreshed.

### 6.2 Static HTML baseline (no-JS and instant paint)

`index.html` contains the two curated cards as real static HTML inside `<div id="projects-grid">`, matching the fallback data, plus the blog empty state in `<div id="blog-preview">`. This guarantees content with JavaScript disabled and zero layout shift. `projects.js` then re-renders the grid from `data/projects.json` (same content, so no visible change) and later updates it from live data only if something changed.

Wrap the static cards in `<noscript>`? No — keep them as normal HTML so they show before scripts run.

### 6.3 Load sequence

1. Page parses; static cards are visible.
2. `projects.js` fetches `data/projects.json` (relative URL, `cache: "no-cache"`). Render its `projects` in file order. Set footer timestamp to `syncedAt` labelled as the fallback (see 6.7). If this fetch fails, keep the static HTML and continue.
3. Look in `sessionStorage` for key `tzpca.repos.v1`. If present and younger than 10 minutes, use the cached API payload and do not call the network.
4. Otherwise fetch `https://api.github.com/users/tzpca/repos?type=public&sort=pushed&per_page=100` with `headers: { "Accept": "application/vnd.github+json" }`, no credentials, no token. Use an `AbortController` timeout of about 8 seconds.
5. On success (HTTP 200 and a JSON array): store `{ "fetchedAt": <ISO now>, "repos": <array trimmed to needed fields> }` in `sessionStorage` (wrap in try/catch; storage may be unavailable), merge (6.4), re-render only if the result differs, and set the footer timestamp to the fetch time.
6. On any failure (network error, timeout, 403/429 rate limit, non-array body): keep the fallback rendering and the fallback timestamp. Do not show an error banner. Do not log errors as `console.error`; at most `console.debug`. The page must produce no console errors.

Cached fields per repo: `name`, `description`, `pushed_at`, `language`, `has_pages`, `homepage`, `html_url`, `archived`, `fork`, `private`.

### 6.4 Merge rules

Start from the fallback list (file order).

For each fallback project, find the API repo with the same `name`:
- If found: replace `pushedAt` with `pushed_at` and `language` with `language` (keep fallback value if the API value is null/missing). Keep curated `title`, `description`, `liveUrl`, `repoUrl`.
- If not found (deleted, renamed, made private): keep the fallback entry unchanged.
- If `hidden` is true: drop it.

Then append API repos that are not in the fallback list, **excluding**:
- `tzp.ca` (case-insensitive),
- forks (`fork === true`),
- archived repos (`archived === true`),
- private repos (`private === true`, defensive).

Unless a fallback entry names that repo explicitly (an explicit curated entry overrides the fork/archived exclusion; `hidden` still wins).

New discovered repos get:
- `title`: the repo name with hyphens/underscores replaced by spaces (e.g. `some-new-tool` → `some new tool`). No invented marketing copy.
- `description`: the API `description`, or empty if null (render no description line).
- `repoUrl`: API `html_url` if it is an `https://github.com/tzpca/` URL, else `https://github.com/tzpca/<name>`.
- `liveUrl`: if `homepage` is a valid `https://` URL, use it; else if `has_pages === true`, use `https://tzpca.github.io/<name>/`; else none (omit the Live Site link).
- `pushedAt`, `language` from the API.

Order of appended repos: `pushed_at` descending. Curated entries always come first, in `projects.json` order.

Validate `repo` names against `/^[A-Za-z0-9._-]+$/` before building URLs; skip entries that fail.

### 6.5 Activity badge

- `Active`: `pushedAt` is within the last 30 days (`now - pushedAt <= 30 * 24 * 60 * 60 * 1000`).
- `Quiet`: older than 30 days.
- Computed at render time from the displayed `pushedAt`, so fallback data also gets a correct badge.
- If `pushedAt` is missing or unparseable: omit the badge and the date.
- Expected today (Dec 27, 2026): both curated projects are `Active`.

Badge styling: small pill, monospace, 0.75rem. Active: `--accent-soft` background, `--accent` text. Quiet: `--quiet-bg` background, `--quiet-text` text.

### 6.6 Card contents (top to bottom)

1. Title (`<h3>`) and the activity badge on the same row (badge right-aligned; wraps under the title on narrow cards).
2. Description.
3. Metadata row in monospace: `Updated <Mon D, YYYY>` for the last push, and the language pill if `language` is non-null. Date format: `en-US`, short month, UTC calendar date, e.g. `Dec 24, 2026`. Use `Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })`. Using UTC keeps the date identical for every visitor and in tests.
4. Link row: `Live Site` (only if `liveUrl` exists) and `GitHub Repo`. Both open in the same tab, with `rel="noopener noreferrer"`. Give each link an accessible name that includes the project, e.g. `aria-label="Live Site: Chinese Practice Lessons"`. Minimum 44px touch height on mobile.

Only allow `https:` URLs for `liveUrl`, `repoUrl` and `homepage`; drop anything else.

### 6.7 Footer timestamp

`<footer>` contains `<span id="sync-status">` with a `<time datetime="...">`.
- After fallback render: `Updated <formatted syncedAt>`.
- After a successful live sync (network or fresh cache): `Updated <formatted fetch time>`. The cache stores `fetchedAt`, so a cached render shows when the data was actually fetched.
- Format: `en-US` date plus time in the visitor's local time zone, e.g. `Dec 27, 2026, 10:05 AM`. `datetime` holds the ISO value.
- Without JavaScript the timestamp element is empty and hidden (`:empty { display: none; }`); the GitHub link still shows.

### 6.8 Rendering safety

Build all dynamic nodes with `document.createElement`, `textContent`, `setAttribute`, `append`. Never assign API or JSON strings to `innerHTML`, `outerHTML` or `insertAdjacentHTML`. Re-rendering replaces the grid's children with `replaceChildren(...)`.

---

## 7. Blog

### 7.1 `data/posts.json`

```json
{
  "schemaVersion": 1,
  "posts": []
}
```

**Do not create any posts, sample posts or placeholder posts.**

### 7.2 Post schema (document in `DESIGN.md` and `README.md`)

```json
{
  "slug": "lowercase-hyphenated-unique",
  "title": "Post title",
  "date": "2026-12-27",
  "category": "Build Log",
  "summary": "One or two sentences shown in lists.",
  "body": [
    { "type": "heading", "text": "Section heading" },
    { "type": "paragraph", "text": "Paragraph text." },
    { "type": "list", "items": ["First item", "Second item"] }
  ],
  "sources": [
    {
      "title": "Source title",
      "url": "https://example.com/article",
      "publisher": "Publisher name",
      "accessed": "2026-12-27"
    }
  ]
}
```

- `slug`: required, unique, matches `/^[a-z0-9]+(-[a-z0-9]+)*$/`.
- `date`: required, `YYYY-MM-DD`.
- `category`: required, exactly `"Build Log"` or `"Research"`.
- `summary`: required.
- `body`: required array. Supported block types: `heading` (rendered as `<h3>`), `paragraph` (`<p>`), `list` (`<ul>`). Unknown block types are skipped. Plain text only; no HTML in strings.
- `sources`: optional. Each source needs `title` and `url` (`https:` or `http:` only); `publisher` and `accessed` are optional. Research posts should include sources.
- Posts are sorted by `date` descending, ties broken by file order.
- Invalid posts (missing required fields, bad slug, unknown category) are skipped silently.

Adding a post later = append one object to `posts`. No HTML changes needed.

### 7.3 Landing page blog preview (`index.html#blog`)

- `<section id="blog">` with `<h2>Blog</h2>` and the intro.
- `<div id="blog-preview">` holds the static empty-state paragraph.
- `projects.js` (or `blog.js` if shared) loads `data/posts.json`.
  - Zero posts, or load failure: show exactly `No posts published yet. Check back soon for build logs and research notes.`
  - One or more posts: show the latest 3 as compact items (date, category label, title linking to `blog.html?post=<slug>`, summary), followed by the link `View all posts →` to `blog.html`.

### 7.4 Dedicated blog page (`blog.html`)

Same header and footer as the landing page.

List view (no `post` query parameter):
- `<h1>Blog</h1>` and the intro.
- Filter group, `role="group"` with `aria-label="Filter posts by category"`: three buttons `All`, `Build Log`, `Research`. Each is a real `<button type="button">` with `aria-pressed="true"` on the selected one and `aria-pressed="false"` on the others. `All` is selected by default. Selected style: `--accent-soft` background, `--accent` text and border. Buttons ≥ 44px tall on mobile.
- Optional URL reflection: `blog.html?category=build-log` and `blog.html?category=research` preselect a filter; changing a filter updates the URL with `history.replaceState` without reloading. Unknown values fall back to `All`.
- Post list: each item shows date (`Dec 27, 2026`, UTC), category, title (link to `blog.html?post=<slug>`), summary.
- Zero posts at all: show the exact empty state `No posts published yet. Check back soon for build logs and research notes.` The filter buttons may still be shown.
- Posts exist but none match the selected category: `No posts in this category yet.`
- A polite live region (`aria-live="polite"`) announces the result count or empty message after a filter change is optional but welcome.

Article view (`blog.html?post=<slug>`):
- `← Back to blog` link to `blog.html`.
- `<h1>` title, then metadata line: date and category.
- Body blocks rendered in order.
- If `sources` is a non-empty array: a section `<h2>Sources & Attributions</h2>` with an ordered list. Each item: the title as a link (`rel="noopener noreferrer"`), then publisher and accessed date when present, e.g. `Title — Publisher (accessed Dec 27, 2026)`.
- Unknown slug: show `Post not found.` and the `← Back to blog` link.
- Set `document.title` to `<post title> · TZP.ca Inc.` for an article, otherwise `Blog · TZP.ca Inc.`.

Static baseline: `blog.html` contains the empty-state paragraph in HTML so it shows without JavaScript.

---

## 8. Page structure

### `index.html`
```
a.skip-link → #main
header.site-header: brand + nav (Projects, Blog, GitHub)
main#main
  section.hero: h1 "TZP.ca Inc.", p.subtitle, p.intro
  section#projects: h2 "Projects", p intro, div#projects-grid (static cards)
  section#blog: h2 "Blog", p intro, div#blog-preview (empty state)
footer.site-footer: GitHub link, span#sync-status
scripts (defer): assets/site.js, assets/projects.js
```
`<title>TZP.ca Inc.</title>`, meta description = hero intro, `<html lang="en">`, viewport meta, favicon optional (inline SVG data URI is fine; no external request).

### `blog.html`
```
a.skip-link → #main
header.site-header (Blog aria-current="page")
main#main
  div#blog-list-view: h1 "Blog", p intro, filter group, div#post-list (empty state)
  article#blog-article-view (hidden unless ?post=)
footer.site-footer
scripts (defer): assets/site.js, assets/blog.js
```

Head metadata on both pages: charset UTF-8, viewport, a `<meta name="color-scheme" content="light">` optional.

---

## 9. Accessibility and engineering standards

- Semantic landmarks: `<header>`, `<nav aria-label="Primary">`, `<main>`, `<section>` labelled by its heading (`aria-labelledby`), `<article>`, `<footer>`.
- One `<h1>` per page; headings in order.
- Skip link, visible focus styles (`outline: 2px solid var(--accent); outline-offset: 2px`), keyboard-operable filters.
- WCAG AA contrast for all text and badges.
- Touch targets ≥ 44×44px on mobile for nav links, card links, filter buttons.
- No inline `style` attributes, no `<style>` blocks, no inline scripts or event handler attributes. All CSS in `assets/styles.css`, all JS in `assets/*.js`.
- DOM APIs only for dynamic content; `textContent` for all data-derived strings.
- No external requests other than the single GitHub API call on the landing page (and same-origin JSON files).
- No console errors on load, including when the API fails.
- Links: descriptive text; external links use `rel="noopener noreferrer"`.

---

## 10. Documentation to add in the repository

- `README.md`: what the site is, live URL, file layout, how projects sync works (fallback first, live merge, 10-minute session cache, Active/Quiet rule), how to add a blog post (schema), local preview (`python3 -m http.server`), and the constraints (no build, no `.github/` workflows, no CNAME added).
- `DESIGN.md`: this specification, adapted to the implemented result.

---

## 11. Verification plan

Run locally (`python3 -m http.server` from the repo root) and against https://tzpca.github.io/tzp.ca/ after deployment, at 1280px, 390px and 320px widths:

1. Landing page shows header (TZP.ca · Projects · Blog · GitHub), hero with the exact title, subtitle and intro, Projects with the exact heading and intro and two cards in order (Chinese Practice Lessons, Oakville Ravine Listings) with the exact curated descriptions, Blog with the exact heading, intro and empty state, footer with GitHub and timestamp.
2. Each card shows badge (`Active` for both as of Dec 27, 2026), last push date (`Dec 24, 2026` and `Dec 21, 2026` in UTC), language pill (`JavaScript`, `HTML`), `Live Site` and `GitHub Repo` links pointing to the URLs in section 5.
3. With the GitHub API blocked (e.g. Playwright route abort on `api.github.com`) or returning 403: the two cards still render from `data/projects.json`, the footer shows the `syncedAt` time, and there are no console errors.
4. With JavaScript disabled: the two cards and the blog empty state are still visible.
5. Live sync: a mocked API response containing an extra public repo adds a third card after the curated ones; mocked `tzp.ca`, fork and archived repos are not added; mocked changes to a curated repo's description do not replace the curated description; mocked newer `pushed_at` updates the date and badge.
6. A second load within 10 minutes does not call the API again (sessionStorage cache).
7. `blog.html`: filters `All`, `Build Log`, `Research` are present with correct `aria-pressed`; with zero posts the exact empty state shows; `blog.html?post=anything` shows `Post not found.` with a back link.
8. No horizontal overflow at 320px, 390px or 1280px (`document.documentElement.scrollWidth <= window.innerWidth`).
9. Page text and links contain no "LinkedIn", "Credly" or "mailto:"; no email address.
10. No `.github/` directory, no `CNAME` added, `.nojekyll` present, no inline styles or scripts.
11. All internal links resolve under `/tzp.ca/` (relative paths).
12. Keyboard: skip link appears on first Tab; focus visible on all interactive elements.

Automated checks, if written, belong in a local test folder run by hand, never in `.github/workflows`.

---

## 12. Out of scope

- Creating blog posts.
- Configuring the `tzp.ca` custom domain or DNS.
- Any change to other repositories.
- Analytics, contact forms, social links.

---

## 13. Implementation notes (feat/landing-and-blog)

This section records how the implementation maps to the specification above and the few small adaptations made.

- **Files:** exactly the layout in section 3, plus the empty `.nojekyll`. No `CNAME`, no `.github/` directory.
- **Shared helpers:** `assets/site.js` defines `window.TZP` (DOM creation, URL validation, UTC date and local date-time formatting, footer timestamp, JSON fetch with timeout, post validation/sorting, post list item). `assets/projects.js` and `assets/blog.js` both use it.
- **Projects grid:** `repeat(auto-fill, minmax(300px, 1fr))` is written as `repeat(auto-fit, minmax(min(100%, 300px), 1fr))`. `min(100%, 300px)` ensures a 300px minimum track can never overflow a 320px viewport (288px of content width with 16px gutters). `auto-fit` collapses empty tracks, so the two curated cards form two equal columns at 1280px instead of leaving an empty third `auto-fill` track. Layout is otherwise as specified: two columns at 1280px, one column at 390px and 320px.
- **Static baseline badges:** the pre-rendered cards in `index.html` carry the `Active` badge computed from the fallback `pushedAt` values at generation time (both within 30 days on Dec 27, 2026). Once JavaScript runs, badges are recomputed from the displayed `pushedAt` at render time.
- **Fallback fetch failure:** if `data/projects.json` cannot be loaded, the static cards stay in place and are read back from the DOM to serve as the merge base for the live sync.
- **Re-render check:** the grid is only replaced when a signature of the rendered fields (repo, title, description, URLs, pushedAt, language) differs from the previous render.
- **Blog preview on the landing page:** the empty state is followed by the `View all posts →` link to `blog.html`, so the blog page is reachable from the section even with zero posts.
- **Blog list headings:** post titles in the `blog.html` list are `<h2>` (directly under the page `<h1>`); in the landing preview they are `<h3>` (under the section `<h2>`).
- **Filter URL reflection:** implemented. `blog.html?category=build-log` / `?category=research` preselect a filter; clicking a filter calls `history.replaceState` (`blog.html` for `All`). Unknown values fall back to `All`.
- **Live region:** `#filter-status` (`aria-live="polite"`, visually hidden) announces the result count or empty message after a filter change.
- **Sources:** a source is listed only if it has a `title` and an `http:`/`https:` URL. The `Sources & Attributions` section is omitted when no valid sources remain.
- **Footer timestamp on `blog.html`:** the blog page makes no GitHub API call, so `#sync-status` stays empty and hidden there; the footer shows only the GitHub link.
- **Dark mode:** not implemented; the light theme is the baseline.
- **Network failures:** browsers log failed HTTP requests (e.g. a 403/429 from the GitHub API, or a blocked request) to the console themselves; page JavaScript never calls `console.error` and swallows every fetch failure, keeping the fallback rendering.
- **Markdown:** backslash-escaped backticks in the source specification were unescaped when copied here.
- **Private repositories:** the site only calls the unauthenticated public endpoint `https://api.github.com/users/tzpca/repos?type=public&sort=pushed&per_page=100`, which never returns private repositories; entries flagged `private` are also dropped defensively. No private repository is referenced anywhere in the site.

## Demo Tuning panel (PR #7)

| Parameter | Owner | Default | Range | Step |
| --- | --- | --- | --- | --- |
| `xyGain` | `eye-tracker.js` | 4.4 | 1.0 – 12.0 | 0.1 |
| `zGain` | `eye-tracker.js` | 0.35 | 0.0 – 1.5 | 0.05 |
| `headTurnBlend` | `eye-tracker.js` | 0.0 | 0.0 – 1.5 | 0.05 |
| `maxRange` | `demo-stage.js` | 0.95 | 0.3 – 1.8 | 0.05 |
| `smoothMs` | `demo-stage.js` | 60 | 10 – 200 | 5 |
| `ez0` | `demo-stage.js` | 3.0 | 1.8 – 5.0 | 0.1 |

- **Stage.** `maxRange` sets the demo clamp: `xLim = maxRange · max(halfW, 1)`, `yLim = maxRange · 0.90 / 0.95`. `smoothMs` sets the render-loop time constant (`TAU = smoothMs / 1000`). `ez0` is the resting distance, exposed as `getEye().ez0`, and the Z clamp is `[max(1.2, 0.8·ez0), 1.2·ez0]`. The main-site renderer `stage-webgl.js` keeps its fixed clamps.
- **Head turn.** Uses BlazeFace keypoints `[0]` right eye, `[1]` left eye and `[2]` nose, in aspect-corrected units (`Y = y · vh / vw`). The nose offset from the eye midpoint is projected onto the eye-to-eye axis (`yawRaw`) and onto its downward perpendicular (`pitchRaw`), divided by the inter-eye distance. `yawM = −yawRaw` mirrors it like `sx = 1 − mx`, so turning toward the viewer's right in the mirrored view gives `yawM > 0`. Baselines `yaw0`/`pitch0` are stored with the 15-frame calibration (or from the first later frame with a nose). When `headTurnBlend > 0`: `ex += headTurnBlend · clamp(yawM − yaw0, ±0.8) · iod0 · xyGain · xSpan` and `ey += headTurnBlend · −clamp(pitchRaw − pitch0, ±0.8) · iod0 · xyGain`. With the blend at 0 the PR #6 mapping runs unchanged.
- **Hooks.** `window.TZPEyeTracker = { setTuning, getTuning, getCalibration, defaults }` and `window.TZPStage.setTuning/getTuning`. `setTuning` ignores unknown keys and non-finite values and clamps to range. It never touches calibration, recalibration or tracker state.
- **Persistence.** The panel controller in `demo-stage.js` stores `{ xyGain, zGain, headTurnBlend, maxRange, smoothMs, ez0 }` in `localStorage` key `tzp-demo-tuning-v1`, with every access in `try/catch`. Invalid stored values fall back to defaults or are clamped. **Reset Defaults** removes the key.
- **Copy Settings.** JSON `{ tuning: { xyGain, zGain, headTurnBlend, maxRange, smoothMs, ez0 }, calib: { ready, mx0, my0, iod0, yaw0, pitch0, video }, viewport: { w, h, dpr, orientation } }`. Uses `navigator.clipboard.writeText`; on failure or when unavailable it shows a selected read-only `<textarea>`.
- **Guardrail.** `index.html`, `blog.html`, `assets/styles.css`, `assets/stage-webgl.js` and `assets/site.js` are unchanged. The main site never reads the storage key, and with default tuning the tracker computes the same values as PR #6.
