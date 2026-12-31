// The picker of the potion dialogs (helpers/potion-dialog.mjs pickerHtml): the potion on top, the choices as rows; a greyed row cannot be clicked, and the row numbers match the choices, so a click picks the right one.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { pickerHtml } from "../module/helpers/potion-dialog.mjs";

const potion = { img: "potion.webp", name: "Nesmrtelník", kind: "potion", toxicity: 20 };
const picks = (html) => [...html.matchAll(/data-pick="(\d+)"/g)].map(match => Number(match[1]));

test("pickerHtml: the potion with its kind and toxicity on top, then the question and the rows", () => {
  const html = pickerHtml(potion, "Kdo ho dostane?", [{ choices: [{ img: "a.webp", name: "Na sebe", note: "Mara" }] }]);
  assert.match(html, /sm-pick-title">Nesmrtelník</);
  assert.match(html, /SCARMARK\.Potion\.kind\.potion/);
  assert.match(html, /SCARMARK\.Potion\.pick\.toxicity/);
  assert.match(html, /sm-pick-question">Kdo ho dostane\?</);
  assert.match(html, /sm-pick-note">Mara</);
});

test("pickerHtml: no toxicity chip for a potion without toxicity, no note for a row without one", () => {
  const html = pickerHtml({ ...potion, toxicity: 0 }, "?", [{ choices: [{ img: "a.webp", name: "A" }] }]);
  assert.doesNotMatch(html, /pick\.toxicity/);
  assert.doesNotMatch(html, /sm-pick-note/);
});

test("pickerHtml: a greyed row has no number and is disabled; the numbers of the others count every row, across groups", () => {
  const html = pickerHtml(potion, "?", [
    { label: "Group one", choices: [{ img: "a", name: "A" }, { img: "b", name: "B", disabled: true }] },
    { label: "Group two", choices: [{ img: "c", name: "C" }] }
  ]);
  assert.deepStrictEqual(picks(html), [0, 2]);
  assert.match(html, /is-disabled" disabled aria-disabled="true"/);
  assert.match(html, />Group one<\/h3>[\s\S]*>Group two<\/h3>/);
});

test("pickerHtml: names, notes and the question are escaped", () => {
  const html = pickerHtml({ ...potion, name: "<b>X</b>" }, "<i>?</i>", [{ choices: [{ img: "a\"b", name: "<script>", note: "&" }] }]);
  assert.doesNotMatch(html, /<script>|<b>X|<i>\?/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /src="a&quot;b"/);
});
