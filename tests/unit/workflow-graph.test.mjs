import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const jsonText = readFileSync(new URL("../../data/agent-workflow-v2.json", import.meta.url), "utf8");
const svgText = readFileSync(new URL("../../assets/agent-build-workflow-v2.svg", import.meta.url), "utf8");
const graph = JSON.parse(jsonText);

function assertPublic(text) {
  assert.doesNotMatch(text, /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i, "contains a UUID");
  assert.doesNotMatch(text, /\b(?:agent|bot)[ _-]?id\b|\bask-[a-z0-9]{4,}\b/i, "contains an internal agent identifier");
  assert.doesNotMatch(text, /HSK|汉语水平考试|linkedin|credly/i, "contains excluded text");
  assert.doesNotMatch(text, /[\w.+-]+@[\w-]+\.[\w.-]+/, "contains an email address");
}

function hasDetails(value) {
  if (!value || typeof value !== "object") return false;
  if (Object.prototype.hasOwnProperty.call(value, "details")) return true;
  return Object.values(value).some(hasDetails);
}

test("workflow data has 10 nodes and 24 valid edges on a 5 by 3 grid", () => {
  assert.equal(graph.nodes.length, 10);
  assert.equal(graph.edges.length, 24);
  const ids = new Set(graph.nodes.map((n) => n.id));
  assert.equal(ids.size, graph.nodes.length, "node ids are unique");
  assert.ok(ids.has("cloud"));
  for (const removed of ["codecloud", "qacloud"]) assert.equal(ids.has(removed), false, removed + " must be removed");
  const cells = new Set();
  for (const n of graph.nodes) {
    assert.equal(hasDetails(n), false, n.id + " must not contain details");
    for (const [key, max] of [["col", 4], ["row", 2]]) {
      assert.ok(Number.isInteger(n[key]) && n[key] >= 0 && n[key] <= max, n.id + " has invalid " + key);
    }
    const cell = n.col + "," + n.row;
    assert.equal(cells.has(cell), false, "overlapping grid cell " + cell);
    cells.add(cell);
  }
  for (const e of graph.edges) {
    assert.ok(ids.has(e.from), "unknown edge source " + e.from);
    assert.ok(ids.has(e.to), "unknown edge target " + e.to);
  }
});

test("workflow data contains no private or internal identifiers", () => {
  assert.equal(hasDetails(graph), false, "workflow data must not contain details");
  assertPublic(jsonText);
});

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

test("fallback SVG is valid and contains no active or external content", () => {
  const elements = parseSvg(svgText);
  assert.equal(elements[0].attrs.xmlns, "http://www.w3.org/2000/svg");
  for (const el of elements) {
    assert.notEqual(el.name.toLowerCase().replace(/^.*:/, ""), "script");
    for (const [name, value] of Object.entries(el.attrs)) {
      assert.doesNotMatch(name, /^on/i, "event handler " + name);
      if (name === "xmlns" || name.startsWith("xmlns:")) {
        assert.ok(["http://www.w3.org/2000/svg", "http://www.w3.org/1999/xlink"].includes(value));
        continue;
      }
      assert.doesNotMatch(value, /(?:https?:)?\/\//i, "external reference in " + name);
      if (/^(?:xlink:)?href$/i.test(name)) assert.match(value, /^#/);
    }
  }
  const withoutNamespaces = svgText.replace(/\sxmlns(?::[\w-]+)?\s*=\s*(?:"[^"]*"|'[^']*')/g, "");
  assert.doesNotMatch(withoutNamespaces, /<script\b|https?:\/\/|javascript:/i);
  assertPublic(svgText);
});
