/**
 * The static localization checks tests/lang.test.mjs runs over the source.
 *
 * 1. hardcodedText(): text a user reads that was written in the code instead of lang/en.json.
 * 2. formatCallProblems(): a format call whose data do not match the {placeholders} of its key.
 * 3. dynamicFormatCalls(): the format calls check 2 cannot read statically, listed so they are reviewed by hand instead of passing silently.
 *
 * Both parsers are declared devDependencies: espree for JavaScript (it is eslint's own parser) and handlebars for the templates, the same one the system renders with.
 * Parsing rather than searching is what lets the check flag a single-word label such as "Apply": the decision is made by WHERE the string sits (a dialog button, an attribute a screen reader reads), not by how many words it has.
 */

import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import * as espree from "espree";
import Handlebars from "handlebars";
import { ROOT, flatten, langFile, files } from "./lang-rules.mjs";

/* -------------------------------------------- */
/*  What is scanned                             */
/* -------------------------------------------- */

/**
 * Every file whose user-facing text must come from a lang key: the system itself and the world macros that are run while playing.
 * scripts/imports/ is left out as a directory. It holds the one-shot wound migration, which reports to the console and is not part of normal play (the owner set that scope on 2026-11-26). docs/archive/LOCALIZATION-AUDIT.md carries the reasoning.
 * Inside what is scanned, no individual file is skipped: a string that must stay English is named in ALLOWED below, with its reason.
 */
export function scannedFiles() {
  return [
    ...files(join(ROOT, "templates"), [".hbs"]).map(file => ({ file, kind: "hbs" })),
    ...files(join(ROOT, "module"), [".mjs"]).map(file => ({ file, kind: "module" })),
    ...files(join(ROOT, "scripts/macros"), [".js"])
      .filter(file => !DEV_TOOLS.has(file.replaceAll("\\", "/").split("/").pop()))
      .map(file => ({ file, kind: "script" }))
  ];
}

/** Developer tools: their text talks about the code and is not read while playing, so it stays English. */
const DEV_TOOLS = new Set(["diagnose-double-click.js"]);

const shortPath = (file) => relative(ROOT, file).replaceAll("\\", "/");

/* -------------------------------------------- */
/*  What counts as text a user reads            */
/* -------------------------------------------- */

/** A lang key, not a text. */
const isLangKey = (text) => /^(?:SCARMARK|TYPES)\.[A-Za-z]/.test(text.trim());

/** At least one word of two letters, once the HTML entities are gone: "Apply" counts, "%", "5" and "&rarr;" do not. */
const hasWord = (text) => /[A-Za-z]{2,}/.test(text.replace(/&[a-zA-Z]+;|&#\d+;/g, " "));

/** The attributes of an element that a user reads, by eye or through a screen reader. `value` only on a control whose value is its visible label. */
const READ_ATTRIBUTES = /\b(placeholder|title|aria-label|aria-description|aria-placeholder|aria-roledescription|aria-valuetext|alt|data-tooltip|label)\s*=\s*"([^"]*)"/g;

/** Only a submit, button or reset input shows its `value` to a user. The `value` of an <option> or of a text field is a stored key, never a label: the label is the element's text. */
const BUTTON_VALUE = /<input\b[^>]*\btype\s*=\s*"(?:submit|button|reset)"[^>]*\bvalue\s*=\s*"([^"]*)"/gi;

/**
 * Strings that stay English on purpose, each with its reason. Exact text only: never a file, never a pattern.
 * Keeping this list short is the point. A new entry needs a reason that holds for a user, not for a developer's convenience.
 */
