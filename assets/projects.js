/* Landing page: projects grid (fallback + live GitHub sync) and blog preview. */
(function () {
  "use strict";

  var S = window.TZP;
  var el = S.el;
  var API_URL = "https://api.github.com/users/tzpca/repos?type=public&sort=pushed&per_page=100";
  var CACHE_KEY = "tzpca.repos.v1";
  var CACHE_TTL_MS = 10 * 60 * 1000;
  var ACTIVE_WINDOW_MS = 30 * S.DAY_MS;
  var API_TIMEOUT_MS = 8000;
  var CACHE_FIELDS = ["name", "description", "pushed_at", "language", "has_pages", "homepage", "html_url", "archived", "fork", "private"];
  var EMPTY_POSTS = "No posts published yet. Check back soon for build logs and research notes.";
  var SITE_REPO = "tzp.ca";

  var grid = document.getElementById("projects-grid");
  var fallbackProjects = null; /* normalized fallback list, file order */
  var renderedSignature = null;

  function debug() {
    if (window.console && typeof console.debug === "function") {
      console.debug.apply(console, arguments);
    }
  }

  function lower(s) {
    return String(s).toLowerCase();
  }

  /* ---- Fallback data ---- */

  function normalizeFallback(data) {
    var list = data && Array.isArray(data.projects) ? data.projects : [];
    var out = [];
    list.forEach(function (p) {
      if (!p || typeof p !== "object" || !S.isNonEmptyString(p.repo)) return;
      var repo = p.repo.trim();
      if (!S.REPO_NAME_RE.test(repo)) return;
      var repoUrl = S.httpsUrl(p.repoUrl) || "https://github.com/" + S.OWNER + "/" + repo;
      out.push({
        repo: repo,
        title: S.isNonEmptyString(p.title) ? p.title : repo,
        description: typeof p.description === "string" ? p.description : "",
        repoUrl: repoUrl,
        liveUrl: S.httpsUrl(p.liveUrl),
        pushedAt: S.isNonEmptyString(p.pushedAt) ? p.pushedAt : null,
        language: S.isNonEmptyString(p.language) ? p.language : null,
        hidden: p.hidden === true
      });
    });
    return out;
  }

  /* ---- Merge ---- */

  function findApiRepo(repos, name) {
    var key = lower(name);
    for (var i = 0; i < repos.length; i++) {
      var r = repos[i];
      if (r && typeof r.name === "string" && lower(r.name) === key) return r;
    }
    return null;
  }

  function discoveredProject(r) {
    var name = r.name;
    var htmlUrl = S.httpsUrl(r.html_url);
    var repoUrl = htmlUrl && htmlUrl.indexOf("https://github.com/" + S.OWNER + "/") === 0
      ? htmlUrl
      : "https://github.com/" + S.OWNER + "/" + name;
    var liveUrl = S.httpsUrl(r.homepage);
    if (!liveUrl && r.has_pages === true) {
      liveUrl = "https://" + S.OWNER + ".github.io/" + name + "/";
    }
    return {
      repo: name,
      title: name.replace(/[-_]/g, " "),
      description: typeof r.description === "string" ? r.description : "",
      repoUrl: repoUrl,
      liveUrl: liveUrl,
      pushedAt: S.isNonEmptyString(r.pushed_at) ? r.pushed_at : null,
      language: S.isNonEmptyString(r.language) ? r.language : null,
      hidden: false
    };
  }

  function merge(fallback, repos) {
    var result = [];
    fallback.forEach(function (p) {
      if (p.hidden) return;
      var entry = {
        repo: p.repo, title: p.title, description: p.description, repoUrl: p.repoUrl,
        liveUrl: p.liveUrl, pushedAt: p.pushedAt, language: p.language, hidden: false
      };
      var api = findApiRepo(repos, p.repo);
      if (api) {
        if (S.isNonEmptyString(api.pushed_at)) entry.pushedAt = api.pushed_at;
        if (S.isNonEmptyString(api.language)) entry.language = api.language;
      }
      result.push(entry);
    });

    var known = {};
    fallback.forEach(function (p) { known[lower(p.repo)] = true; });

    var extra = [];
    repos.forEach(function (r) {
      if (!r || typeof r !== "object" || !S.isNonEmptyString(r.name)) return;
      var name = r.name.trim();
      if (!S.REPO_NAME_RE.test(name)) return;
      if (known[lower(name)]) return;
      if (lower(name) === SITE_REPO) return;
      if (r.fork === true || r.archived === true || r.private === true) return;
      known[lower(name)] = true;
      extra.push(discoveredProject(r));
    });
    extra.sort(function (a, b) {
      var ta = S.parseTime(a.pushedAt);
      var tb = S.parseTime(b.pushedAt);
      if (isNaN(ta)) ta = -Infinity;
      if (isNaN(tb)) tb = -Infinity;
      return tb - ta;
    });
    return result.concat(extra);
  }

  /* ---- Rendering ---- */

  function activityBadge(pushedAt, now) {
    var t = S.parseTime(pushedAt);
    if (isNaN(t)) return null;
    var active = now - t <= ACTIVE_WINDOW_MS;
    return el("span", "badge " + (active ? "badge-active" : "badge-quiet"), active ? "Active" : "Quiet");
  }

  function cardLink(label, href, title) {
    var a = el("a", null, label);
    a.setAttribute("href", href);
    a.setAttribute("rel", "noopener noreferrer");
    a.setAttribute("aria-label", label + ": " + title);
    return a;
  }

  function projectCard(p, now) {
    var card = el("article", "project-card");
    var head = el("div", "card-head");
    head.appendChild(el("h3", null, p.title));
    var badge = activityBadge(p.pushedAt, now);
    if (badge) head.appendChild(badge);
    card.appendChild(head);

    if (S.isNonEmptyString(p.description)) {
      card.appendChild(el("p", "card-desc", p.description));
    }

    var dateLabel = S.formatDate(p.pushedAt);
    if (dateLabel || p.language) {
      var meta = el("p", "card-meta");
      if (dateLabel) {
        var updated = el("span", "meta-updated", "Updated ");
        var time = el("time", null, dateLabel);
        time.setAttribute("datetime", p.pushedAt);
        updated.appendChild(time);
        meta.appendChild(updated);
      }
      if (p.language) meta.appendChild(el("span", "lang-pill", p.language));
      card.appendChild(meta);
    }

    var links = el("p", "card-links");
    if (p.liveUrl) links.appendChild(cardLink("Live Site", p.liveUrl, p.title));
    links.appendChild(cardLink("GitHub Repo", p.repoUrl, p.title));
    card.appendChild(links);
    return card;
  }

  function signature(list) {
    return JSON.stringify(list.map(function (p) {
      return [p.repo, p.title, p.description, p.repoUrl, p.liveUrl, p.pushedAt, p.language];
    }));
  }

  function renderProjects(list) {
    if (!grid) return;
    var sig = signature(list);
    if (sig === renderedSignature) return;
    var now = Date.now();
    grid.replaceChildren.apply(grid, list.map(function (p) { return projectCard(p, now); }));
    renderedSignature = sig;
  }

  /* ---- Cache ---- */

  function readCache() {
    try {
      var raw = sessionStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var cached = JSON.parse(raw);
      if (!cached || !Array.isArray(cached.repos)) return null;
      var fetched = S.parseTime(cached.fetchedAt);
      if (isNaN(fetched)) return null;
      var age = Date.now() - fetched;
      if (age < 0 || age >= CACHE_TTL_MS) return null;
      return cached;
    } catch (e) {
      return null;
    }
  }

  function writeCache(fetchedAt, repos) {
    try {
      var trimmed = repos.filter(function (r) { return r && typeof r === "object"; }).map(function (r) {
        var o = {};
        CACHE_FIELDS.forEach(function (f) { if (r[f] !== undefined) o[f] = r[f]; });
        return o;
      });
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({ fetchedAt: fetchedAt, repos: trimmed }));
    } catch (e) {
      /* storage unavailable: ignore */
    }
  }

  function applyLive(repos, fetchedAt) {
    if (!fallbackProjects) return;
    renderProjects(merge(fallbackProjects, repos));
    S.setSyncStatus(fetchedAt);
  }

  function syncLive() {
    var cached = readCache();
    if (cached) {
      applyLive(cached.repos, cached.fetchedAt);
      return Promise.resolve();
    }
    return S.fetchJson(API_URL, {
      headers: { "Accept": "application/vnd.github+json" },
      timeoutMs: API_TIMEOUT_MS,
      cache: "no-cache"
    }).then(function (repos) {
      if (!Array.isArray(repos)) throw new Error("Unexpected API response");
      var fetchedAt = new Date().toISOString();
      writeCache(fetchedAt, repos);
      var stored = readCache();
      applyLive(stored ? stored.repos : repos, fetchedAt);
    }, function (err) {
      debug("GitHub sync unavailable; showing fallback project data.", err && err.message);
    }).catch(function (err) {
      debug("GitHub sync failed; showing fallback project data.", err && err.message);
    });
  }

  function loadProjects() {
    return S.fetchJson("data/projects.json").then(function (data) {
      fallbackProjects = normalizeFallback(data);
      renderProjects(fallbackProjects.filter(function (p) { return !p.hidden; }));
      if (data && S.isNonEmptyString(data.syncedAt)) S.setSyncStatus(data.syncedAt);
    }, function (err) {
      debug("Fallback project data unavailable; keeping static cards.", err && err.message);
      /* Keep the static HTML. Use the static cards' data as the merge base. */
      fallbackProjects = staticProjects();
    }).then(syncLive);
  }

  function staticProjects() {
    if (!grid) return [];
    return Array.prototype.map.call(grid.querySelectorAll(".project-card"), function (card) {
      var links = card.querySelectorAll(".card-links a");
      var live = null, repo = null;
      Array.prototype.forEach.call(links, function (a) {
        if (a.textContent.trim() === "Live Site") live = a.getAttribute("href");
        if (a.textContent.trim() === "GitHub Repo") repo = a.getAttribute("href");
      });
      var name = repo ? repo.split("/").pop() : "";
      var time = card.querySelector(".card-meta time");
      var lang = card.querySelector(".lang-pill");
      var h3 = card.querySelector("h3");
      var desc = card.querySelector(".card-desc");
      return {
        repo: name,
        title: h3 ? h3.textContent : name,
        description: desc ? desc.textContent : "",
        repoUrl: repo,
        liveUrl: live,
        pushedAt: time ? time.getAttribute("datetime") : null,
        language: lang ? lang.textContent : null,
        hidden: false
      };
    });
  }

  /* ---- Blog preview ---- */

  function renderBlogPreview(posts) {
    var host = document.getElementById("blog-preview");
    if (!host) return;
    var more = el("p", "more-link");
    var moreLink = el("a", null, "View all posts →");
    moreLink.setAttribute("href", "blog.html");
    more.appendChild(moreLink);

    if (!posts.length) {
      host.replaceChildren(el("p", "empty-state", EMPTY_POSTS), more);
      return;
    }
    var list = el("ul", "post-list");
    posts.slice(0, 3).forEach(function (p) { list.appendChild(S.postItem(p, "h3")); });
    host.replaceChildren(list, more);
  }

  function loadBlogPreview() {
    return S.loadPosts().then(renderBlogPreview);
  }

  loadProjects();
  loadBlogPreview();
})();
