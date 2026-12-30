# TZP.ca Inc. — Design

<!-- Guardrail document owned by @Code Planner, in the format of tzpca/agent-config/templates/DESIGN_TEMPLATE.md. -->

**Code and permanent tests are the sole source of truth for what the project does.** `DESIGN.md` is a compact (~1-page) guardrail document for what code alone cannot express: principles, goals and non-goals, module boundaries, hard constraints and hard-to-reverse decisions. Do not list features, files or user flows here. Update it in place only when architecture, module boundaries, constraints or hard-to-reverse decisions change—never as a per-PR changelog. Detailed implementation history stays in Git history and `README.md`.

## Design principles (5 lines max)

- Static first: meaningful content is in the HTML, and every enhancement (live sync, WebGL, eye tracking) degrades gracefully when unavailable.
- Calm, precise "architectural observatory" aesthetic: dark matte surfaces, hairline guides, one indigo accent, restrained motion.
- Privacy by default: camera input is opt-in and processed only in the browser; the public site carries no personal information.
- Readability wins over spectacle: the active plane is flat and crisp, and Flat 2D or reduced motion always turns depth effects off.
- Keep changes small and scoped: main-site, blog and demo concerns stay separate unless a spec says otherwise.

## Goals & Non-goals

**Goals**

- Present TZP.ca Inc.'s public projects and an educational Build Log / blog on a fast, responsive static site (desktop 1280px, mobile 390px and 320px).
- Show how the agent team is wired together as an Exhibit Bay displaying the repo-derived `agent-config` wiring map.
- Offer an off-axis 3D depth experience, with opt-in local eye tracking, that stays usable without it.

**Non-goals**

- No build step, server backend, analytics, contact forms or social links.
- No custom-domain or DNS configuration from this repository.
- No gyroscope or device-orientation input, and no camera use without explicit opt-in.
- No live monitoring feed for the Exhibit Bay until one is specified.

## Architecture & Module Boundaries

- **Static GitHub Pages site** served from `main` (root) at `https://tzpca.github.io/tzp.ca/`, with relative paths so it works under the `/tzp.ca/` project path.
- **Pages:** `index.html` (Architectural Stage: four depth planes — Overview, Build Log, Projects Directory, Architecture — plus the Exhibit Bay), `blog.html` (educational blog list and articles) and `demo.html` (standalone 3D Off-Axis Demo).
- **Stage and navigation:** plain scripts and ES modules in `assets/` own plane state, navigation inputs, the shared Flat 2D preference and URL hash sync.
- **WebGL chamber:** a module loads pinned Three.js on demand and renders a recessed chamber with a true off-axis asymmetric frustum driven by a smoothed viewer eye (mouse parallax by default). It falls back to the CSS depth stage on failure, Flat 2D, reduced motion or data saver.
- **Eye tracking:** a separate opt-in module lazy-loads pinned MediaPipe only after the visitor enables local eye tracking, and feeds eye positions to the stage or demo. Frames never leave the browser.
- **Exhibit Bay:** shows the static SVG `assets/agent-config-wiring.svg`, including without JavaScript or if the module fails; the module adds focus/close, in-bay zoom and scrolling, and a local status API.
- **Data:** `data/projects.json` (static fallback, merged with a live public GitHub API refresh) and `data/posts.json` (blog posts).
- **Demo boundary:** `demo.html` reuses the shared helpers and tracker but has its own stage and styles; demo tuning must not change main-site defaults.

## Hard Constraints & Invariants