const ALLOWED = new Map([
  ["kg", "the SI symbol, the same in Czech; the unit label itself is SCARMARK.WeightKg"],
  ["px", "a CSS length in an inline style, never read as text"],
  ["ESL", "the table says it in English (docs/archive/LOCALIZATION-AUDIT.md F-R1)"],
  ["DUR", "the table says it in English (docs/archive/LOCALIZATION-AUDIT.md F-R1)"],
  ["AP", "the table says it in English (docs/archive/LOCALIZATION-AUDIT.md F-R1)"],
  ["Scarmark", "the name of the system, not translated"],
  // The one sentence that cannot come from the lang file, because it is what says the lang file is too old. Identical in every macro that carries the version guard; docs/archive/LOCALIZATION-AUDIT.md F-X1 records it.
  ["This macro needs Scarmark or later. Update the system and reload the world (F5).", "said when the installed system has no lang keys for this macro, so it cannot itself be a lang key"]
]);

/** The text as a reader would see it: substitutions gone, whitespace collapsed. */
const readable = (text) => text.replaceAll("\u0000", " ").replace(/\s+/g, " ").trim();

/** A text that need not be a lang key: a lang key itself, no word in it, or named in ALLOWED. Compared in the form the report shows, so an ALLOWED entry is written the way a person reads it. */
const allowed = (text) => !hasWord(text) || isLangKey(text) || ALLOWED.has(readable(text));

/* -------------------------------------------- */
/*  HTML: text nodes and the attributes read    */
/* -------------------------------------------- */

/**
 * The text a browser would show from a piece of literal HTML, and the attribute values a user reads.
 * `html` holds no substitution: the callers blank those out first, so what is left is literal.
 * @returns {{where: string, text: string}[]}
 */
