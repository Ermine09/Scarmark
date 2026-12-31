// The lists of the Combat, Esoterics and Armor tabs lay their cells on a CSS grid whose tracks are written apart from the template (css/actor/lists.css, --sm-cols). Nothing but the eye notices a header cell more than a track, or a folding column whose track does not shrink, so this test renders the real sheet and counts.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { renderAll } from "./render/snapshots.mjs";

const LISTS = ["melee", "missile", "invocation", "psionic", "armor-list", "injury"];
const VOID = new Set(["img", "input", "br", "hr", "meta", "link"]);

/** The direct children of the element that opens at `start` in `html` (class attribute of each child), and the index where the element ends. */
function childrenOf(html, start) {
  const tag = /<(\/?)([a-zA-Z0-9-]+)([^>]*?)(\/?)>/g;
  tag.lastIndex = start;
  const kids = [];
  let depth = 0;
  for (let m = tag.exec(html); m; m = tag.exec(html)) {
    const [, closing, name, attrs, selfClosing] = m;
    const isVoid = VOID.has(name) || selfClosing;
    if (closing) depth--;
    else {
      if (depth === 1) kids.push(/class="([^"]*)"/.exec(attrs)?.[1] ?? "");
      if (!isVoid) depth++;
    }
    if (depth === 0) return { kids, end: tag.lastIndex };
  }
  throw new Error("unclosed element");
}

/** The classes of the cells of the header and of the first row of every list `name` on the sheet. */
function listsIn(html, name) {
  const found = [];
  const open = new RegExp(`<div class="gear-section [^"]*gear-section--${name}[ "][^>]*>`, "g");
  for (let m = open.exec(html); m; m = open.exec(html)) {
    const header = html.indexOf('<div class="gear-section-header"', m.index);
    const row = html.indexOf('<li class="gear-entry', m.index);
    found.push({
      header: childrenOf(html, header).kids,
      row: row === -1 ? null : childrenOf(html, row).kids,
    });
  }
  return found;
}

/** The tracks of the --sm-cols of `.gear-section--name`, one string per track (repeat(n, x) is n of them). */
function tracksOf(css, name) {
  const rule = new RegExp(`\\.scarmark \\.gear-section--${name}\\s*\\{[^}]*--sm-cols:\\s*([^;]+);`).exec(css);
  assert.ok(rule, `${name}: no --sm-cols in css/actor/lists.css`);
  const tracks = [];
  let depth = 0;
  let cur = "";
  for (const ch of `${rule[1].trim()} `) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === " " && depth === 0) {
      if (cur) tracks.push(cur);
      cur = "";
    } else cur += ch;
  }
  return tracks.flatMap((t) => {
    const rep = /^repeat\((\d+),\s*(.*)\)$/.exec(t);
    return rep ? Array(Number(rep[1])).fill(rep[2]) : [t];
  });
}

const css = fs.readFileSync(new URL("../css/actor/lists.css", import.meta.url), "utf8");
const sheet = (await renderAll()).get("character-full.html");

for (const name of LISTS) {
  test(`list ${name}: a header cell, a row cell and a track for every column`, () => {
    const lists = listsIn(sheet, name);
    assert.ok(lists.length > 0, `no ${name} list on the character sheet`);
    const tracks = tracksOf(css, name);
    for (const { header, row } of lists) {
      assert.equal(header.length, tracks.length, `${name}: header cells vs tracks`);
      if (row) assert.equal(row.length, tracks.length, `${name}: row cells vs tracks`);
    }
  });

  test(`list ${name}: a folding cell sits in a track that folds with it`, () => {
    const tracks = tracksOf(css, name);
    for (const { header, row } of listsIn(sheet, name)) {
      for (const cells of [header, row].filter(Boolean)) {
        cells.forEach((cls, i) => {
          for (const fold of ["w2", "w3"]) {
            const folds = cls.split(" ").includes(`fold-${fold[1]}`);
            assert.equal(tracks[i].includes(`--sm-${fold}`), folds, `${name}: column ${i + 1} (${cls}) and its track ${tracks[i]}`);
          }
        });
      }
    }
  });
}