- **Accessibility:** semantic landmarks, one `h1` per page, skip link, visible focus, full keyboard operation, WCAG AA contrast, touch targets ≥ 44×44px on mobile; non-active planes are inert; usable with Flat 2D, reduced motion and JavaScript disabled.
- **Performance:** no web fonts; WebGL renders on demand and stops when idle or hidden; capped pixel ratio on mobile; tracking stops on hidden tab, idle timeout, Flat 2D, reduced motion or stop.
- **Privacy and security:** no personal information, secrets or internal agent IDs in code, docs, data or the deployed site. No professional-network, credential-badge or contact-email links; the footer shows only the GitHub link and sync timestamp. Camera video stays local, is never recorded, stored or uploaded, and tracks are released when tracking stops. Zero visible or accessible exam-level wording (the lessons acronym or its Chinese name) in public copy, while the lessons repository slug stays intact as the lookup key and link target. The public wiring SVG carries no scripts, event handlers, internal agent IDs or external references.
- **Stack and dependencies:** vanilla HTML, CSS and JavaScript (classic scripts plus ES modules); DOM APIs only (`textContent`, `createElement`, `createElementNS`), never `innerHTML` for data; no inline styles, scripts or handlers; no build step. Allowed third-party requests: the public GitHub API on `index.html`, pinned Three.js from jsDelivr, and pinned MediaPipe assets only after opt-in. `.nojekyll` stays; no custom-domain file is added; no gyroscope input anywhere. No `.github/` workflows today; deployment is the legacy Pages build.

## Testing & CI

- Unit tests: `tests/unit/` — `node --test tests/unit/wiring-graph.test.mjs`
- E2E tests: none committed yet; layout and interaction checks are manual or headless-browser checks (see `tests/README.md`).
- Test catalog: `tests/README.md`
- CI: not yet added; GitHub Pages builds from `main` (root) after merge.

## Active Decisions

Only hard-to-reverse architectural choices. When a decision is reversed, mark it `Superseded by D-00N` and move it to the archive below so the active list stays short.

| ID | Date | Decision | Alternatives rejected | Status |
| --- | --- | --- | --- | --- |
| D-001 | 2026-12-24 | Static GitHub Pages site from `main` root in vanilla HTML/CSS/JS, with curated projects plus live GitHub refresh and a JSON-backed blog. | Build step, framework or backend; live-only project data. | Active |
| D-002 | 2026-12-27 | Dark Architectural Stage: four-plane Z-depth stack and Exhibit Bay, with stacked layout / Flat 2D as the accessible fallback. | Keeping the light landing page as the primary design. | Active |
| D-003 | 2026-12-27 | Recessed WebGL chamber with a true off-axis frustum from pinned Three.js; the camera never rotates; CSS chamber fallback. | CSS-only depth as the only presentation; rotating the camera. | Active |
| D-004 | 2026-12-27 | Eye tracking is opt-in and local only; no gyroscope or device-orientation input. | Always-on camera, server-side processing, gyroscope parallax. | Active |
| D-005 | 2026-12-27 | Standalone `demo.html` for the 3D Off-Axis Demo, sharing the tracker, leaving main-site defaults unchanged. | Demo tuning controls on the main stage. | Active |
| D-006 | 2026-12-27 | Public display name "Chinese Practice Lessons" for the lessons project; the repository slug is only a lookup key and link target, guarded from visible text. | Showing the repository name in public copy. | Active |
| D-008 | 2026-12-30 | Exhibit Bay shows the repo-derived `agent-config` wiring map as a static SVG. | Rendering a separate interactive diagram from JSON. | Active |

<details>
<summary>Archived decisions</summary>

| ID | Date | Decision | Alternatives rejected | Status |
| --- | --- | --- | --- | --- |
| D-000a | 2026-12-24 | Light-theme landing page and blog. | — | Superseded by D-002 |
| D-000b | 2026-12-27 | Batch 1 stage in CSS 3D only, with the eye-track pill inert. | — | Superseded by D-003 |
| D-000c | 2026-12-29 | 11-node, 25-edge workflow graph with two separate Fresh Cloud Agent nodes. | — | Superseded by D-007 |
| D-007 | 2026-12-29 | Exhibit Bay publishes an interactive build-pipeline graph with one shared node for cloud coding workers and all node `details` removed. | Separate per-dispatcher cloud-agent nodes. | Superseded by D-008 |

</details>
