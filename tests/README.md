# Test Catalog

Plain-English inventory of every permanent automated test for this repository. `tzp.ca` has no GitHub Actions CI workflow yet, so run these tests locally.

## Permanent automated tests

| Test file | Type | What it verifies (plain English) | Owner |
| --- | --- | --- | --- |
| `tests/unit/workflow-graph.test.mjs` | Unit | The public workflow graph has 10 nodes and 24 edges on a 3-row × 5-column grid, including the shared Cloud Coding Agents node, valid grid positions and connections, and no internal details or private information. The fallback SVG is valid and has no scripts, event handlers, external references or private information. | `@Code` |

## Manual-only or intentionally not automated

- Visual layout of the workflow graph on `index.html`, and the `FOCUS ↗` / `Close` interaction, at desktop and mobile sizes: checked manually or with a headless browser. Not committed as an automated test because there is no CI workflow yet.

## How to run

- Unit tests: `node --test tests/unit/workflow-graph.test.mjs`
- CI workflow: none yet.
