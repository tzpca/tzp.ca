# TZP.ca Inc. website

> **Architectural Stage redesign (Batch 1).** The site now uses a dark architectural stage: a four-plane Z-depth stack (Overview, Build Log, Projects Directory, Architecture), an Exhibit Bay with the multi-agent build workflow schematic, and a matching dark blog. See [DESIGN.md](DESIGN.md), Part A. The sections below describe the data loading and blog rules, which are unchanged.

Source for the TZP.ca Inc. landing page and blog, published with GitHub Pages at
<https://tzpca.github.io/tzp.ca/>.

The site is plain HTML, CSS and JavaScript: no frameworks, no CDN assets, no web fonts and no build step.
The full design is documented in [DESIGN.md](DESIGN.md).

## Pages

- `index.html` — landing page: hero, **Projects** grid and a **Blog** preview.
- `blog.html` — blog list with category filters (`All`, `Build Log`, `Research`), and an article view at `blog.html?post=<slug>`.

## File layout

```
/
├── .nojekyll
├── index.html
├── blog.html
├── README.md
├── DESIGN.md
├── assets/
│   ├── styles.css     shared styles
│   ├── site.js        shared helpers (DOM, dates, footer timestamp, post validation)
│   ├── projects.js    landing page: projects grid, live sync, blog preview
│   └── blog.js        blog page: filters, list, article view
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
- No inline styles or scripts; dynamic content is built with DOM APIs only (`textContent`, never `innerHTML`).
- No LinkedIn, Credly or contact email links.

## Architectural Stage (Batch 1)

- `index.html` has four planes: **Overview** (hero + the two curated project cards), **Build Log** (latest posts or the empty state), **Projects Directory** (all merged public repositories) and **Architecture**. On desktop they form a Z-depth stack; the active plane sits flush at Z = 0.
- Navigate with the bottom `Z-DEPTH NAV` rail, the left Z ruler, the header links, by clicking a receding plane header, with the mouse wheel or a vertical swipe, or with the keyboard (`↑`/`↓`, `PageUp`/`PageDown`, `1`–`4`, `Home`, `Escape`). The active plane is reflected in the URL hash (`#overview`, `#build-log`, `#projects`, `#architecture`; `#exhibit` focuses the Exhibit Bay).
- At 900px and below, with **Flat 2D**, with reduced motion (until you choose otherwise), or without JavaScript, the page is a normal stacked layout with a pill switcher. The Flat 2D choice is stored in `localStorage` under `tzp.flat2d` and shared with `blog.html`.
- The **Exhibit Bay** renders `data/agent-workflow-v2.json` (9 nodes, 21 edges; internal `details` removed) in three micro-depth layers. `FOCUS ↗` brings it to the front; `Close` or `Escape` returns it. `window.TZPExhibit.updateNodeStatus(nodeId, state)` (`idle`, `active`, `waiting`, `done`) is ready for future live monitoring.
- The `Parallax · Eye-Track` pill is shown disabled until Batch 2.
- Sync labels read `SYNCED WITH GITHUB` after a live sync and `SAVED PROJECT DATA` otherwise.
- A display guard keeps `HSK` / `汉语水平考试` out of all visible and accessible text, including for repositories discovered from the GitHub API.
- New files: `assets/depth-stack.js`, `assets/exhibit-bay.js`, `assets/tzp-brand-mark.svg`, `assets/agent-build-workflow-v2.svg`, `data/agent-workflow-v2.json`.
