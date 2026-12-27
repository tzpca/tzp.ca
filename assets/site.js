/* Shared helpers for TZP.ca Inc. pages. Exposes window.TZP. */
(function () {
  "use strict";

  var OWNER = "tzpca";
  var REPO_NAME_RE = /^[A-Za-z0-9._-]+$/;
  var SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  var CATEGORIES = ["Build Log", "Research"];
  var DAY_MS = 24 * 60 * 60 * 1000;

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function isNonEmptyString(v) {
    return typeof v === "string" && v.trim() !== "";
  }

  /* Returns the URL string if it parses and uses an allowed protocol, else null. */
  function safeUrl(value, protocols) {
    if (!isNonEmptyString(value)) return null;
    try {
      var u = new URL(value.trim());
      return protocols.indexOf(u.protocol) !== -1 ? u.href : null;
    } catch (e) {
      return null;
    }
  }

  function httpsUrl(value) {
    return safeUrl(value, ["https:"]);
  }

  function parseTime(value) {
    if (!isNonEmptyString(value)) return NaN;
    return Date.parse(value);
  }

  /* "Dec 24, 2026" — UTC calendar date, identical for every visitor. */
  function formatDate(value) {
    var t = typeof value === "number" ? value : parseTime(value);
    if (isNaN(t)) return "";
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC"
    }).format(new Date(t));
  }

  /* Post dates are plain YYYY-MM-DD; treat them as UTC dates. */
  function formatDay(day) {
    if (!isNonEmptyString(day) || !DATE_RE.test(day)) return "";
    return formatDate(day + "T00:00:00Z");
  }

  /* "Dec 27, 2026, 10:05 AM" in the visitor's local time zone. */
  function formatDateTime(value) {
    var t = typeof value === "number" ? value : parseTime(value);
    if (isNaN(t)) return "";
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit"
    }).format(new Date(t));
  }

  function setSyncStatus(iso) {
    var host = document.getElementById("sync-status");
    if (!host) return;
    var label = formatDateTime(iso);
    if (!label) return;
    var time = el("time", null, label);
    var t = parseTime(iso);
    time.setAttribute("datetime", new Date(t).toISOString());
    host.replaceChildren(document.createTextNode("Updated "), time);
  }

  function fetchJson(url, options) {
    var opts = options || {};
    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var timer = null;
    if (controller && opts.timeoutMs) {
      timer = setTimeout(function () { controller.abort(); }, opts.timeoutMs);
    }
    var init = { cache: opts.cache || "no-cache", credentials: "omit" };
    if (opts.headers) init.headers = opts.headers;
    if (controller) init.signal = controller.signal;
    return fetch(url, init).then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    }).then(function (data) {
      if (timer) clearTimeout(timer);
      return data;
    }, function (err) {
      if (timer) clearTimeout(timer);
      throw err;
    });
  }

  /* ---- Blog posts ---- */

  function isValidPost(p) {
    return !!p && typeof p === "object" &&
      isNonEmptyString(p.slug) && SLUG_RE.test(p.slug) &&
      isNonEmptyString(p.title) &&
      isNonEmptyString(p.date) && DATE_RE.test(p.date) && !isNaN(Date.parse(p.date + "T00:00:00Z")) &&
      CATEGORIES.indexOf(p.category) !== -1 &&
      typeof p.summary === "string" &&
      Array.isArray(p.body);
  }

  /* Valid posts only, sorted by date descending, ties broken by file order. */
  function normalizePosts(data) {
    if (!data || !Array.isArray(data.posts)) return [];
    var seen = {};
    var valid = [];
    data.posts.forEach(function (p, i) {
      if (!isValidPost(p) || seen[p.slug]) return;
      seen[p.slug] = true;
      valid.push({ post: p, index: i });
    });
    valid.sort(function (a, b) {
      if (a.post.date !== b.post.date) return a.post.date < b.post.date ? 1 : -1;
      return a.index - b.index;
    });
    return valid.map(function (v) { return v.post; });
  }

  function loadPosts() {
    return fetchJson("data/posts.json").then(normalizePosts, function () { return []; });
  }

  function postHref(slug) {
    return "blog.html?post=" + encodeURIComponent(slug);
  }

  function metaLine(post) {
    var meta = el("p", "post-meta");
    var time = el("time", null, formatDay(post.date));
    time.setAttribute("datetime", post.date);
    meta.append(time, el("span", "post-category", post.category));
    return meta;
  }

  /* Compact list item: date, category, title link, summary. headingTag "h2" or "h3". */
  function postItem(post, headingTag) {
    var li = el("li", "post-item");
    var h = el(headingTag, "post-title");
    var a = el("a", null, post.title);
    a.setAttribute("href", postHref(post.slug));
    h.appendChild(a);
    li.append(metaLine(post), h, el("p", "post-summary", post.summary));
    return li;
  }


  /* ---- Flat 2D preference (shared by index.html and blog.html) ---- */
  var FLAT_KEY = "tzp.flat2d";
  var flatListeners = [];

  function readFlatChoice() {
    try {
      var v = localStorage.getItem(FLAT_KEY);
      return v === "1" ? true : v === "0" ? false : null;
    } catch (e) {
      return null;
    }
  }

  function prefersReducedMotion() {
    return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function isFlat() {
    return document.documentElement.getAttribute("data-flat") === "true";
  }

  function applyFlat(flat) {
    if (flat) document.documentElement.setAttribute("data-flat", "true");
    else document.documentElement.removeAttribute("data-flat");
    Array.prototype.forEach.call(document.querySelectorAll("[data-flat-toggle]"), function (b) {
      b.setAttribute("aria-pressed", flat ? "true" : "false");
    });
  }

  function setFlat(flat, remember) {
    applyFlat(!!flat);
    if (remember) {
      try { localStorage.setItem(FLAT_KEY, flat ? "1" : "0"); } catch (e) { /* ignore */ }
    }
    flatListeners.forEach(function (fn) {
      try { fn(!!flat); } catch (e) { /* ignore */ }
    });
    try {
      document.dispatchEvent(new CustomEvent("tzp:flat-change", { detail: { flat: !!flat } }));
    } catch (e) { /* ignore */ }
  }

  function initFlat() {
    var choice = readFlatChoice();
    applyFlat(choice === null ? prefersReducedMotion() : choice);
    Array.prototype.forEach.call(document.querySelectorAll("[data-flat-toggle]"), function (b) {
      b.addEventListener("click", function () { setFlat(!isFlat(), true); });
    });
    if (typeof window.matchMedia === "function") {
      var mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      var onChange = function () {
        if (readFlatChoice() === null) setFlat(mq.matches, false);
      };
      if (typeof mq.addEventListener === "function") mq.addEventListener("change", onChange);
      else if (typeof mq.addListener === "function") mq.addListener(onChange);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initFlat);
  else initFlat();

  window.TZP = {
    isFlat: isFlat,
    setFlat: setFlat,
    prefersReducedMotion: prefersReducedMotion,
    onFlatChange: function (fn) { if (typeof fn === "function") flatListeners.push(fn); },
    OWNER: OWNER,
    REPO_NAME_RE: REPO_NAME_RE,
    CATEGORIES: CATEGORIES,
    DAY_MS: DAY_MS,
    el: el,
    isNonEmptyString: isNonEmptyString,
    safeUrl: safeUrl,
    httpsUrl: httpsUrl,
    parseTime: parseTime,
    formatDate: formatDate,
    formatDay: formatDay,
    formatDateTime: formatDateTime,
    setSyncStatus: setSyncStatus,
    fetchJson: fetchJson,
    normalizePosts: normalizePosts,
    loadPosts: loadPosts,
    postHref: postHref,
    metaLine: metaLine,
    postItem: postItem
  };
})();
