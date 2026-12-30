# TZP.ca Inc. website

> **Architectural Stage redesign (Batch 1 + Batch 2).** The site now uses a dark architectural stage: a four-plane Z-depth stack (Overview, Build Log, Projects Directory, Architecture), an Exhibit Bay with the repo-derived agent-config wiring map, and a matching dark blog. See [DESIGN.md](DESIGN.md), Part A. The sections below describe the data loading and blog rules, which are unchanged.

Source for the TZP.ca Inc. landing page and blog, published with GitHub Pages at
<https://tzpca.github.io/tzp.ca/>.

The site is plain HTML, CSS and JavaScript: no frameworks, no web fonts and no build step. Batch 2 adds two optional, version-pinned CDN modules (Three.js for the WebGL chamber, and MediaPipe Face Detector (BlazeFace), downloaded only after you opt in to local eye tracking); the site stays fully usable if either is unavailable.
The full design is documented in [DESIGN.md](DESIGN.md).

## Pages

- `index.html` — landing page: hero, **Projects** grid and a **Blog** preview.
- `blog.html` — blog list with category filters (`All`, `Build Log`, `Research`), and an article view at `blog.html?post=<slug>`.
- `demo.html` — 3D Off-Axis Demo: a full-viewport recessed grid chamber behind a thick stepped window bezel ("fish tank VR") that shifts with the mouse, a touch drag, or optional local camera tracking.

## File layout

```
/
├── .nojekyll
├── index.html
├── blog.html
├── demo.html
├── README.md
├── DESIGN.md
├── assets/
│   ├── styles.css     shared styles
│   ├── site.js        shared helpers (DOM, dates, footer timestamp, post validation)
│   ├── projects.js    landing page: projects grid, live sync, blog preview
│   ├── blog.js        blog page: filters, list, article view
│   ├── stage-webgl.js WebGL recessed chamber + off-axis frustum + eye state
│   ├── eye-tracker.js opt-in local eye/head tracking (site pages and demo)
│   ├── demo-stage.js  3D Off-Axis Demo scene and mouse/touch input
│   └── demo.css       3D Off-Axis Demo styles
└── data/
    ├── projects.json  static fallback + curated project metadata
    └── posts.json     { "schemaVersion": 1, "posts": [] }
```

## How the Projects section syncs

1. `index.html` contains the curated project cards as static HTML, so content is visible immediately and with JavaScript disabled.
2. `assets/projects.js` loads `data/projects.json` (the curated fallback) and renders it. The footer timestamp shows `Updated <syncedAt>`.
3. It then checks `sessionStorage` for `tzpca.repos.v1`. If a cached GitHub response younger than 10 minutes exists, it is reused and no network call is made.
4. Otherwise it calls the public, unauthenticated endpoint
   `https://api.github.com/users/tzpca/repos?type=public&sort=pushed&per_page=100` (8-second timeout) and caches the trimmed result.
5. Live data is merged into the fallback:
   - Curated entries keep their `title`, `description`, `liveUrl` and `repoUrl`; only `pushedAt` and `language` are refreshed from GitHub.
   - Curated entries missing from the API response are kept unchanged. Entries with `"hidden": true` are dropped.
   - Other public repositories are appended after the curated ones, newest push first, **excluding** `tzp.ca` (the site itself), forks, archived repositories and private repositories.
   - A discovered repository is titled from its name (hyphens/underscores become spaces); its live link is its `homepage` if it is an `https://` URL, otherwise `https://tzpca.github.io/<name>/` when GitHub Pages is enabled.
6. After a successful sync the footer timestamp shows when the data was fetched.
7. If GitHub is unreachable, rate-limited or blocked, the fallback cards and fallback timestamp stay; no error is shown.

**Activity badge:** `Active` if the displayed last push is within the last 30 days, otherwise `Quiet`. Dates are shown as the UTC calendar date (e.g. `Dec 24, 2026`).

Only public repositories can appear: the site never authenticates, so private repositories are never returned by the API and are never listed.

To refresh the fallback, update `pushedAt`, `language` and `syncedAt` in `data/projects.json` (and the static cards in `index.html` if dates changed).

## Adding a blog post