function textInHtml(html) {
  const found = [];
  const clean = (value) => value.replace(/&[a-zA-Z]+;|&#\d+;/g, " ").replace(/\s+/g, " ").trim();

  for (const match of html.matchAll(/>([^<>]*)</g)) {
    const text = clean(match[1]);
    if (text && !allowed(text)) found.push({ where: "shown text", text });
  }
  // A chunk that ends in text rather than in a tag: `<p>Weight: ${w}</p>` arrives as "<p>Weight: ", whose text the loop above cannot see because no "<" closes it.
  // A "<" in the remainder means the chunk ends inside a tag (`"><img src="`), where what follows is markup and not text.
  const tail = html.includes(">") ? html.slice(html.lastIndexOf(">") + 1) : "";
  if (tail && !tail.includes("<")) {
    const text = clean(tail);
    if (text && !allowed(text)) found.push({ where: "shown text", text });
  }
  for (const match of html.matchAll(READ_ATTRIBUTES)) {
    const text = clean(match[2]);
    if (text && !allowed(text)) found.push({ where: match[1], text });
  }
  for (const match of html.matchAll(BUTTON_VALUE)) {
    const text = clean(match[1]);
    if (text && !allowed(text)) found.push({ where: "control value", text });
  }
  return found;
}

/* -------------------------------------------- */
/*  Handlebars templates                        */
/* -------------------------------------------- */

/** Every node of a handlebars AST, depth first. */
function* hbsNodes(node) {
  if (!node || typeof node !== "object") return;
  yield node;
  for (const [key, value] of Object.entries(node)) {
    if (key === "loc") continue;
    if (Array.isArray(value)) for (const item of value) yield* hbsNodes(item);
    else if (value && typeof value === "object") yield* hbsNodes(value);
  }
}

/**
 * Literal HTML of a template, per chunk between the handlebars expressions.
 * A chunk is scanned on its own, so `title="{{x}}"` never looks like a literal attribute and `>{{x}}<` never looks like a text node.
 */
function hbsFindings(file) {
  const found = [];
  const source = readFileSync(file, "utf8");
  for (const node of hbsNodes(Handlebars.parse(source))) {
    if (node.type !== "ContentStatement") continue;
    for (const hit of textInHtml(node.original ?? node.value ?? "")) {
      found.push({ file: shortPath(file), line: node.loc?.start?.line ?? 0, ...hit });
    }
  }
  return found;
}

/* -------------------------------------------- */
/*  JavaScript                                  */
/* -------------------------------------------- */

/**
 * The dotted name of a callee: `ui.notifications.warn`, `DialogV2.prompt`, `cardLine`.
 * A name picked at run time becomes a `*`, so `ui.notifications[bad ? "warn" : "info"](...)` is still recognised as a toast.
 */
function calleeName(node) {
  if (!node) return "";
  if (node.type === "Identifier") return node.name;
  if (node.type === "MemberExpression") {
    const left = calleeName(node.object);
    const right = node.computed ? "*" : node.property.name;
    return left ? `${left}.${right}` : right;
  }
  return "";
}

/**
 * Calls that put their argument on the screen, and which argument.
 * `fail(what, key, error)` hands argument 0 to the console, so only argument 1 is checked.
 * `cardLine(html, cls)` and its relatives take a CSS class after the text, so only the text positions are checked.
 */
const UI_ARGUMENTS = new Map([
  ["ui.notifications.info", [0]], ["ui.notifications.warn", [0]], ["ui.notifications.error", [0]], ["ui.notifications.notify", [0]],
  // The import scripts choose between warn and info at run time: ui.notifications[missing.length ? "warn" : "info"](...).
  ["ui.notifications.*", [0]],
  ["warn", [0]], ["fail", [1]],
  ["cardLine", [0]], ["cardPrompt", [0]], ["cardButtons", [0]], ["cardBlock", [0, 1]], ["cardSep", []],
  ["say", [1]], ["sayText", [1]], ["speak", [1]]
]);

/** Calls that build a piece of interface out of an object: every UI property anywhere inside them is checked. */
const UI_BUILDERS = /(?:^|\.)(?:DialogV2|Dialog|ContextMenu|FilePicker)(?:\.(?:prompt|wait|confirm|create|input|query))?$|^ChatMessage\.create$|^(?:createActionCard|testCard|testBlock|cardHtml)$/;

/** Object properties that hold a piece of interface. `name` is deliberately absent: it is the name of a document far more often than a label. */
const UI_PROPERTIES = new Set(["title", "label", "content", "hint", "placeholder", "legend", "tooltip", "summary", "heading", "caption", "alias"]);

/** Properties of an element that show their value to a user. */
const UI_DOM_PROPERTIES = new Set(["innerHTML", "textContent", "innerText", "title", "placeholder", "ariaLabel", "alt", "label"]);

/**
 * Properties that hold what is WRITTEN INTO a document, not what is shown by this file: the description and notes of an imported NPC, the command of a macro a script creates, the result text of a roll table, a document name or image.
 * The import scripts of scripts/imports/ are mostly these, and their content is game data that must never become an interface key (docs/archive/LOCALIZATION-AUDIT.md). The text is still English in the world, because that is what the owner's own translation macro turns into Czech.
 */
const DOCUMENT_DATA = new Set(["description", "notes", "command", "text", "name", "img", "icon", "system", "flags", "specialAbilities", "species", "race", "biography", "journal", "birthplace"]);

/** Every child node of an espree AST node. */
function* children(node) {
  for (const [key, value] of Object.entries(node)) {
    if (key === "loc" || key === "range" || key === "parent") continue;
    if (Array.isArray(value)) { for (const item of value) if (item && typeof item.type === "string") yield item; }
    else if (value && typeof value.type === "string") yield value;
  }
}

/** The literal text of a string or of the fixed parts of a template literal; null for anything else. */
function literalText(node) {
  if (!node) return null;
  if (node.type === "Literal" && typeof node.value === "string") return node.value;
  if (node.type === "TemplateLiteral") return node.quasis.map(q => q.value.cooked ?? "").join("\u0000");
  return null;
}

/** Whether a piece of text is HTML worth reading as markup. */
const looksLikeHtml = (text) => /<[a-zA-Z/][^>]*>/.test(text);

/**
 * Every literal text an expression can end up showing, so a toast built out of pieces is read whole:
 * `warn(\`a ${x}\` + (bad ? ", and b" : "."))` gives three of them. Covers a concatenation, a choice between two texts and a fallback.
 * @returns {{node: object, text: string}[]}
 */
function textsIn(node) {
  if (!node) return [];
  const direct = literalText(node);
  if (direct !== null) return [{ node, text: direct }];
  if (node.type === "BinaryExpression" && node.operator === "+") return [...textsIn(node.left), ...textsIn(node.right)];
  if (node.type === "ConditionalExpression") return [...textsIn(node.consequent), ...textsIn(node.alternate)];
  if (node.type === "LogicalExpression") return [...textsIn(node.left), ...textsIn(node.right)];
  return [];
}

/**
 * Parse with the stricter setting first. module/ is ESM; the macros of scripts/ are the body of a function Foundry builds, so they are scripts and may use `this`, `return` and `await` at the top level.
 */
function parse(source, kind) {
  const options = { ecmaVersion: "latest", loc: true };
  const order = kind === "module" ? ["module", "script"] : ["script", "module"];
  let last;
  for (const sourceType of order) {
    try { return espree.parse(source, { ...options, sourceType }); } catch (error) { last = error; }
  }
  // A macro is the body of an async function: it may `return` and `await` at its top level. Parse it the way Foundry runs it (the wrapper is on the first line, so the line numbers stay right).
  if (kind !== "module") {
    try { return espree.parse(`(async function () {${source}\n})`, { ...options, sourceType: "script" }); } catch (error) { last = error; }
  }
  throw last;
}

/**
 * The names of the variables of one file whose value reaches the interface: handed to a toast or a chat helper, used as a dialog title, label or content, written into innerHTML, or interpolated into a piece of markup that itself reaches the interface.
 * This is what tells `const content = \`<div>...\`` (a chat report a migration script posts) from `const NPCS = [{ ... }]` (the NPCs an import script writes into the world). Repeated to a fixed point, so a row builder used by a card is found through the card.
 * @param {object} ast the program
 * @returns {Set<string>}
 */
function interfaceVariables(ast) {
  const names = new Set();
  let grew = true;
  while (grew) {
    grew = false;
    const add = (node) => {
      if (!node) return;
      if (node.type === "Identifier" && !names.has(node.name)) { names.add(node.name); grew = true; }
      if (node.type === "TemplateLiteral") for (const part of node.expressions) add(part);
    };
    const walk = (node, reaches) => {
      // A variable whose value is built from something that reaches the interface reaches it too.
      if (node.type === "VariableDeclarator" && node.id.type === "Identifier" && names.has(node.id.name)) {
        if (node.init?.type === "TemplateLiteral") for (const part of node.init.expressions) add(part);
      }
      if (node.type === "CallExpression") {
        const positions = UI_ARGUMENTS.get(calleeName(node.callee));
        if (positions) for (const index of positions) add(node.arguments[index]);
        if (UI_BUILDERS.test(calleeName(node.callee))) reaches = true;
      }
      if (node.type === "NewExpression" && UI_BUILDERS.test(calleeName(node.callee))) reaches = true;
      if (reaches && node.type === "Property" && !node.computed && UI_PROPERTIES.has(node.key.name ?? node.key.value)) add(node.value);
      if (node.type === "AssignmentExpression" && node.left.type === "MemberExpression" && !node.left.computed
        && UI_DOM_PROPERTIES.has(node.left.property.name)) add(node.right);
      for (const child of children(node)) walk(child, reaches);
    };
    walk(ast, false);
  }
  return names;
}

/** Findings of one JavaScript file. */
function jsFindings(file, kind) {
  const found = [];
  const rel = shortPath(file);
  const note = (node, where, text) => {
    if (!text || allowed(text)) return;
    found.push({ file: rel, line: node.loc?.start?.line ?? 0, where, text: readable(text) });
  };

  const ast = parse(readFileSync(file, "utf8"), kind);
  const reaching = interfaceVariables(ast);

  const walk = (node, inBuilder, inData, declaredAs) => {
    const builder = inBuilder || (node.type === "CallExpression" || node.type === "NewExpression"
      ? UI_BUILDERS.test(calleeName(node.callee)) || UI_ARGUMENTS.has(calleeName(node.callee))
      : false);
    // Once we are inside a property that holds document data, nothing below it is text this file shows.
    const data = inData || (node.type === "Property" && !node.computed && DOCUMENT_DATA.has(node.key.name ?? node.key.value));
    // The variable this value is being given to, so markup can be told from data by where the variable ends up.
    const named = node.type === "VariableDeclarator" && node.id.type === "Identifier" ? node.id.name : declaredAs;

    // A text handed straight to a toast or to a part of a chat card.
    if (node.type === "CallExpression") {
      const positions = UI_ARGUMENTS.get(calleeName(node.callee));
      if (positions) for (const index of positions) {
        for (const piece of textsIn(node.arguments[index])) {
          if (!looksLikeHtml(piece.text)) note(piece.node, "on screen", piece.text);
        }
      }
    }

    // A label, a title or the body of a dialog, inside a call that builds one.
    if (builder && node.type === "Property" && !node.computed && UI_PROPERTIES.has(node.key.name ?? node.key.value)) {
      for (const piece of textsIn(node.value)) {
        if (!looksLikeHtml(piece.text)) note(piece.node, `${node.key.name ?? node.key.value} of a dialog`, piece.text);
      }
    }

    // Text written straight into the document.
    if (node.type === "AssignmentExpression" && node.left.type === "MemberExpression" && !node.left.computed
      && UI_DOM_PROPERTIES.has(node.left.property.name)) {
      const text = literalText(node.right);
      if (text !== null && !looksLikeHtml(text)) note(node.right, `${node.left.property.name} of an element`, text);
    }

    // Markup, wherever it is built: the body of a dialog, a chat card, a row of a list. Each fixed part is read on its own, so a substitution never looks like literal text.
    // Markup written straight into a call that builds a dialog, a toast or a chat card is interface text whatever variable the call's result is kept in; elsewhere it only counts when the variable holding it reaches the interface.
    const markupCounts = !data && (builder || named === undefined || reaching.has(named));
    if (markupCounts && (node.type === "TemplateLiteral" || (node.type === "Literal" && typeof node.value === "string"))) {
      const text = literalText(node);
      if (text !== null && looksLikeHtml(text)) {
        for (const part of text.split("\u0000")) for (const hit of textInHtml(part)) note(node, hit.where, hit.text);
      }
    }

    for (const child of children(node)) walk(child, builder, data, named);
  };

  walk(ast, false, false, undefined);
  return found;
}

/* -------------------------------------------- */
/*  1. Text written in the code                 */
/* -------------------------------------------- */

/**
 * Every piece of text a user reads that does not come from a lang key.
 * `list` is only passed by tests/lang-guard.test.mjs, which runs the check over fixtures that are deliberately wrong, to prove it still catches each kind.
 * Left out on purpose: console messages and thrown Errors (a developer reads them), code comments, the English source values of module/config/ that a lang key falls back to, document data (the `name` of a document a script creates, a name the rules look an item up by).
 * @returns {{file: string, line: number, where: string, text: string}[]} sorted by file then line
 */
export function hardcodedText(list = scannedFiles()) {
  const found = [];
  for (const { file, kind } of list) {
    found.push(...(kind === "hbs" ? hbsFindings(file) : jsFindings(file, kind)));
  }
  const seen = new Set();
  return found
    .filter(hit => { const id = `${hit.file}:${hit.line}:${hit.where}:${hit.text}`; return seen.has(id) ? false : seen.add(id); })
    .sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.text.localeCompare(b.text));
}

