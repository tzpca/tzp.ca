# AGENTS.md — TZP.ca Inc. website

Project rules for `tzpca/tzp.ca`. Org-wide rules live in `tzpca/agent-config` (`AGENTS.md`, `roster.yaml`, `workflows/build-workflow.md`). If this file conflicts with a direct instruction from the Owner, the Owner's instruction wins.

## Project

- **Purpose:** Static GitHub Pages website for TZP.ca Inc.: an Architectural Stage landing page with a WebGL off-axis 3D chamber and opt-in local eye tracking, a projects directory synced with public GitHub repositories, an educational Build Log / blog, a wiring-map exhibit, and a standalone 3D Off-Axis Demo.
- **Owner bot:** `project-tzp` (Project TZP)
- **Live site / preview:** https://tzpca.github.io/tzp.ca/
- **Design:** `DESIGN.md`
- **Specs:** `specs/` (active work only; merged specs go to `specs/archive/`)

## Setup and commands

```bash
# install: none (no dependencies, no build step)
# build: none
node --test tests/unit/wiring-graph.test.mjs   # unit tests
# e2e: none committed; check layout and interactions manually or with a headless browser
python3 -m http.server 8000                      # local preview at http://localhost:8000/
```

## Layout

| Path | Purpose |
| --- | --- |
| `index.html` | Landing page: Architectural Stage, projects, Build Log preview, Exhibit Bay. |
| `blog.html` | Educational blog list and article view. |
| `demo.html` | Standalone 3D Off-Axis Demo. |
| `assets/` | CSS, classic scripts, ES modules, brand mark and the Exhibit Bay wiring SVG (`assets/agent-config-wiring.svg`). |
| `data/` | `projects.json`, `posts.json`. |
| `tests/` | Permanent tests (`tests/unit/`) and the test catalog `tests/README.md`. |
| `DESIGN.md`, `README.md` | Design guardrails; user-facing documentation. |
| `specs/` | Active specs and `specs/TEMPLATE.md`. |
| `.nojekyll` | Disables Jekyll on GitHub Pages. |

## Rules for this project

- Follow the v2 build workflow in `tzpca/agent-config/workflows/build-workflow.md`. The
  full path uses a frozen spec and independent QA by `@Test`. The fast path (copy/doc
  tweaks, CI/config tweaks, test-only fixes, small single-concern bugfixes) goes Project
  Manager → Code → Code Planner, with no spec and no `@Test`.
- Code and permanent tests are the source of truth for what this project does. Keep `DESIGN.md` a compact guardrail document; update it in place only when architecture, constraints or hard-to-reverse decisions change.
- `specs/` holds only active full-path work; archive merged specs to `specs/archive/` or delete
  them. Fast-path changes use the intake Issue and have no spec file.
- Track tasks, bugs and blockers in GitHub Issues; use the pointer handoffs in `tzpca/agent-config/standards/handoffs.md`.
- Commit as `tzpca <370948749+tzpca@users.noreply.github.com>`.
- No personal information or secrets in code, docs, data files or commits.
- Stack: static HTML, CSS and vanilla JavaScript (classic scripts and ES modules). No build step, frameworks or web fonts. DOM APIs only (`textContent`, `createElement`, `createElementNS`); no `innerHTML` for data; no inline styles, scripts or handlers.
- Use relative paths so the site works under `/tzp.ca/`. Keep `.nojekyll`; do not add a custom-domain file or change Pages/DNS settings.
- Privacy: no professional-network, credential-badge or contact-email links; the footer keeps only the GitHub link and sync timestamp. No internal agent IDs in public files; the public wiring SVG must carry no scripts, event handlers or external references.
- Zero visible or accessible exam-level wording (the lessons acronym or its Chinese name) in public copy, including repositories discovered from the GitHub API; the lessons repository slug stays intact only as the lookup key and link target.
- The blog is educational; keep posts factual, attributed and free of personal information.
- Camera eye tracking is opt-in and local only; never record, store or upload frames. No gyroscope or device-orientation input.
- Keep the site usable with keyboard, Flat 2D, reduced motion and JavaScript disabled. Demo changes must not alter main-site defaults unless the spec says so.
- Change only the files a spec allows on the full path, or only the files within the intake Issue's
  scope on the fast path.

## Release

- Merge requires CI pass (when CI exists; this repo has no CI workflow yet) and `@Code Planner`
  review. The full path also requires independent QA PASS from `@Test`; the fast path does not.
  Permanent tests and `tests/README.md` are committed for every `[unit]`/`[e2e]` acceptance
  criterion.
- On the full path, `@Test` must not re-run suites that CI already passed on the exact PR head SHA;
  its independent QA covers checks that CI does not cover.
- Auto-merge is allowed once the merge gate is green. GitHub Pages deploys automatically from `main` (root); production needs no separate Owner approval unless the change is risky, in which case the Owner approves through the Project Manager.
