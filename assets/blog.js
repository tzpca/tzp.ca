/* Blog page: category filters, post list, and article view (blog.html?post=<slug>). */
(function () {
  "use strict";

  var S = window.TZP;
  var el = S.el;
  var EMPTY_POSTS = "No posts published yet. Check back soon for build logs and research notes.";
  var EMPTY_CATEGORY = "No posts in this category yet.";
  var FILTERS = {
    "all": null,
    "build-log": "Build Log",
    "research": "Research"
  };

  var listView = document.getElementById("blog-list-view");
  var articleView = document.getElementById("blog-article-view");
  var postList = document.getElementById("post-list");
  var status = document.getElementById("filter-status");
  var buttons = Array.prototype.slice.call(document.querySelectorAll(".filter-btn"));

  var posts = [];
  var currentFilter = "all";

  function params() {
    return new URLSearchParams(window.location.search);
  }

  function backLink() {
    var p = el("p", "back-link");
    var a = el("a", null, "← Back to blog");
    a.setAttribute("href", "blog.html");
    p.appendChild(a);
    return p;
  }

  /* ---- List view ---- */

  function renderList(announce) {
    buttons.forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-category") === currentFilter ? "true" : "false");
    });

    var message = null;
    var visible = [];
    if (!posts.length) {
      message = EMPTY_POSTS;
    } else {
      var category = FILTERS[currentFilter];
      visible = category ? posts.filter(function (p) { return p.category === category; }) : posts;
      if (!visible.length) message = EMPTY_CATEGORY;
    }

    if (message) {
      postList.replaceChildren(el("p", "empty-state", message));
    } else {
      var list = el("ul", "post-list");
      visible.forEach(function (p) { list.appendChild(S.postItem(p, "h2")); });
      postList.replaceChildren(list);
    }

    if (status && announce) {
      status.textContent = message || (visible.length === 1 ? "1 post" : visible.length + " posts");
    }
  }

  function updateUrl() {
    if (!window.history || typeof history.replaceState !== "function") return;
    var url = currentFilter === "all" ? "blog.html" : "blog.html?category=" + currentFilter;
    try {
      history.replaceState(null, "", url);
    } catch (e) {
      /* ignore */
    }
  }

  buttons.forEach(function (b) {
    b.addEventListener("click", function () {
      var key = b.getAttribute("data-category");
      currentFilter = Object.prototype.hasOwnProperty.call(FILTERS, key) ? key : "all";
      renderList(true);
      updateUrl();
    });
  });

  /* ---- Inline formatting (plain-text blocks) ----
     Supports *italics* -> <em> and [label](url) -> <a>. Links must be https:
     or a safe relative path; anything else is shown as plain text.
     Built with DOM APIs only. */
  var INLINE_RE = /\[([^\]\n]+)\]\(([^()\s]+)\)|\*([^*\n]+)\*/g;

  function inlineHref(url) {
    if (/^https:\/\//i.test(url)) return S.httpsUrl(url);
    if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url.indexOf("//") === 0) return null;
    if (/^[A-Za-z0-9._~\/?#=&%+-]+$/.test(url)) return url;
    return null;
  }

  function appendInline(node, text) {
    var last = 0;
    var m;
    var re = new RegExp(INLINE_RE.source, "g");
    while ((m = re.exec(text)) !== null) {
      if (m.index > last) node.appendChild(document.createTextNode(text.slice(last, m.index)));
      if (m[1] !== undefined) {
        var href = inlineHref(m[2]);
        if (href) {
          var a = document.createElement("a");
          a.setAttribute("href", href);
          if (/^https:/i.test(href)) a.setAttribute("rel", "noopener noreferrer");
          appendInline(a, m[1]);
          node.appendChild(a);
        } else {
          node.appendChild(document.createTextNode(m[0]));
        }
      } else {
        var em = document.createElement("em");
        appendInline(em, m[3]);
        node.appendChild(em);
      }
      last = m.index + m[0].length;
    }
    if (last < text.length) node.appendChild(document.createTextNode(text.slice(last)));
  }

  function inlineEl(tag, className, text) {
    var node = el(tag, className);
    appendInline(node, text);
    return node;
  }

  /* ---- Article view ---- */

  function renderBlock(block) {
    if (!block || typeof block !== "object") return null;
    if (block.type === "heading" && typeof block.text === "string") return inlineEl("h3", null, block.text);
    if (block.type === "paragraph" && typeof block.text === "string") return inlineEl("p", null, block.text);
    if (block.type === "list" && Array.isArray(block.items)) {
      var ul = el("ul");
      block.items.forEach(function (item) {
        if (typeof item === "string") ul.appendChild(inlineEl("li", null, item));
      });
      return ul;
    }
    return null;
  }

  function renderSources(sources) {
    if (!Array.isArray(sources)) return null;
    var valid = sources.filter(function (s) {
      return s && typeof s === "object" && S.isNonEmptyString(s.title) && S.safeUrl(s.url, ["https:", "http:"]);
    });
    if (!valid.length) return null;
    var section = el("section", "sources");
    section.setAttribute("aria-labelledby", "sources-heading");
    var h2 = el("h2", null, "Sources & Attributions");
    h2.id = "sources-heading";
    var ol = el("ol");
    valid.forEach(function (s) {
      var li = el("li");
      var a = el("a", null, s.title);
      a.setAttribute("href", S.safeUrl(s.url, ["https:", "http:"]));
      a.setAttribute("rel", "noopener noreferrer");
      li.appendChild(a);
      if (S.isNonEmptyString(s.publisher)) li.appendChild(document.createTextNode(" — " + s.publisher));
      var accessed = S.formatDay(s.accessed);
      if (accessed) li.appendChild(document.createTextNode(" (accessed " + accessed + ")"));
      ol.appendChild(li);
    });
    section.append(h2, ol);
    return section;
  }

  function renderArticle(slug) {
    var post = null;
    for (var i = 0; i < posts.length; i++) {
      if (posts[i].slug === slug) { post = posts[i]; break; }
    }

    listView.hidden = true;
    articleView.hidden = false;

    if (!post) {
      document.title = "Blog · TZP.ca Inc.";
      articleView.replaceChildren(backLink(), el("h1", null, "Post not found."));
      return;
    }

    document.title = post.title + " · TZP.ca Inc.";
    var nodes = [backLink(), el("h1", null, post.title), S.metaLine(post)];
    var body = el("div", "article-body");
    post.body.forEach(function (block) {
      var node = renderBlock(block);
      if (node) body.appendChild(node);
    });
    nodes.push(body);
    var sources = renderSources(post.sources);
    if (sources) nodes.push(sources);
    articleView.replaceChildren.apply(articleView, nodes);
  }

  /* ---- Init ---- */

  var q = params();
  var requestedPost = q.has("post") ? q.get("post") : null;
  var requestedCategory = q.get("category");
  if (requestedCategory && Object.prototype.hasOwnProperty.call(FILTERS, requestedCategory)) {
    currentFilter = requestedCategory;
  }

  S.loadPosts().then(function (loaded) {
    posts = loaded;
    if (requestedPost !== null) {
      renderArticle(requestedPost);
    } else {
      renderList(false);
    }
  });
})();
