// Names and text: foldAccents and slug (rules/names.mjs), stripHtml (rules/html.mjs).
import { test } from "node:test";
import assert from "node:assert";
import { foldAccents, slug } from "../module/rules/names.mjs";
import { stripHtml } from "../module/rules/html.mjs";

test("foldAccents: lower case without accents; a missing value is empty; spacing and punctuation stay", () => {
  assert.strictEqual(foldAccents("Štěstěna"), "stestena");
  assert.strictEqual(foldAccents("  ŠAVLE  Dlouhá "), "  savle  dlouha ");
  assert.strictEqual(foldAccents(undefined), "");
  assert.strictEqual(foldAccents(null), "");
  assert.strictEqual(foldAccents(42), "42");
});

test("slug: built on foldAccents, words joined by single dashes, no dash at the ends", () => {
  assert.strictEqual(slug("Close Combat"), "close-combat");
  assert.strictEqual(slug("  Šátek -- z hedvábí! "), "satek-z-hedvabi");
  assert.strictEqual(slug(undefined), "");
  assert.strictEqual(slug("---"), "");
});

test("stripHtml: one line by default, a tag leaves a space, entities decoded", () => {
  assert.strictEqual(stripHtml("<div class=\"a\">Hit&nbsp;for <b>5</b> &amp; more</div>\n<p>x</p>"), "Hit for 5 & more x");
  assert.strictEqual(stripHtml("a&lt;b&gt; &quot;q&quot;"), "a<b> \"q\"");
  assert.strictEqual(stripHtml("&amp;lt;"), "&lt;", "an entity is decoded once");
  assert.strictEqual(stripHtml(undefined), "");
});

test("stripHtml with blocks: line breaks stay, a tag leaves nothing behind", () => {
  assert.strictEqual(stripHtml("<p>One &amp; two</p><p>Three<br>four &lt;5&gt;</p>", { blocks: true }), "One & two\nThree\nfour <5>");
  assert.strictEqual(stripHtml("<p></p><p></p><p></p><p>x</p>", { blocks: true }), "x");
  assert.strictEqual(stripHtml("<b>a</b><i>b</i>", { blocks: true }), "ab");
  assert.strictEqual(stripHtml(null, { blocks: true }), "");
});
