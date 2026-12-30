# Test Catalog

Plain-English inventory of every permanent automated test for this repository. `tzp.ca` has no GitHub Actions CI workflow yet, so run these tests locally.

## Permanent automated tests

| Test file | Type | What it verifies (plain English) | Owner |
| --- | --- | --- | --- |
| `tests/unit/wiring-graph.test.mjs` | Unit | The Exhibit Bay wiring map `assets/agent-config-wiring.svg` is a valid SVG with 32 nodes and 79 drawn paths and contains no active content, external references or private information (AC-1). The replaced exhibit files and references are gone (AC-2). The exhibit module uses only safe DOM APIs and keeps its public interface (AC-3). Documentation describes the wiring map and gives the test command (AC-6). | `@Code` |

## Headless-browser checks

- The Exhibit Bay on `index.html` shows the wiring map in overview and in `FOCUS ↗` mode at 1280×800 and 390×844, with internal scrolling, `Close` and `Escape`; no console or page errors, failed requests or horizontal overflow (AC-4). Verified with a headless browser; not committed as an automated test because there is no CI workflow yet.
- Stage and stacked layouts, `demo.html` and `blog.html` have no regressions, including footer privacy and hidden exam-level wording (AC-5). Verified with a headless browser.

## Manual-only or intentionally not automated

- Visual inspection of the wiring map and the readability of `FOCUS ↗` mode on physical mobile devices and in Safari/Firefox (AC-7).
- Check that no personal information or secrets are introduced in files, output or the deployed site (AC-8), as part of release review.

## How to run

- Unit tests: `node --test tests/unit/wiring-graph.test.mjs`
- Syntax check: `node --check assets/exhibit-bay.js`
- CI workflow: none yet.
