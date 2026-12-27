/* Z-depth stack: plane state, navigation inputs, URL sync, layout mode (stage vs stacked). */
(function () {
  "use strict";

  var S = window.TZP || {};
  var root = document.documentElement;
  var stack = document.getElementById("depth-stack");
  if (!stack) return;

  var stage = document.querySelector(".stage");
  var planes = Array.prototype.slice.call(stack.querySelectorAll(".plane"));
  var NAMES = ["Overview", "Build Log", "Projects Directory", "Architecture"];
  var HASHES = ["overview", "build-log", "projects", "architecture"];
  var HASH_TO_INDEX = {
    "overview": 0,
    "build-log": 1,
    "blog": 1,
    "projects": 2,
    "architecture": 3
  };
  var desktopMq = window.matchMedia("(min-width: 901px)");
  var reducedMq = window.matchMedia("(prefers-reduced-motion: reduce)");

  var active = 0;
  var layout = "stacked";
  var status = document.getElementById("plane-status");
  var supportsInert = "inert" in HTMLElement.prototype;

  function isFlat() {
    return typeof S.isFlat === "function" ? S.isFlat() : root.getAttribute("data-flat") === "true";
  }

  function computeLayout() {
    return desktopMq.matches && !isFlat() ? "stage" : "stacked";
  }

  /* ---------- Plane state ---------- */

  function setInert(node, on) {
    if (!node) return;
    if (supportsInert) {
      node.inert = on;
    } else {
      if (on) node.setAttribute("aria-hidden", "true");
      else node.removeAttribute("aria-hidden");
      Array.prototype.forEach.call(node.querySelectorAll("a, button, [tabindex]"), function (f) {
        if (on) {
          if (!f.hasAttribute("data-prev-tabindex") && f.hasAttribute("tabindex")) {
            f.setAttribute("data-prev-tabindex", f.getAttribute("tabindex"));
          }
          f.setAttribute("tabindex", "-1");
        } else if (f.hasAttribute("data-prev-tabindex")) {
          f.setAttribute("tabindex", f.getAttribute("data-prev-tabindex"));
          f.removeAttribute("data-prev-tabindex");
        } else {
          f.removeAttribute("tabindex");
        }
      });
    }
  }

  function applyPlanes() {
    var stageMode = layout === "stage";
    planes.forEach(function (plane, i) {
      var body = plane.querySelector(".plane-body");
      var handle = plane.querySelector(".plane-handle");
      var isActive = i === active;
      if (!stageMode) {
        plane.removeAttribute("data-depth");
        plane.removeAttribute("aria-hidden");
        setInert(body, false);
        if (handle) { handle.disabled = true; handle.setAttribute("aria-hidden", "true"); handle.tabIndex = -1; }
        return;
      }
      var depth = i < active ? "past" : String(i - active);
      plane.setAttribute("data-depth", depth);
      var hidden = !isActive;
      setInert(body, hidden);
      if (depth === "past") plane.setAttribute("aria-hidden", "true");
      else plane.removeAttribute("aria-hidden");
      if (handle) {
        handle.disabled = isActive || depth === "past";
        if (isActive || depth === "past") { handle.setAttribute("aria-hidden", "true"); handle.tabIndex = -1; }
        else { handle.removeAttribute("aria-hidden"); handle.tabIndex = 0; }
      }
    });

    Array.prototype.forEach.call(document.querySelectorAll(".z-rail-btn, .z-tick"), function (b) {
      if (Number(b.getAttribute("data-goto")) === active) b.setAttribute("aria-current", "true");
      else b.removeAttribute("aria-current");
    });

    Array.prototype.forEach.call(document.querySelectorAll(".nav-list a[data-nav]"), function (a) {
      var nav = a.getAttribute("data-nav");
      if (nav === "exhibit") return;
      if (nav === HASHES[active]) a.setAttribute("aria-current", "location");
      else a.removeAttribute("aria-current");
    });
  }

  function headingOf(i) {
    return planes[i] ? planes[i].querySelector("h1, h2") : null;
  }

  function updateHash(hash) {
    if (!window.history || typeof history.replaceState !== "function") return;
    try {
      history.replaceState(null, "", location.pathname + location.search + "#" + hash);
    } catch (e) { /* ignore */ }
  }

  function scrollToPlane(i) {
    var target = planes[i];
    if (!target) return;
    var behavior = reducedMq.matches ? "auto" : "smooth";
    try { target.scrollIntoView({ behavior: behavior, block: "start" }); }
    catch (e) { target.scrollIntoView(); }
  }

  function goTo(i, opts) {
    opts = opts || {};
    i = Math.max(0, Math.min(planes.length - 1, i));
    var changed = i !== active;
    active = i;
    applyPlanes();
    if (layout === "stacked") {
      if (opts.scroll !== false) scrollToPlane(i);
    } else if (opts.focus !== false && changed) {
      var h = headingOf(i);
      if (h) { try { h.focus({ preventScroll: true }); } catch (e) { h.focus(); } }
    }
    if (opts.hash !== false) updateHash(HASHES[i]);
    if (status && changed) status.textContent = NAMES[i] + ", plane " + (i + 1) + " of " + planes.length;
  }

  function step(delta) {
    var next = active + delta;
    if (next < 0 || next >= planes.length) return false;
    goTo(next);
    return true;
  }

  /* ---------- Layout ---------- */

  function applyLayout() {
    var next = computeLayout();
    var changed = next !== layout || !root.classList.contains("stage-ready");
    layout = next;
    root.setAttribute("data-layout", layout);
    root.classList.add("stage-ready");
    if (changed) applyPlanes();
    if (layout === "stacked") observeSections();
  }

  /* Highlight the section in view (stacked pill switcher). */
  var observer = null;
  function observeSections() {
    if (observer || typeof IntersectionObserver !== "function") return;
    observer = new IntersectionObserver(function (entries) {
      if (layout !== "stacked") return;
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var i = planes.indexOf(entry.target);
        if (i === -1 || i === active) return;
        active = i;
        applyPlanes();
      });
    }, { rootMargin: "-40% 0px -50% 0px", threshold: 0 });
    planes.forEach(function (p) { observer.observe(p); });
  }

  /* ---------- Inputs ---------- */

  document.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest("[data-goto]") : null;
    if (!t) return;
    if (t.tagName === "A" && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)) return;
    var i = Number(t.getAttribute("data-goto"));
    if (isNaN(i)) return;
    if (t.disabled) return;
    e.preventDefault();
    if (window.TZPExhibit && typeof window.TZPExhibit.isFocused === "function" && window.TZPExhibit.isFocused()) {
      window.TZPExhibit.close({ restoreFocus: false });
    }
    goTo(i);
  });

  /* Wheel: one plane per gesture, stage layout only. */
  var wheelAccum = 0;
  var wheelLocked = false;
  var wheelResetTimer = null;
  stack.addEventListener("wheel", function (e) {
    if (layout !== "stage") return;
    if (e.ctrlKey) return;
    if (stage && stage.getAttribute("data-exhibit-focused") === "true") return;
    var dir = e.deltaY > 0 ? 1 : e.deltaY < 0 ? -1 : 0;
    if (!dir) return;
    /* Let the active plane's own content scroll first. */
    var scroller = planes[active] && planes[active].querySelector(".plane-scroll");
    if (scroller && scroller.scrollHeight > scroller.clientHeight + 1) {
      if (dir > 0 && scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 1) return;
      if (dir < 0 && scroller.scrollTop > 0) return;
    }
    var atEnd = (dir > 0 && active === planes.length - 1) || (dir < 0 && active === 0);
    if (atEnd) return; /* never trap wheel at the ends */
    e.preventDefault();
    if (wheelLocked) return;
    wheelAccum += e.deltaY;
    clearTimeout(wheelResetTimer);
    wheelResetTimer = setTimeout(function () { wheelAccum = 0; }, 250);
    if (Math.abs(wheelAccum) < 40) return;
    var d = wheelAccum > 0 ? 1 : -1;
    wheelAccum = 0;
    if (step(d)) {
      wheelLocked = true;
      setTimeout(function () { wheelLocked = false; }, 600);
    }
  }, { passive: false });

  /* Touch swipe (stage layout). */
  var touchStart = null;
  stack.addEventListener("touchstart", function (e) {
    if (layout !== "stage" || e.touches.length !== 1) { touchStart = null; return; }
    touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: true });
  stack.addEventListener("touchend", function (e) {
    if (!touchStart || layout !== "stage") return;
    var t = e.changedTouches[0];
    var dx = t.clientX - touchStart.x;
    var dy = t.clientY - touchStart.y;
    touchStart = null;
    if (Math.abs(dy) < 48 || Math.abs(dx) > Math.abs(dy)) return;
    step(dy < 0 ? 1 : -1);
  }, { passive: true });

  /* Keyboard. */
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;

    if (e.key === "Escape") {
      if (window.TZPExhibit && typeof window.TZPExhibit.isFocused === "function" && window.TZPExhibit.isFocused()) {
        return; /* exhibit-bay.js closes itself */
      }
      if (layout === "stage" && active !== 0) { e.preventDefault(); goTo(0); }
      return;
    }
    if (layout !== "stage") return;
    if (stage && stage.getAttribute("data-exhibit-focused") === "true") return;

    if (e.key === "ArrowDown" || e.key === "PageDown") {
      if (step(1)) e.preventDefault();
    } else if (e.key === "ArrowUp" || e.key === "PageUp") {
      if (step(-1)) e.preventDefault();
    } else if (/^[1-4]$/.test(e.key)) {
      e.preventDefault();
      goTo(Number(e.key) - 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      goTo(0);
    }
  });

  /* Hash changes (e.g. back/forward, manual edit). */
  function indexFromHash() {
    var h = decodeURIComponent((location.hash || "").replace(/^#/, ""));
    if (Object.prototype.hasOwnProperty.call(HASH_TO_INDEX, h)) return HASH_TO_INDEX[h];
    return null;
  }

  window.addEventListener("hashchange", function () {
    var i = indexFromHash();
    if (i !== null) goTo(i, { hash: false });
  });

  function onMq() { applyLayout(); }
  if (desktopMq.addEventListener) { desktopMq.addEventListener("change", onMq); reducedMq.addEventListener("change", onMq); }
  else if (desktopMq.addListener) { desktopMq.addListener(onMq); reducedMq.addListener(onMq); }
  if (typeof S.onFlatChange === "function") S.onFlatChange(function () { applyLayout(); });
  document.addEventListener("tzp:flat-change", function () { applyLayout(); });

  /* ---------- Init ---------- */
  layout = computeLayout();
  var initial = indexFromHash();
  if (initial !== null) active = initial;
  root.setAttribute("data-layout", layout);
  root.classList.add("stage-ready");
  applyPlanes();
  if (layout === "stacked") {
    observeSections();
    if (initial !== null) scrollToPlane(initial);
  }

  window.TZPStage = {
    goTo: goTo,
    getActive: function () { return active; },
    getLayout: function () { return layout; },
    planeIdForHash: indexFromHash
  };
})();
