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
