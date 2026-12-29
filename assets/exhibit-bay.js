/* Exhibit Bay: hosted multi-agent workflow schematic in three micro-depth layers,
   focus/close behaviour, and the live-monitor-ready status API. */
(function () {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";
  var bay = document.getElementById("exhibit");
  if (!bay) return;

  var stage = document.querySelector(".stage");
  var scene = document.getElementById("exhibit-scene");
  var detail = document.getElementById("exhibit-detail");
  var zLabel = bay.querySelector("[data-exhibit-z]");
  var closeBtn = bay.querySelector("[data-exhibit-close]");
  var focusBtn = bay.querySelector(".exhibit-focus-btn");
  var monitor = bay.querySelector(".exhibit-monitor");
  var monitorText = bay.querySelector("[data-monitor-text]");
  var root = document.documentElement;

  var VB_W = 800, VB_H = 600;
  var NODE_W = 168, NODE_H = 68;
  var COL_X = [24, 216, 408, 600];
  var ROW_Y = [24, 180, 336, 492];

  var LABELS = {
    gd: ["Design", "SVG / Visuals"],
    curator: ["Curator", "Digest"],
    human: ["Human", "Owner"],
    pm: ["Project TZP", "Orchestrator"],
    planner: ["Planner", "Spec & Tasks"],
    code: ["Code", "Dispatcher"],
    procurement: ["Procurement", "Sources · Docs"],
    test: ["Test / QA", "Dispatcher"],
    ci: ["CI / CD", "Deploy"],
    codecloud: ["Cloud Agent", "Code · Unit · PR"],
    qacloud: ["Cloud Agent", "Black-Box E2E"]
  };
  var STATES = ["idle", "active", "waiting", "done"];
  var STATE_TEXT = { idle: "idle", active: "active", waiting: "waiting", done: "done" };
  var MONITOR_TEXT = { ready: "LIVE MONITOR READY", live: "LIVE MONITOR · LIVE", offline: "LIVE MONITOR · OFFLINE" };

  var nodesById = {};
  var nodeState = {};
  var nodeEls = {};   /* id -> { group, button, sr } */
  var focused = false;
  var opener = null;
  var layoutStacked = function () { return root.getAttribute("data-layout") !== "stage"; };

  function svg(tag, attrs) {
    var n = document.createElementNS(SVG_NS, tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }

  function safeColor(c) {
    return typeof c === "string" && /^#[0-9a-f]{3,8}$/i.test(c) ? c : "#7c8aa5";
  }

  /* ---------- Geometry ---------- */

  function rectOf(n) {
    var x = COL_X[Math.max(0, Math.min(COL_X.length - 1, Number(n.col) || 0))];
    var y = ROW_Y[Math.max(0, Math.min(ROW_Y.length - 1, Number(n.row) || 0))];
    return { x: x, y: y, w: NODE_W, h: NODE_H, cx: x + NODE_W / 2, cy: y + NODE_H / 2 };
  }

  function sidePoint(r, side, off) {
    switch (side) {
      case "left": return { x: r.x, y: r.cy + off, nx: -1, ny: 0 };
      case "right": return { x: r.x + r.w, y: r.cy + off, nx: 1, ny: 0 };
      case "top": return { x: r.cx + off, y: r.y, nx: 0, ny: -1 };
      default: return { x: r.cx + off, y: r.y + r.h, nx: 0, ny: 1 };
    }
  }

  function route(a, b) {
    var aH = a.nx !== 0, bH = b.nx !== 0;
    var pts = [a];
    if (aH && bH) {
      if (a.nx !== b.nx) {
        var mx = (a.x + b.x) / 2;
        pts.push({ x: mx, y: a.y }, { x: mx, y: b.y });
      } else {
        var ox = a.nx < 0 ? Math.min(a.x, b.x) - 22 : Math.max(a.x, b.x) + 22;
        pts.push({ x: ox, y: a.y }, { x: ox, y: b.y });
      }
    } else if (!aH && !bH) {
      if (a.ny !== b.ny) {
        var my = (a.y + b.y) / 2;
        pts.push({ x: a.x, y: my }, { x: b.x, y: my });
      } else {
        var oy = a.ny < 0 ? Math.min(a.y, b.y) - 22 : Math.max(a.y, b.y) + 22;
        pts.push({ x: a.x, y: oy }, { x: b.x, y: oy });
      }
    } else if (aH) {
      pts.push({ x: b.x, y: a.y });
    } else {
      pts.push({ x: a.x, y: b.y });
    }
    pts.push(b);
    return pts;
  }

  function segmentHits(p, q, r, pad) {
    pad = pad || 0;
    var l = r.x - pad, t = r.y - pad, rr = r.x + r.w + pad, bb = r.y + r.h + pad;
    if (p.x === q.x) return p.x > l && p.x < rr && Math.max(p.y, q.y) > t && Math.min(p.y, q.y) < bb;
    if (p.y === q.y) return p.y > t && p.y < bb && Math.max(p.x, q.x) > l && Math.min(p.x, q.x) < rr;
    return true;
  }

  function clearRoute(pts, from, to) {
    for (var i = 0; i < pts.length; i++) {
      if (pts[i].x < 0 || pts[i].x > VB_W || pts[i].y < 0 || pts[i].y > VB_H) return false;
      if (i === 0) continue;
      for (var id in nodesById) {
        if (id === from || id === to) continue;
        if (segmentHits(pts[i - 1], pts[i], nodesById[id]._rect, 0)) return false;
      }
    }
    return true;
  }

  function stubOf(p) {
    var d = p.nx !== 0 ? 12 : 20;
    return { x: clampView(p.x + p.nx * d, VB_W), y: clampView(p.y + p.ny * d, VB_H) };
  }
  function clampView(v, max) { return Math.max(6, Math.min(max - 6, v)); }

  function uniqueSorted(values) {
    var seen = {}, out = [];
    values.forEach(function (v) { if (!seen[v]) { seen[v] = true; out.push(v); } });
    return out.sort(function (a, b) { return a - b; });
  }

  /* Orthogonal detour through the gaps between nodes, used only when the direct elbow is blocked. */
  function detour(a, b, used) {
    var s = stubOf(a), e = stubOf(b);
    var xs = [6, 12, VB_W - 6, VB_W - 14, s.x, e.x];
    var ys = [8, 14, VB_H - 8, VB_H - 18, s.y, e.y];
    COL_X.forEach(function (x, i) {
      xs.push(x + NODE_W / 2 - 36, x + NODE_W / 2 + 36);
      if (i < COL_X.length - 1) xs.push(x + NODE_W + 8, x + NODE_W + 16);
    });
    ROW_Y.forEach(function (y, i) {
      ys.push(y + NODE_H / 2);
      if (i < ROW_Y.length - 1) {
        var mid = (y + NODE_H + ROW_Y[i + 1]) / 2;
        ys.push(mid - 24, mid, mid + 24);
      }
    });
    xs = uniqueSorted(xs); ys = uniqueSorted(ys);
    var W = xs.length, H = ys.length;
    var start = ys.indexOf(s.y) * W + xs.indexOf(s.x);
    var end = ys.indexOf(e.y) * W + xs.indexOf(e.x);
    var dist = {}, prev = {}, done = {};
    var heap = [];
    function push(item) {
      heap.push(item);
      var i = heap.length - 1;
      while (i > 0) {
        var p = (i - 1) >> 1;
        if (heap[p].cost <= heap[i].cost) break;
        var t = heap[p]; heap[p] = heap[i]; heap[i] = t; i = p;
      }
    }
    function pop() {
      var top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        var i = 0;
        for (;;) {
          var l = i * 2 + 1, r = l + 1, m = i;
          if (l < heap.length && heap[l].cost < heap[m].cost) m = l;
          if (r < heap.length && heap[r].cost < heap[m].cost) m = r;
          if (m === i) break;
          var t = heap[m]; heap[m] = heap[i]; heap[i] = t; i = m;
        }
      }
      return top;
    }
    var initialDir = a.nx !== 0 ? 1 : 2;
    var firstKey = start * 3 + initialDir;
    dist[firstKey] = 0;
    push({ key: firstKey, cost: 0 });
    var finalKey = null;
    while (heap.length) {
      var cur = pop();
      if (done[cur.key]) continue;
      done[cur.key] = true;
      var cell = Math.floor(cur.key / 3), dir = cur.key % 3;
      if (cell === end) { finalKey = cur.key; break; }
      var xi = cell % W, yi = Math.floor(cell / W);
      var pnt = { x: xs[xi], y: ys[yi] };
      var next = [[xi - 1, yi, 1], [xi + 1, yi, 1], [xi, yi - 1, 2], [xi, yi + 1, 2]];
      for (var k = 0; k < next.length; k++) {
        var nx = next[k][0], ny = next[k][1], nd = next[k][2];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        var q = { x: xs[nx], y: ys[ny] };
        var blocked = false;
        for (var id in nodesById) {
          if (segmentHits(pnt, q, nodesById[id]._rect, 3)) { blocked = true; break; }
        }
        if (blocked) continue;
        var len = Math.abs(q.x - pnt.x) + Math.abs(q.y - pnt.y);
        var penalty = 0;
        for (var u = 0; u < used.length; u++) {
          var u0 = used[u][0], u1 = used[u][1];
          if (nd === 1 && u0.y === u1.y && pnt.y === u0.y) {
            if (Math.min(Math.max(pnt.x, q.x), Math.max(u0.x, u1.x)) > Math.max(Math.min(pnt.x, q.x), Math.min(u0.x, u1.x))) penalty += len * 0.8;
          } else if (nd === 2 && u0.x === u1.x && pnt.x === u0.x) {
            if (Math.min(Math.max(pnt.y, q.y), Math.max(u0.y, u1.y)) > Math.max(Math.min(pnt.y, q.y), Math.min(u0.y, u1.y))) penalty += len * 0.8;
          }
        }
        var nk = (ny * W + nx) * 3 + nd;
        var cost = cur.cost + len + penalty + (dir !== nd ? 35 : 0);
        if (dist[nk] === undefined || cost < dist[nk]) {
          dist[nk] = cost; prev[nk] = cur.key;
          push({ key: nk, cost: cost });
        }
      }
    }
    if (finalKey === null) return route(a, b);
    var cells = [];
    for (var c = finalKey; c !== undefined; c = prev[c]) {
      var cc = Math.floor(c / 3);
      cells.push({ x: xs[cc % W], y: ys[Math.floor(cc / W)] });
    }
    cells.reverse();
    var all = [a].concat(cells, [b]);
    var out = [];
    all.forEach(function (p) {
      var n = out.length;
      if (n && out[n - 1].x === p.x && out[n - 1].y === p.y) return;
      if (n >= 2) {
        var u = out[n - 2], v = out[n - 1];
        if ((u.x === v.x && v.x === p.x) || (u.y === v.y && v.y === p.y)) out[n - 1] = p;
        else out.push(p);
      } else out.push(p);
    });
    return out;
  }

  function pathFrom(pts) {
    return pts.map(function (p, i) { return (i ? "L" : "M") + p.x.toFixed(1) + " " + p.y.toFixed(1); }).join(" ");
  }

  function midOf(pts) {
    /* midpoint along the longest segment */
    var best = 0, bestLen = -1;
    for (var i = 0; i < pts.length - 1; i++) {
      var len = Math.abs(pts[i + 1].x - pts[i].x) + Math.abs(pts[i + 1].y - pts[i].y);
      if (len > bestLen) { bestLen = len; best = i; }
    }
    return { x: (pts[best].x + pts[best + 1].x) / 2, y: (pts[best].y + pts[best + 1].y) / 2 };
  }

  /* ---------- Rendering ---------- */

  function render(data) {
    var nodes = Array.isArray(data && data.nodes) ? data.nodes.filter(function (n) { return n && typeof n.id === "string"; }) : [];
    var edges = Array.isArray(data && data.edges) ? data.edges : [];
    if (!nodes.length) throw new Error("No nodes");

    nodesById = {};
    nodes.forEach(function (n) { nodesById[n.id] = n; n._rect = rectOf(n); });

    var world = document.createElement("div");
    world.className = "exhibit-world";

    /* Layer 1: dot grid (Z -0.35) */
    var dotsLayer = document.createElement("div");
    dotsLayer.className = "exhibit-layer layer-dots";
    dotsLayer.setAttribute("aria-hidden", "true");
    var dotsSvg = svg("svg", { viewBox: "0 0 " + VB_W + " " + VB_H, focusable: "false" });
    var defs = svg("defs");
    var pattern = svg("pattern", { id: "exhibit-dots", width: 24, height: 24, patternUnits: "userSpaceOnUse" });
    pattern.appendChild(svg("circle", { cx: 2, cy: 2, r: 1.2, fill: "#1e263a" }));
    defs.appendChild(pattern);
    dotsSvg.append(defs, svg("rect", { x: 0, y: 0, width: VB_W, height: VB_H, fill: "url(#exhibit-dots)" }));
    dotsLayer.appendChild(dotsSvg);

    /* Layer 2: traces (Z -0.15) */
    var tracesLayer = document.createElement("div");
    tracesLayer.className = "exhibit-layer layer-traces";
    tracesLayer.setAttribute("aria-hidden", "true");
    var tracesSvg = svg("svg", { viewBox: "0 0 " + VB_W + " " + VB_H, focusable: "false" });
    var pairCount = {};
    var drawn = 0;
    edges.forEach(function (e) {
      if (!e || !nodesById[e.from] || !nodesById[e.to]) return;
      var key = [e.from, e.to].sort().join("|");
      var idx = pairCount[key] || 0;
      pairCount[key] = idx + 1;
      e._pairIndex = idx;
      e._pairKey = key;
    });
    var validEdges = edges.filter(function (e) { return e && nodesById[e.from] && nodesById[e.to]; });
    var routed = validEdges.map(function (e) {
      var total = pairCount[e._pairKey];
      var off = 0;
      /* Keep the offset direction consistent for both directions of a pair. */
      if (total > 1) {
        var first = e.from < e.to;
        off = (e._pairIndex === 0) === first ? -9 : 9;
      }
      var a = sidePoint(nodesById[e.from]._rect, e.fromSide || "right", off);
      var b = sidePoint(nodesById[e.to]._rect, e.toSide || "left", off);
      return { a: a, b: b, pts: route(a, b), direct: false };
    });
    var usedSegments = [];
    function remember(pts) {
      for (var i = 1; i < pts.length; i++) usedSegments.push([pts[i - 1], pts[i]]);
    }
    routed.forEach(function (r, i) {
      r.direct = clearRoute(r.pts, validEdges[i].from, validEdges[i].to);
      if (r.direct) remember(r.pts);
    });
    routed.forEach(function (r, i) {
      if (!r.direct) { r.pts = detour(r.a, r.b, usedSegments); remember(r.pts); }
    });

    function overlapBox(a, b) {
      return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    }
    var placedLabels = [];
    function placeLabel(pts, label) {
      var candidates = [];
      for (var i = 1; i < pts.length; i++) {
        var p = pts[i - 1], q = pts[i];
        var len = Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
        if (!len) continue;
        [0.5, 0.35, 0.65, 0.2, 0.8, 0.1, 0.9].forEach(function (t) {
          var x = p.x + (q.x - p.x) * t, y = p.y + (q.y - p.y) * t;
          candidates.push({ x: x, y: y - 5, score: -len + Math.abs(t - 0.5) * 80 });
          candidates.push({ x: x, y: y + 14, score: -len + Math.abs(t - 0.5) * 80 + 30 });
          if (p.y === q.y) {
            [22, 38, 54, 70].forEach(function (dy) {
              candidates.push({ x: x, y: y - dy, score: -len + Math.abs(t - 0.5) * 80 + dy * 2 });
              candidates.push({ x: x, y: y + dy + 9, score: -len + Math.abs(t - 0.5) * 80 + dy * 2 + 2 });
            });
          }
          if (p.x === q.x) {
            var lw = label.length * 6.9;
            candidates.push({ x: x + lw / 2 + 4, y: y + 3, score: -len * 0.5 + Math.abs(t - 0.5) * 80 + 40 });
            candidates.push({ x: x - lw / 2 - 4, y: y + 3, score: -len * 0.5 + Math.abs(t - 0.5) * 80 + 40 });
          }
        });
      }
      var best = null, bestScore = Infinity;
      function consider(c) {
        var w = label.length * 6.9;
        var x = Math.max(w / 2 + 3, Math.min(VB_W - w / 2 - 3, c.x));
        var y = Math.max(13, Math.min(VB_H - 5, c.y));
        var box = { x: x - w / 2 - 2, y: y - 12, w: w + 4, h: 16 };
        var score = c.score + Math.abs(x - c.x) * 2;
        for (var id in nodesById) if (overlapBox(box, nodesById[id]._rect)) score += 10000;
        placedLabels.forEach(function (o) { if (overlapBox(box, o)) score += 10000; });
        if (score < bestScore) { bestScore = score; best = { x: x, y: y, box: box }; }
      }
      candidates.forEach(consider);
      if (bestScore >= 10000) {
        candidates.forEach(function (c) {
          [-96, -64, -32, 32, 64, 96].forEach(function (dx) {
            [-16, 0, 16].forEach(function (dy) {
              consider({ x: c.x + dx, y: c.y + dy, score: c.score + Math.abs(dx) * 3 + Math.abs(dy) * 3 });
            });
          });
        });
      }
      if (!best) return midOf(pts);
      placedLabels.push(best.box);
      return best;
    }

    /* Place longer labels first, while there is still room for them. */
    var labelPositions = {};
    validEdges.map(function (e, i) { return i; }).sort(function (i, j) {
      var a = typeof validEdges[i].label === "string" ? validEdges[i].label.length : 0;
      var b = typeof validEdges[j].label === "string" ? validEdges[j].label.length : 0;
      return b - a;
    }).forEach(function (i) {
      var e = validEdges[i];
      if (typeof e.label === "string" && e.label) labelPositions[i] = placeLabel(routed[i].pts, e.label);
    });

    validEdges.forEach(function (e, edgeIndex) {
      var pts = routed[edgeIndex].pts;

      var color = safeColor(e.color);
      var base = svg("path", { d: pathFrom(pts), stroke: color, "class": "wf-trace" + (e.dashed ? " wf-dashed" : ""), "data-edge": e.from + ">" + e.to });
      base.setAttribute("opacity", e.dashed ? "0.7" : "0.55");
      tracesSvg.appendChild(base);
      if (!e.dashed) {
        var flow = svg("path", { d: pathFrom(pts), stroke: color, "class": "wf-trace wf-flow" });
        tracesSvg.appendChild(flow);
      }
      if (typeof e.label === "string" && e.label) {
        var m = labelPositions[edgeIndex];
        var t = svg("text", { x: m.x.toFixed(1), y: m.y.toFixed(1), "text-anchor": "middle", "class": "wf-edge-label" });
        t.textContent = e.label;
        tracesSvg.appendChild(t);
      }
      drawn++;
    });
    tracesLayer.appendChild(tracesSvg);

    /* Layer 3: nodes (Z 0.0) + HTML buttons for accessibility */
    var nodesLayer = document.createElement("div");
    nodesLayer.className = "exhibit-layer layer-nodes exhibit-node-layer";
    var nodesSvg = svg("svg", { viewBox: "0 0 " + VB_W + " " + VB_H, role: "group", "aria-label": "Multi-agent build pipeline schematic", focusable: "false" });
    nodeEls = {};
    nodes.forEach(function (n) {
      var r = n._rect;
      var labels = LABELS[n.id] || [n.title || n.id, n.subtitle || ""];
      var g = svg("g", { "class": "wf-node-group", "data-node": n.id, "data-state": "idle" });
      g.appendChild(svg("rect", { x: r.x, y: r.y, width: r.w, height: r.h, rx: 8, "class": "wf-node" + (n.highlight ? " wf-node-hi" : "") }));
      g.appendChild(svg("rect", { x: r.x + 12, y: r.y + 14, width: 10, height: 10, rx: 2, fill: safeColor(n.color), opacity: "0.9" }));
      var label = svg("text", { x: r.x + 30, y: r.y + 24, "class": "wf-label" });
      label.textContent = labels[0];
      var sub = svg("text", { x: r.x + 12, y: r.y + 52, "class": "wf-sub" });
      sub.textContent = labels[1];
      var pip = svg("circle", { cx: r.x + r.w - 14, cy: r.y + 19, r: 3, "class": "wf-pip" });
      g.append(label, sub, pip);
      nodesSvg.appendChild(g);

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "exhibit-node-btn";
      btn.setAttribute("data-node", n.id);
      btn.style.setProperty("left", (r.x / VB_W * 100) + "%");
      btn.style.setProperty("top", (r.y / VB_H * 100) + "%");
      btn.style.setProperty("width", (r.w / VB_W * 100) + "%");
      btn.style.setProperty("height", (r.h / VB_H * 100) + "%");
      var sr = document.createElement("span");
      sr.className = "visually-hidden";
      btn.appendChild(sr);
      nodesLayer.appendChild(btn);
      nodeState[n.id] = "idle";
      nodeEls[n.id] = { group: g, button: btn, sr: sr, labels: labels, category: typeof n.category === "string" ? n.category : "" };
      updateSr(n.id);
    });
    nodesLayer.appendChild(nodesSvg);
    /* buttons are appended after the svg so they sit above it for pointer events */

    world.append(dotsLayer, tracesLayer, nodesLayer);
    scene.replaceChildren(world);
    world.setAttribute("data-nodes", String(nodes.length));
    world.setAttribute("data-edges", String(drawn));
  }

  function updateSr(id) {
    var el = nodeEls[id];
    if (!el) return;
    el.sr.textContent = el.labels[0] + ", " + el.labels[1] + (el.category ? ", " + el.category : "") + ", status " + STATE_TEXT[nodeState[id]];
  }

  function unavailable() {
    var fallback = scene.querySelector(".exhibit-fallback");
    if (fallback) return; /* keep static SVG fallback */
    var p = document.createElement("p");
    p.className = "exhibit-unavailable";
    p.textContent = "Schematic unavailable.";
    scene.replaceChildren(p);
  }

  /* ---------- Detail card ---------- */

  function showDetail(id) {
    var el = nodeEls[id];
    if (!detail || !el) return;
    var strong = document.createElement("strong");
    strong.textContent = el.labels[0];
    var sub = document.createElement("span");
    sub.textContent = el.labels[1];
    var cat = document.createElement("span");
    cat.className = "detail-cat";
    cat.textContent = el.category;
    detail.replaceChildren(strong, sub, cat);
    detail.hidden = false;
    var br = el.button.getBoundingClientRect();
    var pr = bay.getBoundingClientRect();
    var left = br.left - pr.left;
    var top = br.bottom - pr.top + 6;
    if (left + 200 > pr.width) left = Math.max(4, pr.width - 204);
    detail.style.setProperty("left", left + "px");
    detail.style.setProperty("top", top + "px");
  }

  function hideDetail() {
    if (detail) detail.hidden = true;
  }

  bay.addEventListener("mouseover", function (e) {
    var b = e.target.closest && e.target.closest(".exhibit-node-btn");
    if (b) showDetail(b.getAttribute("data-node"));
  });
  bay.addEventListener("mouseout", function (e) {
    var b = e.target.closest && e.target.closest(".exhibit-node-btn");
    if (b) hideDetail();
  });
  bay.addEventListener("focusin", function (e) {
    var b = e.target.closest && e.target.closest(".exhibit-node-btn");
    if (b) showDetail(b.getAttribute("data-node"));
  });
  bay.addEventListener("focusout", function (e) {
    var b = e.target.closest && e.target.closest(".exhibit-node-btn");
    if (b) hideDetail();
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
    hideDetail();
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
    if (!focused || layoutStacked()) return;
    if (t.closest(".exhibit-node-btn")) return;
    if (bay.contains(t) && !t.closest("button, a")) { return; }
  });

  /* Clicking the bay frame (not on a node or control) focuses it. */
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

  function updateNodeStatus(nodeId, state) {
    if (typeof nodeId !== "string" || !nodeEls[nodeId]) return false;
    if (STATES.indexOf(state) === -1) return false;
    nodeState[nodeId] = state;
    nodeEls[nodeId].group.setAttribute("data-state", state);
    updateSr(nodeId);
    try {
      document.dispatchEvent(new CustomEvent("tzp:exhibit-status", { detail: { nodeId: nodeId, state: state } }));
    } catch (e) { /* ignore */ }
    return true;
  }

  function getNodeStatus(nodeId) {
    return Object.prototype.hasOwnProperty.call(nodeState, nodeId) ? nodeState[nodeId] : null;
  }

  function resetStatuses() {
    Object.keys(nodeEls).forEach(function (id) { updateNodeStatus(id, "idle"); });
  }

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
    updateNodeStatus: updateNodeStatus,
    getNodeStatus: getNodeStatus,
    resetStatuses: resetStatuses,
    setMonitorState: setMonitorState,
    focus: function () { focus(focusBtn); },
    close: close,
    isFocused: function () { return focused; }
  };

  setMonitorState("ready");

  fetch("data/agent-workflow-v2.json", { cache: "no-cache", credentials: "omit" }).then(function (res) {
    if (!res.ok) throw new Error("HTTP " + res.status);
    return res.json();
  }).then(function (data) {
    render(data);
  }, function (err) {
    if (window.console && console.debug) console.debug("Exhibit schematic unavailable.", err && err.message);
    unavailable();
  }).then(function () {
    resolveReady(true);
    if ((location.hash || "") === "#exhibit") focus(focusBtn);
  }, function (err) {
    if (window.console && console.debug) console.debug("Exhibit render failed.", err && err.message);
    unavailable();
    resolveReady(false);
  });
})();