Append one object to the `posts` array in `data/posts.json`. No HTML changes are needed.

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
- `body`: required array of blocks: `heading` (rendered as `<h3>`), `paragraph` (`<p>`), `list` (`<ul>`). Unknown block types are skipped. Plain text only; HTML in strings is shown as text.
- `sources`: optional; each needs `title` and an `http:`/`https:` `url`; `publisher` and `accessed` are optional. Research posts should include sources. When present, the article shows a **Sources & Attributions** section.
- Posts are sorted by `date` descending (ties keep file order). Invalid posts are skipped silently.

The landing page shows the latest 3 posts (or the empty state when there are none). `blog.html?category=build-log` and `blog.html?category=research` open the list with that filter selected.

## Local preview

From the repository root:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000/>. All internal links and asset paths are relative, so the site also works when served from a sub-path such as `/tzp.ca/`.

## Constraints

- No build step, no external dependencies.
- No `.github/` directory or GitHub Actions workflows; deployment is the existing GitHub Pages build from `main` (root).
- No `CNAME` file is added; the custom domain is not configured here.
- Unit tests for the Exhibit Bay and its wiring map: `node --test tests/unit/wiring-graph.test.mjs` (see [tests/README.md](tests/README.md)).
- No inline styles or scripts; dynamic content is built with DOM APIs only (`textContent`, never `innerHTML`).
- No LinkedIn, Credly or contact email links.

## Architectural Stage (Batch 1)

- `index.html` has four planes: **Overview** (hero + the two curated project cards), **Build Log** (latest posts or the empty state), **Projects Directory** (all merged public repositories) and **Architecture**. On desktop they form a Z-depth stack; the active plane sits flush at Z = 0.
- Navigate with the bottom `Z-DEPTH NAV` rail, the left Z ruler, the header links, by clicking a receding plane header, with the mouse wheel or a vertical swipe, or with the keyboard (`↑`/`↓`, `PageUp`/`PageDown`, `1`–`4`, `Home`, `Escape`). The active plane is reflected in the URL hash (`#overview`, `#build-log`, `#projects`, `#architecture`; `#exhibit` focuses the Exhibit Bay).
- At 900px and below, with **Flat 2D**, with reduced motion (until you choose otherwise), or without JavaScript, the page is a normal stacked layout with a pill switcher. The Flat 2D choice is stored in `localStorage` under `tzp.flat2d` and shared with `blog.html`.
- The **Exhibit Bay** shows `assets/agent-config-wiring.svg`, a static wiring map derived from `tzpca/agent-config` at commit `3f75f69` (32 nodes; communication and grouped edges are bundled into shared paths). Overview fits the whole map to the bay. `FOCUS ↗` brings it to the front and enlarges it for scrolling inside the bay, with a toggle to fit the whole map; `Close` or `Escape` returns it. The same image appears without JavaScript or if the module fails. `window.TZPExhibit.setMonitorState(state)` (`ready`, `live`, `offline`) controls the monitor status.
- The `Parallax · Eye-Track` pill opens the opt-in local eye-tracking panel (see Batch 2 below).
- Sync labels read `SYNCED WITH GITHUB` after a live sync and `SAVED PROJECT DATA` otherwise.
- A display guard keeps `HSK` / `汉语水平考试` out of all visible and accessible text, including for repositories discovered from the GitHub API.
- New files: `assets/depth-stack.js`, `assets/exhibit-bay.js`, `assets/tzp-brand-mark.svg`, `assets/agent-config-wiring.svg`.

## WebGL chamber, off-axis parallax and local eye tracking (Batch 2)

