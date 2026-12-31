// Effects with a male and a female form of their name (since 1.4.0): which name a copy gets on its bearer, the update that gives it, and that the library still knows a copy in the female form (remove effect, Update from library).
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { REMOVE, femaleNameOf, libraryNameOf, nameForm, nameFormUpdate, effectsMatching, effectRefresh } from "../module/rules/index.mjs";

const blinded = (flags = {}) => ({ name: "je oslepen dýmem", flags: { scarmark: { femaleName: "je oslepena dýmem", ...flags } } });

test("femaleNameOf and libraryNameOf: the female form (blank when there is none) and the male name a copy remembers", () => {
  assert.strictEqual(femaleNameOf(blinded()), "je oslepena dýmem");
  assert.strictEqual(femaleNameOf({ name: "prchá" }), "");
  assert.strictEqual(libraryNameOf({ name: "je oslepena dýmem", flags: { scarmark: { maleName: "je oslepen dýmem" } } }), "je oslepen dýmem");
  assert.strictEqual(libraryNameOf({ name: "prchá" }), "prchá");
});

test("nameForm: a woman gets the female form and the male one is remembered; anybody else the male form back; one form only is left alone", () => {
  assert.deepStrictEqual(nameForm(blinded(), "female"), { name: "je oslepena dýmem", maleName: "je oslepen dýmem" });
  assert.strictEqual(nameForm(blinded(), "male"), null);
  assert.strictEqual(nameForm(blinded(), ""), null, "no gender: the male form, which it has");
  const onHer = { name: "je oslepena dýmem", flags: { scarmark: { femaleName: "je oslepena dýmem", maleName: "je oslepen dýmem" } } };
  assert.strictEqual(nameForm(onHer, "female"), null, "already right");
  assert.deepStrictEqual(nameForm(onHer, "male"), { name: "je oslepen dýmem", maleName: null });
  assert.strictEqual(nameForm({ name: "prchá" }, "female"), null);
});

test("nameFormUpdate: the dotted update, the remembered male name set or taken away", () => {
  assert.deepStrictEqual(nameFormUpdate(blinded(), "female"), { name: "je oslepena dýmem", "flags.scarmark.maleName": "je oslepen dýmem" });
  assert.deepStrictEqual(nameFormUpdate(blinded({ maleName: "je oslepen dýmem" }), "male"), { name: "je oslepen dýmem", "flags.scarmark.maleName": REMOVE });
  assert.strictEqual(nameFormUpdate(blinded(), "male"), null);
});

test("effectsMatching: a copy in the female form is taken off by the library name", () => {
  const effects = [{ id: "e1", name: "je oslepena dýmem", flags: { scarmark: { maleName: "je oslepen dýmem" } } }, { id: "e2", name: "prchá" }];
  assert.deepStrictEqual(effectsMatching(effects, { uuid: "", name: "je oslepen dýmem" }), ["e1"]);
});

test("effectRefresh: a copy in the female form keeps that form; a renamed parent renames both forms", () => {
  const parent = { ...blinded(), img: "i.svg" };
  const child = { name: "je oslepena dýmem", img: "i.svg", flags: { scarmark: { femaleName: "je oslepena dýmem", maleName: "je oslepen dýmem" } } };
  assert.deepStrictEqual(effectRefresh(child, parent), { status: "same" });
  const renamed = { name: "je oslepen kouřem", img: "i.svg", flags: { scarmark: { femaleName: "je oslepena kouřem" } } };
  assert.deepStrictEqual(effectRefresh(child, renamed).update, { name: "je oslepena kouřem", "flags.scarmark.maleName": "je oslepen kouřem", "flags.scarmark.femaleName": "je oslepena kouřem" });
  const onHim = { name: "je oslepen dýmem", img: "i.svg", flags: { scarmark: { femaleName: "je oslepena dýmem" } } };
  assert.deepStrictEqual(effectRefresh(onHim, parent), { status: "same" });
});
