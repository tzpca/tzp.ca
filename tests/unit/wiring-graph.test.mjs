import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const url = (path) => new URL("../../" + path, import.meta.url);
const read = (path) => readFileSync(url(path), "utf8");
const svgText = read("assets/agent-config-wiring.svg");

function listFiles(dir) {
  return readdirSync(url(dir), { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? listFiles(dir + entry.name + "/") : [dir + entry.name]
  );
}

const join = (...parts) => parts.join("-");

function parseSvg(text) {
  const tokens = text.replace(/^\s*<\?xml[^?]*\?>/, "").match(/<!--[\s\S]*?-->|<[^>]*>|[^<]+/g) || [];
  const stack = [];
  const elements = [];
  let roots = 0;
  const tagRe = /^<\/?([A-Za-z_][\w:.-]*)((?:\s+[A-Za-z_][\w:.-]*\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>$/;
  const attrRe = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  for (const token of tokens) {
    if (token.startsWith("<!--")) continue;
    if (!token.startsWith("<")) {
      if (!stack.length) assert.equal(token.trim(), "", "text outside root element");
      continue;
    }
    const m = tagRe.exec(token);
    assert.ok(m, "malformed SVG tag: " + token.slice(0, 120));
    if (token.startsWith("</")) {
      assert.equal(stack.pop(), m[1], "mismatched closing tag " + m[1]);
      continue;
    }
    if (!stack.length) roots++;
    const attrs = {};
    for (const a of m[2].matchAll(attrRe)) {
      assert.equal(Object.prototype.hasOwnProperty.call(attrs, a[1]), false, "duplicate attribute " + a[1]);
      attrs[a[1]] = a[2] ?? a[3];
    }
    elements.push({ name: m[1], attrs });
    if (!m[3]) stack.push(m[1]);
  }
  assert.equal(stack.length, 0, "unclosed SVG elements");
  assert.equal(roots, 1, "SVG has one root element");
  assert.equal(elements[0].name, "svg");
  return elements;
}

test("AC-1: wiring SVG is valid, complete and contains no active or private content", () => {
  const elements = parseSvg(svgText);
  const root = elements[0].attrs;
  assert.equal(root.xmlns, "http://www.w3.org/2000/svg");
  assert.equal(root.viewBox, "0 0 2080 1836");
  assert.equal(root.width, "2080");
  assert.equal(root.height, "1836");
  assert.equal(elements.filter((e) => e.name === "g" && e.attrs.class === "node").length, 32);

  const edges = elements.filter((e) => e.name === "path" && /^edge(?: |$)/.test(e.attrs.class || ""));
  assert.equal(edges.length, 79);
  const counts = {};
  for (const e of edges) {
    const kind = e.attrs.class.split(/\s+/)[1];
    counts[kind] = (counts[kind] || 0) + 1;
  }
  assert.deepEqual(counts, { ref: 43, comm: 22, behavior: 8, default_skill: 6 });

  for (const el of elements) {
    assert.ok(!["script", "foreignobject"].includes(el.name.toLowerCase().replace(/^.*:/, "")), "unexpected element " + el.name);
    for (const [name, value] of Object.entries(el.attrs)) {
      assert.doesNotMatch(name, /^on/i, "event handler " + name);
      if (name === "xmlns") continue;
      assert.doesNotMatch(value, /(?:https?:)?\/\//i, "external reference in " + name);
      if (/^(?:xlink:)?href$/i.test(name)) assert.match(value, /^#/);
    }
  }

  const withoutNamespaces = svgText.replace(/\sxmlns(?::[\w-]+)?\s*=\s*(?:"[^"]*"|'[^']*')/g, "");
  assert.doesNotMatch(withoutNamespaces, /<script\b|https?:\/\/|javascript:/i);
  assert.doesNotMatch(svgText, /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i, "contains a UUID");
  assert.doesNotMatch(svgText, /\b(?:agent|bot)[ _-]?id\b|\bask-[a-z0-9]{4,}\b/i, "contains an internal agent identifier");
  assert.doesNotMatch(svgText, /hsk|汉语水平考试|linkedin|credly/i, "contains excluded text");
  assert.doesNotMatch(svgText, /[\w.+-]+@[\w-]+\.[\w.-]+|mailto:|tel:/i, "contains contact information");
  assert.doesNotMatch(svgText, /\/workspace\/|\/home\/|\/Users\//, "contains a local filesystem path");
  assert.match(svgText, />project-chinese-lessons</);
  assert.match(svgText, />chinese-practice-lessons</);
});

test("AC-2: replaced exhibit files and references are removed", () => {
  const data = join("agent", "workflow", "v2");
  const svg = join("agent", "build", "workflow", "v2");
  const oldTest = "workflow-" + "graph.test";
  for (const path of ["data/" + data + ".json", "assets/" + svg + ".svg", "tests/unit/" + oldTest + ".mjs"]) {
    assert.equal(existsSync(url(path)), false, path + " should be deleted");
  }
  const obsolete = new RegExp([
    data, svg, oldTest.replace(".", "\\."),
    "10" + "[ -]nodes?", "24" + "[ -]edges?",
    ["multi-agent build", "pipeline schematic"].join(" "),
    ["DEPTH", "LAYERS: NODES"].join(" ")
  ].join("|"), "i");
  const files = ["index.html", "assets/exhibit-bay.js", "assets/styles.css", "DESIGN.md", "AGENTS.md", "README.md", ...listFiles("tests/")];
  for (const path of files) {
    assert.doesNotMatch(read(path), obsolete, path + " refers to the replaced exhibit");
  }
});

test("AC-3: exhibit module is valid, uses pure DOM APIs and keeps its public API", () => {
  execFileSync(process.execPath, ["--check", fileURLToPath(url("assets/exhibit-bay.js"))]);
  const js = read("assets/exhibit-bay.js");
  for (const forbidden of ["inner" + "HTML", "outer" + "HTML", "insertAdjacent" + "HTML", "document." + "write"]) {
    assert.equal(js.includes(forbidden), false, "forbidden API " + forbidden);
  }
  assert.doesNotMatch(js, /fetch\s*\(|data\//);
  assert.match(js, /window\.TZPExhibit\s*=/);
  const api = js.slice(js.indexOf("window.TZPExhibit"));
  for (const key of ["ready", "focus", "close", "isFocused", "setMonitorState"]) {
    assert.match(api, new RegExp("^\\s*" + key + "\\s*[,:]", "m"), "missing API " + key);
  }

  const html = read("index.html");
  assert.match(html, /<script type="module" src="assets\/exhibit-bay\.js"><\/script>/);
  const img = html.match(/<img class="exhibit-fallback"[^>]*>/)?.[0] || "";
  assert.match(img, /src="assets\/agent-config-wiring\.svg"/);
  assert.match(img, /alt="Repo-derived agent-config wiring map"/);
  assert.match(img, /width="2080" height="1836"/);
  assert.ok(html.includes("EXHIBIT 04 · AGENT-CONFIG WIRING"));
  assert.ok(html.includes("HOSTED SCHEMATIC · REPO-DERIVED WIRING MAP (3f75f69)"));
  assert.ok(html.includes("An Exhibit Bay hosting the repo-derived agent-config wiring map."));
});

test("AC-6: documentation describes the wiring map and unit-test command", () => {
  for (const path of ["DESIGN.md", "AGENTS.md", "README.md", "tests/README.md"]) {
    const text = read(path);
    assert.ok(text.includes("Exhibit Bay"), path + " should mention the Exhibit Bay");
    assert.ok(text.includes("assets/agent-config-wiring.svg"), path + " should mention the wiring SVG");
    assert.ok(text.includes("node --test tests/unit/wiring-graph.test.mjs"), path + " should give the unit-test command");
  }
});
