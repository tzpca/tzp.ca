# <Feature name> — implementation spec

<!-- Template from tzpca/agent-config/templates/SPEC_TEMPLATE.md. Author: @Code Planner. Save as specs/<feature>.md in the project repo. Specs are temporary work orders: archive them to specs/archive/ (or delete them) once the feature PR merges. -->

- **Repository:** `tzpca/<repo>`, base `<branch>` = `<sha>`
- **Suggested branch:** `feat/<feature>`
- **Requested by:** <Project Manager> (issue or request link)
- **Status:** draft | ready for Code | in progress | done

## 1. Goal & Non-Goals

**Goal**

- <what this change achieves for the user>

**Non-goals**

- <what this change deliberately does not do>

## 2. Behavior, Copy & Assets

- **Behaviour:** <user-visible behaviour, states, edge cases, mobile, accessibility, reduced motion / no-JS fallbacks>
- **Copy:** <exact text, reviewed by @Curator if needed>
- **Assets:** <images, icons, graphics, reviewed or supplied by @Graphic Designer if needed>

## 3. Technical Contract

- **Files allowed to change:**

  | File | Change |
  | --- | --- |
  | `<path>` | <change> |

- **Files that must stay unchanged:** <list, if relevant>
- **Interfaces:** <APIs, data formats, events, storage keys, public functions>
- **Dependencies:** <new libraries and versions, via @Procurement if needed>
- **Compatibility:** <browsers, devices, existing data or URLs>

## 4. Acceptance Criteria

Each criterion must be checkable as pass or fail from outside the code and tagged with its required verification type: `[unit]`, `[e2e]`, or `[manual-only: <reason>]`. Criteria tagged `[unit]` or `[e2e]` must become permanent tests committed to the repository and run in GitHub Actions CI.

- **AC-1 `[unit | e2e | manual-only]`:** <observable result>
- **AC-2 `[unit | e2e | manual-only]`:** <observable result>
- **AC-3 `[unit | e2e | manual-only]`:** <observable result>
- **AC-N `[ci]`:** No personal information or secrets are introduced in files, output or the deployed site.

## 5. Guardrails & Release Gate

- **Guardrails:** <constraints from the Owner or DESIGN.md>
- **Tests:** unit tests by `@Code`; functional/E2E tests by `@Test`; CI must pass.
- **Release gate:** merge only after CI pass, `@Code Planner` review and independent QA PASS from `@Test`.
- **Approval:** <"none beyond the merge gate" or "Owner approval required via the Project Manager because ...">
- **Retry cap:** 3 fix cycles, then escalate to `@Code Planner`.
