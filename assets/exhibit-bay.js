/* Exhibit Bay: static repo-derived wiring map, focus/close behaviour,
   and the live-monitor-ready status API. */
(function () {
  "use strict";

  var bay = document.getElementById("exhibit");
  if (!bay) return;

  var stage = document.querySelector(".stage");
  var scene = document.getElementById("exhibit-scene");
  var zLabel = bay.querySelector("[data-exhibit-z]");
  var closeBtn = bay.querySelector("[data-exhibit-close]");
  var focusBtn = bay.querySelector(".exhibit-focus-btn");
  var monitor = bay.querySelector(".exhibit-monitor");
  var monitorText = bay.querySelector("[data-monitor-text]");
  var root = document.documentElement;

  var MONITOR_TEXT = { ready: "LIVE MONITOR READY", live: "LIVE MONITOR · LIVE", offline: "LIVE MONITOR · OFFLINE" };
  var focused = false;
  var opener = null;
  var layoutStacked = function () { return root.getAttribute("data-layout") !== "stage"; };

  var zoomBtn = document.createElement("button");
  zoomBtn.type = "button";
  zoomBtn.className = "exhibit-zoom-btn";
  zoomBtn.hidden = true;
  zoomBtn.setAttribute("aria-controls", "exhibit-scene");
  var controls = bay.querySelector(".exhibit-controls");
  if (controls) controls.insertBefore(zoomBtn, closeBtn);

  function showMap(zoomed) {
    if (focused) {
      if (zoomed) bay.setAttribute("data-zoomed", "true");
      else bay.removeAttribute("data-zoomed");
      zoomBtn.textContent = zoomed ? "Fit map" : "Zoom in";
      zoomBtn.hidden = false;
    } else {
      bay.removeAttribute("data-zoomed");
      zoomBtn.hidden = true;
    }
    var scrollable = focused && zoomed;
    if (scrollable) {
      scene.setAttribute("tabindex", "0");
      scene.setAttribute("role", "region");
      scene.setAttribute("aria-label", "Wiring map, scroll to explore");
    } else {
      scene.removeAttribute("tabindex");
      scene.removeAttribute("role");
      scene.removeAttribute("aria-label");
    }
    scene.scrollTop = 0;
    /* On narrow screens, start at the first column instead of the empty left margin. */
    scene.scrollLeft = scrollable && layoutStacked() ? 1760 * 230 / 2080 : 0;
  }

  zoomBtn.addEventListener("click", function () {
    showMap(bay.getAttribute("data-zoomed") !== "true");
  });

  /* ---------- Focus / close ---------- */

  function setStackInert(on) {
    var stack = document.getElementById("depth-stack");
    if (stack && "inert" in HTMLElement.prototype) stack.inert = on;
  }

  function focus(from) {
    if (focused) return;
    focused = true;
    opener = from || document.activeElement;
    bay.setAttribute("data-focused", "true");
    if (stage) stage.setAttribute("data-exhibit-focused", "true");
    if (zLabel) zLabel.textContent = layoutStacked() ? "Z = 0.00" : "Z = 0.00 · FOCUSED";
    if (focusBtn) focusBtn.hidden = true;
    if (closeBtn) closeBtn.hidden = false;
    showMap(true);
    if (!layoutStacked()) setStackInert(true);
    var t = closeBtn || bay;
    try { t.focus({ preventScroll: true }); } catch (e) { t.focus(); }
    if (layoutStacked()) {
      try { bay.scrollIntoView({ behavior: "smooth", block: "start" }); } catch (e) { /* ignore */ }
    }
  }

  function close(opts) {
    opts = opts || {};
    if (!focused) return;
    focused = false;
    bay.removeAttribute("data-focused");
    if (stage) stage.removeAttribute("data-exhibit-focused");
    if (zLabel) zLabel.textContent = "Z = -1.20";
    if (focusBtn) focusBtn.hidden = false;
    if (closeBtn) closeBtn.hidden = true;
    setStackInert(false);
    showMap(false);
    if (opts.restoreFocus !== false && opener && typeof opener.focus === "function" && document.contains(opener)) {
      try { opener.focus({ preventScroll: true }); } catch (e) { opener.focus(); }
    }
    opener = null;
  }

  document.addEventListener("click", function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest("[data-exhibit-close]")) { e.preventDefault(); close(); return; }
    var f = t.closest("[data-exhibit-focus]");
    if (f) { e.preventDefault(); focus(f); return; }
    var nav = t.closest('a[data-nav="exhibit"]');
    if (nav && document.body.classList.contains("page-stage")) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      focus(nav);
      try { history.replaceState(null, "", location.pathname + location.search + "#exhibit"); } catch (err) { /* ignore */ }
      return;
    }
  });

  /* Clicking the bay frame (not on a control) focuses it. */
  bay.addEventListener("click", function (e) {
    if (focused) return;
    var t = e.target;
    if (t.closest && t.closest("button, a")) return;
    focus(focusBtn);
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && focused) {
      e.preventDefault();
      close();
    }
  });

  /* ---------- Status API ---------- */

  function setMonitorState(state) {
    if (!Object.prototype.hasOwnProperty.call(MONITOR_TEXT, state)) return false;
    if (monitorText) monitorText.textContent = MONITOR_TEXT[state];
    if (monitor) monitor.setAttribute("data-monitor", state);
    return true;
  }

  var resolveReady;
  var ready = new Promise(function (res) { resolveReady = res; });

  window.TZPExhibit = {
    ready: ready,
    updateNodeStatus: function () { return false; },
    getNodeStatus: function () { return null; },
    resetStatuses: function () {},
    setMonitorState: setMonitorState,
    focus: function () { focus(focusBtn); },
    close: close,
    isFocused: function () { return focused; }
  };

  setMonitorState("ready");

  /* Defer the initial hash focus until the other startup modules have run. */
  Promise.resolve().then(function () {
    resolveReady(true);
    if ((location.hash || "") === "#exhibit") focus(focusBtn);
  });
})();
