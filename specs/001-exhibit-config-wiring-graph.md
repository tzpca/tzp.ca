# Exhibit Bay agent-config wiring graph — implementation spec

<!-- Template from tzpca/agent-config/templates/SPEC_TEMPLATE.md. Author: @Code Planner. Save as specs/<feature>.md in the project repo. Specs are temporary work orders: archive them to specs/archive/ (or delete them) once the feature PR merges. -->

- **Repository:** `tzpca/tzp.ca`, base `main` = `a5a818e8b106c477bcf01763e9683f318c5bea0c`
- **Suggested branch:** `feat/exhibit-config-wiring-graph`
- **Requested by:** Project TZP (https://github.com/tzpca/tzp.ca/issues/30)
- **Status:** ready for Code

## 1. Goal & Non-Goals

**Goal**

- Replace the old workflow graph in the Exhibit Bay of `index.html` with the repo-derived `tzpca/agent-config` wiring node graph (source `tzpca/agent-config` commit `3f75f69`, generated file `agent-config-wiring.svg`, supplied on the shared computer at `/workspace/agent-config-audit/agent-config-wiring.svg`).
- Delete the old workflow graph files `data/agent-workflow-v2.json` and `assets/agent-build-workflow-v2.svg`, and remove every obsolete reference to them and to the old graph.
- Update the permanent unit tests and the docs (`DESIGN.md`, `AGENTS.md`, `README.md`, `tests/README.md`) to describe and verify the new exhibit.

**Non-goals**

- Altering `demo.html` or `blog.html`.
- Changing the main-site stage / WebGL chamber / eye-tracking visuals, the stacked layout, or the footer privacy rules.
- Shipping the internal audit data (`graph-data.json`), the audit findings, the generator script, or the reference previews (`.html`, `.png`).
- Re-introducing interactive per-node buttons, node detail tooltips, or a live monitoring feed.
- Adding a CI workflow (the repo has none today).

## 2. Behavior, Copy & Assets

- **Assets:**
  - Copy the source SVG to `assets/agent-config-wiring.svg`. It is `viewBox="0 0 2080 1836"` (`width="2080"` `height="1836"`), with 32 `<g class="node">` elements and 79 drawn `<path class="edge …">` elements (8 `behavior`, 22 `comm`, 6 `default_skill`, 43 `ref`). The 79 drawn paths stand for the 122 logical edges of the source graph, because communication and grouped edges are bundled into shared paths; do not add or split paths to reach 122.
  - Sanitize the lessons-project strings before committing, everywhere they occur, including inside `<title>` hover tooltips: the lessons Project Manager node id (the `project-` id on the third row of the "Project Managers (8)" group) becomes `project-chinese-lessons`, and that row's repository slug (`tzpca/` followed by the lessons repository name) becomes `chinese-practice-lessons`. The source has 15 case-insensitive occurrences across 9 lines (the two row labels plus tooltip text). After sanitizing, the public asset contains zero occurrences of the lessons acronym or its Chinese name. Change nothing else: same 32 nodes, same 79 edge paths, same coordinates, colours and layout.
  - The longer replacement label must not overlap the repository label on the same row or leave the node box; check this visually in `FOCUS ↗` mode.
- **Copy (exact text):**
  - Exhibit title (`#exhibit-title`): `EXHIBIT 04 · AGENT-CONFIG WIRING`
  - Frame caption (`.exhibit-caption`): `HOSTED SCHEMATIC · REPO-DERIVED WIRING MAP (3f75f69)`
  - Fallback image `alt`: `Repo-derived agent-config wiring map`
  - The layers line (`.exhibit-layers`, currently `DEPTH LAYERS: NODES Z 0.0 · TRACES Z -0.15 · DOT GRID Z -0.35`) describes the old three-layer rendering. Replace it with `SOURCE: tzpca/agent-config @ 3f75f69 · 32 NODES`, or remove it; do not leave the old layer text.
  - Architecture plane list item (currently "An Exhibit Bay hosting the multi-agent build pipeline schematic."): `An Exhibit Bay hosting the repo-derived agent-config wiring map.`
  - Keep the foot note and the `LIVE MONITOR READY` monitor text unchanged.
- **Behaviour:**
  - **Overview:** the Exhibit Bay shows `assets/agent-config-wiring.svg` scaled to fit inside the scene (`object-fit: contain` or equivalent), fully visible, not clipped or stretched, in stage mode and in stacked mode. The diagram is nearly square and tall (2080 × 1836), unlike the old 4:3 graph, so fit by the limiting dimension.
  - **No-JS / failure fallback:** the static `<img class="exhibit-fallback">` in `index.html` points to `assets/agent-config-wiring.svg` (update `width="2080" height="1836"`) and remains visible when JavaScript is off or the module fails. With JavaScript on, the module may keep that same `<img>` as the displayed graphic rather than replacing it.
  - **`FOCUS ↗` / `Close`:** `FOCUS ↗`, the "Focus Exhibit Bay" button, the Architecture nav link, `#exhibit`, and clicking the bay frame still focus the bay; `Close` and `Escape` still close it and restore focus to the opener. In focus mode the wiring map is shown at a larger scale. Because the full map is dense, focus mode must make labels readable: either a clean responsive fit when that is legible, or an in-bay zoom/scroll (the scroll container stays inside the Exhibit Bay). At desktop `1280×800` and mobile `390×844`: zero horizontal page overflow, zero clipping of the bay frame, and closing returns to the overview.
  - Keyboard: the focused bay and any scroll container are reachable and operable by keyboard; touch targets stay at least 44×44px on mobile. Reduced motion and Flat 2D keep working as today.
  - SVG `<title>` tooltips inside an `<img>` are not shown by browsers; that is acceptable.

## 3. Technical Contract

- **Files allowed to change:**

  | File | Change |
  | --- | --- |
  | `assets/agent-config-wiring.svg` | **Add.** Sanitized copy of the source wiring SVG (see section 2). |
  | `tests/unit/wiring-graph.test.mjs` | **Add.** Permanent unit tests for AC-1, AC-2, AC-3 and AC-6. May reuse the small SVG parser and public-text checks from the old test. |
  | `data/agent-workflow-v2.json` | **Delete.** |
  | `assets/agent-build-workflow-v2.svg` | **Delete.** |
  | `tests/unit/workflow-graph.test.mjs` | **Delete.** |
  | `index.html` | Update the Exhibit Bay title, caption, layers line, fallback `<img>` `src`/`alt`/dimensions, and the Architecture list item. Zero references to the old workflow files. |
  | `assets/exhibit-bay.js` | Rewrite as a lean pure-DOM module that displays the static wiring SVG and keeps focus/close and the `window.TZPExhibit` API. Remove the JSON `fetch`, the grid layout, edge routing, node buttons and detail card code. |
  | `assets/styles.css` | Only minimal Exhibit Bay fit/focus/scroll adjustments if needed. Remove rules that only served the old graph if they become dead. Main-site look untouched. |
  | `DESIGN.md` | Update in place: the Exhibit Bay goal, module boundary and data list, the workflow privacy sentence, the unit-test command, and decisions (mark D-007 superseded by a new decision that the Exhibit Bay shows the repo-derived `agent-config` wiring map as a static SVG, and move D-007 to the archive). No changelog entries. |
  | `AGENTS.md` | Update the unit-test command, the `assets/` and `data/` rows, and the privacy line about workflow graph node `details`. |
  | `README.md` | Update the Exhibit Bay description, the new-files list, and the test command. |
  | `tests/README.md` | Replace the old test row and run command with `tests/unit/wiring-graph.test.mjs`; update the manual/headless check note to name the wiring map. |

- **Files that must stay unchanged:** `demo.html`, `blog.html`, `data/projects.json`, `data/posts.json`, `assets/site.js`, `assets/stage-webgl.js`, `assets/depth-stack.js`, `assets/projects.js`, `.nojekyll`. No `CNAME`.
- **Interfaces:**
  - `assets/exhibit-bay.js` is loaded by `index.html` as `<script type="module">` and is currently an IIFE; keep it self-contained.
  - `window.TZPExhibit` must keep: `ready` (a Promise resolved after setup), `focus()`, `close(opts)` (honouring `{ restoreFocus: false }`), `isFocused()`, and `setMonitorState(state)` (`ready`, `live`, `offline`). `assets/depth-stack.js` calls `isFocused()` and `close({ restoreFocus: false })`; do not change `depth-stack.js`.
  - `updateNodeStatus(nodeId, state)`, `getNodeStatus(nodeId)` and `resetStatuses()` may stay as harmless no-ops (`updateNodeStatus` returns `false`, `getNodeStatus` returns `null`) because there are no per-node elements any more.
  - Keep the existing attributes and hooks: `#exhibit`, `#exhibit-scene`, `[data-exhibit-focus]`, `[data-exhibit-close]`, `[data-exhibit-z]`, `data-focused` on the bay, `data-exhibit-focused` on `.stage`, `a[data-nav="exhibit"]`, and `#exhibit` hash focus on load. Keep setting `inert` on `#depth-stack` while focused in stage mode.
  - The `#exhibit-detail` tooltip element may stay hidden or be removed; if removed, the script must tolerate its absence.
- **Dependencies:** none. No new libraries, fonts or network requests.
- **Compatibility:** relative paths only, so the site works under `/tzp.ca/`. Desktop `1280×800`, mobile `390×844` and `320px` wide; stage and stacked layouts; Flat 2D; reduced motion; JavaScript disabled.

## 4. Acceptance Criteria

Each criterion is pass/fail from outside the code. `[unit]` criteria become permanent tests in `tests/unit/wiring-graph.test.mjs`. `[e2e]` criteria are verified by `@Test` with headless Chrome, because the repo has no CI workflow yet; they are recorded in `tests/README.md` as headless-browser checks.

- **AC-1 `[unit]`:** `assets/agent-config-wiring.svg` exists, is well-formed SVG with `viewBox="0 0 2080 1836"`, has 32 `<g class="node">` elements and 79 `<path class="edge …">` elements, and contains zero `<script>` tags, zero `on*=` event handlers, zero external URLs (excluding the `xmlns` namespace), zero UUIDs, zero email addresses or other personal information, zero professional-network or credential-badge references, and zero occurrences of the lessons acronym or its Chinese name. It contains `project-chinese-lessons` and `chinese-practice-lessons`.
- **AC-2 `[unit]`:** `data/agent-workflow-v2.json`, `assets/agent-build-workflow-v2.svg` and `tests/unit/workflow-graph.test.mjs` do not exist, and zero references to `agent-workflow-v2`, `agent-build-workflow-v2`, `workflow-graph.test`, or the old 10-node/24-edge workflow graph remain in `index.html`, `assets/exhibit-bay.js`, `assets/styles.css`, `DESIGN.md`, `AGENTS.md`, `README.md`, or `tests/`.
- **AC-3 `[unit]`:** `assets/exhibit-bay.js` passes `node --check`, uses pure DOM APIs only (zero `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`), no longer fetches `data/`, still assigns `window.TZPExhibit` with `ready`, `focus`, `close`, `isFocused` and `setMonitorState`, and `node --test tests/unit/wiring-graph.test.mjs` passes.
- **AC-4 `[e2e]`:** `index.html` shows `assets/agent-config-wiring.svg` in the Exhibit Bay in overview mode and in `FOCUS ↗` / `Close` mode at `1280×800` and `390×844`: 0 console or page errors, 0 failed network requests, 0 horizontal page overflow, the SVG image loaded with `naturalWidth > 0`, no broken references to deleted files, the frame labels match section 2, and the map is not clipped by the bay frame. `Close` and `Escape` return to overview.
- **AC-5 `[e2e]`:** `index.html` stage and stacked modes, `demo.html` and `blog.html` have no regressions: 0 console or page errors, footer privacy rules preserved (GitHub link and sync timestamp only), and zero visible or accessible lessons-acronym text. `demo.html` and `blog.html` are unchanged in the diff.
- **AC-6 `[unit]`:** `DESIGN.md`, `AGENTS.md`, `README.md` and `tests/README.md` describe the Exhibit Bay as showing `assets/agent-config-wiring.svg` and give `node --test tests/unit/wiring-graph.test.mjs` as the unit-test command.
- **AC-7 `[manual-only: requires real hardware/browsers outside Linux Chromium]`:** Visual inspection of the Exhibit Bay and `FOCUS ↗` readability on physical mobile devices and in Safari/Firefox.
- **AC-8 `[ci]`:** No personal information or secrets are introduced in files, output or the deployed site.

## 5. Guardrails & Release Gate

- **Guardrails:** Zero visible or accessible lessons-acronym or Chinese-name text in public copy or assets; no professional-network, credential-badge or contact-email links, personal information, secrets or internal agent IDs; no `CNAME`; relative paths only; pure DOM (no `innerHTML`); `demo.html` and `blog.html` untouched; main-site stage/stacked look and layout preserved; commit as `tzpca <370948749+tzpca@users.noreply.github.com>`.
- **Tests:** unit tests by `@Code` (`node --test tests/unit/wiring-graph.test.mjs`, `node --check assets/exhibit-bay.js`, `git diff --check`); functional/E2E headless Chrome checks at `1280×800` and `390×844` by `@Test`.
- **Release gate:** merge only after `node --test tests/unit/wiring-graph.test.mjs` passes, `@Code Planner` review, and independent `QA_PASSED` from `@Test` (headless Chrome at `1280×800` and `390×844`). `DESIGN.md` updated in place. After merge, delete `specs/001-exhibit-config-wiring-graph.md`, verify the live GitHub Pages site, and close Issue #30.
- **Approval:** none beyond the merge gate.
- **Retry cap:** 3 fix cycles, then escalate to `@Code Planner`.