/* -------------------------------------------- */
/*  2. and 3. format calls against their keys   */
/* -------------------------------------------- */

/** The {names} a text asks to be filled in. */
const holesOf = (text) => new Set([...String(text).matchAll(/\{(\w+)\}/g)].map(m => m[1]));

/** Calls that format a lang key with data. */
const FORMAT_CALLS = new Set(["game.i18n.format", "format", "T", "L", "warn", "say", "sayText", "fail"]);

/** Collect every format call of the scanned files: its key, its data node and where it is. */
function formatCalls(list = scannedFiles()) {
  const calls = [];
  for (const { file, kind } of list) {
    if (kind === "hbs") continue;
    const rel = shortPath(file);
    const ast = parse(readFileSync(file, "utf8"), kind);
    const walk = (node) => {
      if (node.type === "CallExpression" && FORMAT_CALLS.has(calleeName(node.callee)) && node.arguments.length >= 2) {
        // Only a key written out in full can be compared with en.json. A key put together at run time (`SCARMARK.CombatAuto.${level}`) names no single entry, and the "every key the code uses exists" check in tests/lang.test.mjs covers those through their prefix instead.
        const first = node.arguments[0];
        const literalKey = first?.type === "Literal" && typeof first.value === "string" ? first.value
          : first?.type === "TemplateLiteral" && first.expressions.length === 0 ? (first.quasis[0].value.cooked ?? "")
          : null;
        const key = literalKey;
        const data = node.arguments[node.arguments.length - 1];
        if (key !== null && isLangKey(key)) {
          calls.push({ where: `${rel}:${node.loc.start.line}`, key: key.trim(), data, call: calleeName(node.callee) });
        }
      }
      for (const child of children(node)) walk(child);
    };
    walk(ast);
  }
  return calls;
}