- **Recessed WebGL chamber.** `assets/stage-webgl.js` dynamically imports Three.js `0.170.0` from `https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js` and draws a subtle dark chamber (depth-frame ribs from z = −1 to −5, corner convergence lines, a backplane dot grid and a soft indigo glow) on `<canvas id="stage-gl">` behind the HTML stage on both pages. The pixel ratio is capped at 2 on desktop and 1.25 on mobile (PR #5). Three.js is skipped when Flat 2D is on, when `prefers-reduced-motion: reduce` matches, when the browser requests saved data, or when WebGL is unavailable. If the CDN or WebGL fails, or the context is lost, the canvas is removed and the CSS chamber stays; the page keeps working with no uncaught errors. On stacked layouts (900px and below) the chamber is drawn once from the neutral eye and is not animated.
- **Off-axis asymmetric frustum.** The viewer eye `(ex, ey, ez)` (neutral `(0, 0, 3.0)`, clamped to `ex ±0.95·max(halfW, 1)`, `ey ±0.90`, `ez` in `[2.4, 3.6]` (PR #5; previously `±0.6·halfW`, `±0.6·halfH`, `[1.6, 5.0]`); `halfH = 1`, `halfW = width / height`) defines the frustum at the near plane: `left = near·(−halfW − ex)/ez`, `right = near·(halfW − ex)/ez`, `top = near·(halfH − ey)/ez`, `bottom = near·(−halfH − ey)/ez`. It is applied with `camera.projectionMatrix.makePerspective(left, right, top, bottom, near, far, camera.coordinateSystem)`; the camera moves to the eye but never rotates, and `updateProjectionMatrix()` is not called afterwards. The eye is eased toward its target with a frame-rate independent factor (`τ = 60 ms` since PR #5; previously 120 ms), and frames are drawn only while something changes.
- **DOM sync.** The same eye drives `--eye-x = clamp(ex / halfW, −1, 1)`, `--eye-y = clamp(−ey / halfH, −1, 1)` and `--eye-z = ez / 3`. The stage perspective origin shifts by up to 6%, and receding planes shift by 6 / 12 / 18px (Exhibit Bay at rest: 6px). The active Z = 0 plane, and the Exhibit Bay when focused, never shift.
- **Default input (camera off).** On fine pointers, mouse movement gives subtle parallax (`±0.18` of the half extents); leaving the window returns to neutral. Touch devices use scroll/touch Z-depth navigation only. There is no gyroscope or device-orientation input.
- **Opt-in local eye/head tracking.** `assets/eye-tracker.js` enables the header `Parallax · Eye-Track (OPT-IN)` pill, which opens an accessible panel (`role="dialog"`; `Escape` closes it and returns focus to the pill) with the notice: “Camera video stays 100% local in your browser — nothing is recorded, stored, or sent to any server.” It has `Enable Local Eye Tracking`, `Stop Camera`, `Resume`, `Recenter` and `Close` controls and a status line (`Off`, `Loading model…`, `Tracking (Local)`, `Paused`, `Camera unavailable`). No camera permission is requested on page load.
- **Lazy loading.** Only after `Enable Local Eye Tracking` is clicked does the page request the front camera (ideal 320×240, `facingMode: "user"`, no audio) and load `@mediapipe/tasks-vision@1.5.0` from jsDelivr plus the BlazeFace short-range Face Detector model from `storage.googleapis.com` (PR #5; previously the Face Landmarker model). Nothing from MediaPipe is requested before that click. The detector's two eye keypoints give the eye midpoint, mirrored horizontally, and the inter-ocular distance is the depth proxy. After 15 stable frames the neutral pose is calibrated in memory; `Recenter` recalibrates. If the face is lost for more than 400 ms, the eye eases back to neutral.
- **Battery and privacy guardrails.** The camera tracks are stopped and released when the tab is hidden, after 60 seconds without interaction or without a face, when Flat 2D is turned on, when reduced motion turns on, on `Stop Camera`, and on `pagehide`. After an automatic pause the panel shows `Paused` with a one-tap `Resume`; the camera is never reopened without a click. Frames, landmarks and calibration are never stored or sent anywhere. Permission denied, a missing camera, an unsupported or insecure browser, or a failed model download shows a short non-blocking message and the stage keeps using scroll and pointer parallax.
- **Status line.** The bottom-right status reads `OFF-AXIS FRUSTUM READY · 60 FPS` when the WebGL chamber runs, `CSS DEPTH STAGE` otherwise, `EYE TRACKING · LOCAL` / `EYE TRACKING · FACE LOST` while tracking, and `FLAT 2D` in Flat 2D or reduced motion.
- **Overview at 1280×800.** The Overview focal card has more breathing room: its action buttons and the `FLUSH READING PLANE · 0° SKEW` note share one row about 18px above the card's bottom edge.
- New files: `assets/stage-webgl.js`, `assets/eye-tracker.js`.

## Mobile eye tracking fix and 3D Off-Axis Demo (PR #4)

### Why mobile eye tracking showed no motion

On phones the camera and MediaPipe ran, but nothing moved, for four reasons:

1. `stage-webgl.js` treated every viewport 900px wide or less as static: `animate()` was false, so `setEye()` and the frame loop reset every eye position to neutral.
2. All eye-driven CSS shifts were scoped to `html[data-layout="stage"]`, and the stacked mobile layout hid the status readout.
3. The mobile WebGL chamber was sized to the whole stacked page (about 368 × 3400px, `halfW ≈ 0.11`) instead of the screen, and scrolled away with it.
4. Opaque cards covered the chamber, and desktop shift amounts were too small to notice on a phone.

### What changed

- **Eye mode animates on mobile.** `motionAllowed()` returns true while eye tracking is active, on desktop and mobile. The default camera-off mobile view stays still. When tracking stops, the eye returns to neutral.
- **Viewport-pinned mobile chamber.** On stacked layouts the canvas moves to `<body>` with `position: fixed; inset: 0`, and the renderer and `halfW` use the viewport size (`halfW ≈ 0.46` at 390×844). It updates on resize, orientation change and `visualViewport` resize. On mobile, eye-tracking offsets are multiplied by 1.35 before clamping. `html[data-eye="on"]` is set while tracking, and `window.TZPStage.getDebug()` reports mode, layout, eye, `halfW`, projection offsets and canvas size.
- **Visible mobile depth while tracking.** At 900px and below, while tracking is on and Flat 2D is off, cards become slightly translucent (72% alpha) so the chamber shows through. Planes and the blog plane shift by 10px and project cards by 6px, using `--eye-x` / `--eye-y`. If WebGL is unavailable, the CSS chamber shifts the opposite way. A fixed status chip at the bottom-left shows the live status and coordinates; tapping it opens the Eye-Track panel. Flat 2D and reduced motion disable all of this.
- **iOS Safari and diagnostics.** The hidden camera `<video>` is attached to the page (`playsinline`, `webkit-playsinline`, `muted`, `autoplay`, explicit `play()`), and tracking waits until `readyState >= 2` and `videoWidth > 0`, failing with “Camera started, but no video frames arrived. Close and reopen the camera.” after 8 s. Frames are skipped until the video time advances, and inference timestamps strictly increase. If `detectForVideo` throws three times in a row on the GPU delegate, the detector is recreated on CPU; if CPU also fails, tracking stops with `Tracker error: <message>`. Load failures name the step: tracking library, WebAssembly engine, or face model.
- **Live readout.** Status values: `Off`, `Loading tracker…`, `Waiting for face…`, `Calibrating… hold still`, `Tracking`, `No face detected`, `Paused`, `Camera unavailable`, `Tracker error`. While a face is tracked, the panel shows `Eye (x, y, z)` and the chip shows `Tracking (x, y, z)` with smoothed normalized values, updated at most 5 times per second. A `Frames analysed: N · Faces: M` line helps diagnose phones. The pill badge reads `ON`, or `NO FACE` when no face is detected.

### 3D Off-Axis Demo (`demo.html`)

- `assets/demo-stage.js` builds a Three.js 0.170.0 recessed grid chamber down to z = −6 behind a thick stepped bezel at z = 0 (no center mullions, faint glass across the inner opening), with depth targets: a back-wall ring, a lit faceted cube at z = −4.5, a lit faceted octahedron at z = −3.0, a lit amber cube and a lit cyan icosahedron in the foreground at z = −1.6, and a lit indigo octahedron slightly in front of the glass (z = +0.20). Each solid is a flat-shaded mesh with a crisp edge overlay, lit by ambient, key, rim and amber accent lights (PR #6). It uses the same off-axis frustum formula as the site.
- The HUD shows the tracker status, the live `Eye (x, y, z)` readout, the input mode, frame counters, `Start Camera` / `Stop Camera` / `Recenter`, the privacy sentence with a “100% local in-browser” tag, and `← Back to Overview`.
- Camera off: mouse movement (desktop) or touch drag (mobile) moves the viewpoint; releasing a drag eases back to neutral. Camera on: the same local eye tracker as the site, opt-in only. Flat 2D or reduced motion shows one static neutral view. If Three.js or WebGL is unavailable, a CSS fallback chamber is shown and the HUD stays usable.
- Links: `3D Demo` in the header of `index.html`, `blog.html` and `demo.html` (marked `aria-current="page"` on the demo), and `Open 3D Demo →` in the Eye-Track panel.
- No gyroscope or device-orientation input is used anywhere.

## Eye-tracking tuning (PR #5)

JavaScript-only tuning; no HTML or CSS files changed.

- **Demo chamber walls.** The demo walls now meet the screen window at z = 0 (`W = halfW`, `H = halfH`), and the back-wall grid ends where the side walls meet it. Depth targets are scaled and repositioned by `fit = min(1, halfW / 0.95)` on narrow canvases, so none crosses a side wall; depths are unchanged.
- **Gentler depth.** The tracker compresses depth around neutral: `ez = 3 + (ezRaw − 3) · 0.35`. Both renderers clamp `ez` to `[2.4, 3.6]`, so leaning closer no longer makes distant objects shrink sharply.
- **Single smoothing stage.** The tracker's per-detection EMA (α 0.25) is removed; it sends the raw mapped eye position. The site and demo render loops ease toward it with `τ = 60 ms`.
- **Stronger parallax.** Eye X/Y gain is 4.4 (was 3.2). On portrait screens horizontal travel is scaled by `max(halfW, 1)` instead of the narrow `halfW`. Eye limits are `±0.95 · max(halfW, 1)` horizontally and `±0.90` vertically, so `|--eye-x|` can reach 1 on portrait phones. The existing 1.35 mobile eye gain is kept. Camera-off mouse and touch gains are unchanged.
- **Lighter model.** MediaPipe `FaceDetector` with BlazeFace short-range (`https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite`, about 230 KB, previously the 3.76 MB Face Landmarker) runs on the same pinned `@mediapipe/tasks-vision@1.5.0` bundle, still only after opt-in. Its two eye keypoints give the midpoint and inter-eye distance; when several faces are detected, the one with the largest inter-eye distance is used. GPU→CPU fallbacks (at startup and after repeated runtime errors), the inference throttle and the iOS `<video>` hardening are unchanged.
- **Mobile rendering cost.** The WebGL pixel ratio is capped at 1.25 on mobile (viewport ≤ 900px or coarse pointer) and 2 on desktop, re-applied on resize. The site and demo only write `--eye-x/y/z` when the formatted value changes, and the demo HUD readout is only updated when its text changes.

## Demo lit 3D shapes (PR #6)

JavaScript-only change to `assets/demo-stage.js`; no HTML or CSS files changed.

- The flat foreground circles are replaced by lit, faceted 3D solids: an amber cube (left) and a cyan icosahedron (right) at z = −1.6, each on a depth stalk, and an indigo octahedron at z = +0.20 in the lower-left, slightly in front of the glass.
- The mid-chamber wireframe cube (z = −4.5) and octahedron (z = −3.0) become lit solids in the same style, keeping their positions, stalks and spin speeds.
- Each solid is a `THREE.Group` holding a flat-shaded `MeshStandardMaterial` mesh and a `LineSegments` edge overlay (`EdgesGeometry`, scaled 1.004 to avoid z-fighting).
- Scene lighting: ambient slate fill, a directional key light, a cyan rim light and a warm amber point light, so faces show distinct shading as the viewpoint moves.
- The chamber walls, back-wall grid and back-wall reticle are unchanged. Foreground positions are limited so the rotated solids stay inside `0.85 · halfW` at 1280×800, 390×844 and 320×568.

## Demo Tuning panel (PR #7)

`demo.html` has a collapsible **Tuning** panel. It is hidden by default; click **Tune** in the demo controls to open it, and **Close**, **Tune** again or `Escape` to close it. On screens 900px wide or less the panel sits at the top (at most 44% of the viewport height, scrollable) while the controls stay at the bottom, so the middle of the chamber stays visible while you drag a slider.

| Slider | Default | Range | What it does |
| --- | --- | --- | --- |
| `xyGain` | 4.4 | 1.0 – 12.0 | How strongly sideways and vertical head movement shifts the view. |
| `zGain` | 0.35 | 0.0 – 1.5 | How strongly leaning closer or farther changes depth; `0` keeps depth at `ez0`. |
| `headTurnBlend` | 0.0 | 0.0 – 1.5 | Adds head turning (yaw/pitch estimated from the detector's nose keypoint) to the X/Y shift. `0` is off. |
| `maxRange` | 0.95 | 0.3 – 1.8 | Largest X/Y offset the demo allows, as a multiple of `max(halfW, 1)`. |
| `smoothMs` | 60 | 10 – 200 | Smoothing time of the render loop, in milliseconds. |
| `ez0` | 3.0 | 1.8 – 5.0 | Resting viewing distance. The depth clamp scales with it: `[max(1.2, 0.8·ez0), 1.2·ez0]`. |

- Slider values are saved on the device in `localStorage` under `tzp-demo-tuning-v1` and restored on reload. **Reset Defaults** restores all six defaults and clears the saved values.
- **Copy Settings** copies a JSON object with `tuning`, `calib` (the current calibration snapshot) and `viewport`, which you can paste back when reporting tuning. If the clipboard is unavailable, a selectable read-only text box shows the same JSON; **Show settings text** reveals it manually.
- Changing sliders, copying or resetting never resets the camera calibration. When `maxRange` is above 1, the HUD readout still displays X/Y within ±1.
- The main site (`index.html`, `blog.html`) is unchanged and keeps the PR #6 defaults.

## Demo Static / Floating switch

`demo.html` has a **Static / Floating** switch under the demo controls. Floating is now the default unless reduced motion or Flat 2D is enabled, and shows a slow stream of lit faceted solids drifting from the back of the chamber through the window in front of the thick bezel and glass, approaching until a dead-centre solid fills about the whole canvas, then fading out front-first with a per-fragment view-depth fade (near 0.045, fade 0.065 → 0.050); fading in at the back stays smooth. Static shows the anchored lit solids on depth stalks; head, mouse and touch perspective stay active. The choice is not saved and resets to the default on reload. With reduced motion or Flat 2D, Floating runs at half speed only if chosen explicitly.

## Demo Hide controls

`demo.html` has a **Hide** button at the top-right of the demo controls card. It hides the whole card (and closes the Tuning panel if open) and shows a small **Controls** button in the bottom-right corner; pressing **Controls** brings the card back. Hiding never stops the camera, resets calibration, changes Static / Floating, or changes Tuning values. The card is always shown again on reload.

## Demo Fullscreen mode

`demo.html` has a **Fullscreen** button in the demo controls, next to **Tune**. It uses the browser Fullscreen API when available and falls back to an immersive full-viewport layout when it is not (for example iPhone Safari). While active, the top header and footer are hidden, the 3D window fills the viewport, and the controls card collapses to the bottom-right **Controls** button. The button label becomes **Exit Fullscreen**. **Exit Fullscreen** or `Esc` leaves fullscreen, restores the header and footer, and shows the controls card again. Entering or leaving fullscreen does not stop the camera, reset calibration, change Static / Floating, or change Tuning values.

## Demo IPD-normalized tracking and expanded Tuning ranges

`assets/eye-tracker.js` accepts an opt-in `ipdNormalize` setting through `setTuning` / `setConfig` (default `false`, so the main site is unchanged). When it is on, the eye midpoint displacement is scaled by `min(6, iod0 / max(0.015, iod))`, so the same head movement gives about the same X/Y shift whether the viewer is close to or far from the camera. Changing it never resets calibration.

On `demo.html`, **IPD-normalized X/Y** is on by default and appears as a checkbox in the Tuning panel. It is saved with the other Tuning values, restored to on by **Reset Defaults**, and included in **Copy Settings**. The Tuning sliders now allow `ez0` 1.5–12.0, `xyGain` 0.5–16.0, `maxRange` 0.3–4.0, `zGain` 0.0–3.0, `headTurnBlend` 0.0–3.0 and `smoothMs` 5–300. At high `ez0`, Floating solids keep roughly the same world-space drift pace as at the default `ez0` of 3.

## Demo pinch-to-zoom

On `demo.html`, a two-finger pinch on the 3D canvas, or a trackpad pinch (`Ctrl` + wheel), adjusts the `ez0` tuning value. Spreading the fingers or pinching out increases `ez0` (narrower field of view, zoomed in); pinching in decreases it. The value stays within 1.5–12.0, is rounded to 0.1, updates the Tuning slider, and is saved with the other Tuning values. A small `ez0 X.X` pill appears near the top of the stage during the gesture and fades out afterwards. Pinching works with the camera on or off, with the controls hidden, and in Fullscreen, and it never resets calibration. Gestures on the controls card, the Tuning panel and the Controls button are not affected. Pinch zoom is disabled in Flat 2D.
