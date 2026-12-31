// Proof that the localization guard of tests/support/lang-checks.mjs catches what it claims to catch and leaves alone what it claims to leave alone.
// A check nobody has seen fail is not a check: tests/fixtures/lang-guard/ holds a file written the wrong way round for each kind of user-facing text, and one written the right way round for each thing that only looks like text.
import { test } from "node:test";
import assert from "node:assert";
import { join } from "node:path";
import { ROOT } from "./support/lang-rules.mjs";
import { hardcodedText } from "./support/lang-checks.mjs";

const fixture = (name, kind) => ({ file: join(ROOT, "tests/fixtures/lang-guard", name), kind });

/** The findings of one fixture, as "[where] text" lines. */
const found = (name, kind) => hardcodedText([fixture(name, kind)]).map(hit => `[${hit.where}] ${hit.text}`);

test("guard: a macro that writes its own text is caught, text by text", () => {
  const hits = found("bad-macro.js", "script");
  const texts = hits.map(line => line.replace(/^\[[^\]]+\] /, ""));

  // A toast.
  assert.ok(texts.includes("Only the GM can run this."), `the notification is missed: ${hits.join(" | ")}`);
  assert.ok(texts.includes("Done."), `the short notification is missed: ${hits.join(" | ")}`);
  // A dialog title, and a button label of one word - the old two-word rule could not see "Apply".
  assert.ok(hits.includes("[title of a dialog] Mend the armour"), `the dialog title is missed: ${hits.join(" | ")}`);
  assert.ok(hits.includes("[label of a dialog] Apply"), `the one-word button label is missed: ${hits.join(" | ")}`);
  assert.ok(hits.includes("[label of a dialog] Cancel"), `the Cancel label is missed: ${hits.join(" | ")}`);
  // The body of the dialog, which runs over three lines.
  assert.ok(texts.some(text => text.startsWith("This fills in a missing original durability")), `the multiline dialog body is missed: ${hits.join(" | ")}`);
  // A label inside the markup of the dialog.
  assert.ok(texts.includes("Repair to full"), `the field label inside the dialog body is missed: ${hits.join(" | ")}`);
  // A chat card: its title and one of its lines.
  assert.ok(texts.includes("Armour mended"), `the chat card title is missed: ${hits.join(" | ")}`);
  assert.ok(texts.includes("Nothing was left broken."), `the chat card line is missed: ${hits.join(" | ")}`);
});

test("guard: a template that writes its own text is caught, in text and in the attributes a user reads", () => {
  const hits = found("bad-template.hbs", "hbs");

  assert.ok(hits.includes("[shown text] Carried burden"), `the heading is missed: ${hits.join(" | ")}`);
  assert.ok(hits.includes("[placeholder] Which people"), `the placeholder is missed: ${hits.join(" | ")}`);
  assert.ok(hits.includes("[alt] The portrait of the character"), `the alt text is missed: ${hits.join(" | ")}`);
  assert.ok(hits.includes("[title] Roll the mend rate"), `the title attribute is missed: ${hits.join(" | ")}`);
  assert.ok(hits.includes("[aria-label] Mend"), `the one-word aria-label is missed: ${hits.join(" | ")}`);
  // The visible text of an option, and the value of a submit button, which is what that button shows.
  assert.ok(hits.includes("[shown text] Left"), `the one-word option label is missed: ${hits.join(" | ")}`);
  assert.ok(hits.includes("[control value] Store it"), `the submit button value is missed: ${hits.join(" | ")}`);
  // A label written before a value that comes from the data.
  assert.ok(hits.includes("[shown text] Weight:"), `the label before a substitution is missed: ${hits.join(" | ")}`);
});

test("guard: an import or migration script is checked like any other, GM or not", () => {
  const hits = found("bad-import.js", "script");
  const texts = hits.map(line => line.replace(/^\[[^\]]+\] /, ""));
  assert.ok(texts.includes("Migrate boots: run this as the GM."), `the GM-only notification is missed: ${hits.join(" | ")}`);
  assert.ok(texts.some(text => text.startsWith("Migrate boots:") && text.includes("pieces checked")), `the final report toast is missed: ${hits.join(" | ")}`);
  // The console line of the same file must not be flagged.
  assert.ok(!texts.some(text => text.includes("candidates")), `a console diagnostic was flagged: ${hits.join(" | ")}`);
});

test("guard: what only looks like user-facing text is left alone", () => {
  assert.deepStrictEqual(found("good-macro.js", "script"), [], "a correctly localized macro must give no finding");
  assert.deepStrictEqual(found("good-template.hbs", "hbs"), [], "a correctly localized template must give no finding");
});