/** The names an object literal supplies; null when a spread or a computed name makes it unreadable. */
function namesOf(objectExpression) {
  const names = [];
  for (const property of objectExpression.properties) {
    if (property.type !== "Property" || property.computed) return null;
    names.push(property.key.name ?? property.key.value);
  }
  return names;
}

/**
 * Every format call whose data and whose key disagree: a placeholder nothing fills in (the user would read "{name}") or a value the text never uses.
 * @returns {string[]} one line per problem, sorted
 */
export function formatCallProblems(list = scannedFiles()) {
  const en = flatten(langFile("en"));
  const problems = [];
  for (const { where, key, data } of formatCalls(list)) {
    if (!(key in en)) { problems.push(`${where} ${key} is not in en.json`); continue; }
    if (data.type !== "ObjectExpression") continue;
    const given = namesOf(data);
    if (given === null) continue;
    const want = holesOf(en[key]);
    const missing = [...want].filter(hole => !given.includes(hole));
    const unused = given.filter(name => !want.has(name));
    if (missing.length) problems.push(`${where} ${key}: nothing fills in {${missing.join("}, {")}}`);
    if (unused.length) problems.push(`${where} ${key}: the text does not use ${unused.join(", ")}`);
  }
  return problems.sort();
}

/**
 * The format calls formatCallProblems() cannot read: the data are a variable, or the object spreads or computes a name. They are NOT verified by that check, so they are listed here and reviewed by hand; docs/archive/LOCALIZATION-AUDIT.md records the result of each review.
 * @returns {{where: string, key: string, why: string, placeholders: string[]}[]}
 */
export function dynamicFormatCalls() {
  const en = flatten(langFile("en"));
  const out = [];
  for (const { where, key, data } of formatCalls()) {
    if (!(key in en)) continue;
    let why = null;
    if (data.type !== "ObjectExpression") why = `the data are ${data.type === "Identifier" ? `the variable ${data.name}` : `a ${data.type}`}`;
    else if (namesOf(data) === null) why = "the object spreads or computes a name";
    if (why) out.push({ where, key, why, placeholders: [...holesOf(en[key])] });
  }
  return out.sort((a, b) => a.where.localeCompare(b.where));
}
