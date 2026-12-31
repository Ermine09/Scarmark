// The name of an actor in a chat card: bold ochre through actorName (helpers/chat.mjs), escaped, and no card prints it another way.
import { stubState, resetStubState } from "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, URL } from "node:url";
import { actorName, cardText, messageText, safeText, say } from "../module/helpers/chat.mjs";

beforeEach(() => resetStubState());

/** Run `body` with a lang formatter that fills {name} placeholders in the key itself, so the text of a sentence can be seen. */
function withFormat(body) {
  const { i18n } = globalThis.game;
  const saved = i18n.format;
  i18n.format = (text, data = {}) => text.replace(/\{(\w+)\}/g, (_, name) => data[name] ?? "");
  try { return body(); } finally { i18n.format = saved; }
}

const MARA = '<span class="actor-name">Mara</span>';

test("actorName wraps the escaped name; a name with markup in it is not markup", () => {
  assert.strictEqual(String(actorName("Mara")), MARA);
  assert.strictEqual(String(actorName("A <b> & B")), '<span class="actor-name">A &lt;b&gt; &amp; B</span>');
  assert.strictEqual(safeText(actorName("Mara")), MARA);
  assert.strictEqual(safeText("<i>"), "&lt;i&gt;");
});

test("cardText escapes plain values, keeps names and keeps a sentence that is a value of another sentence", () => {
  withFormat(() => {
    assert.strictEqual(String(cardText("{actor} used {item}", { actor: actorName("Mara"), item: "<Sword>" })), `${MARA} used &lt;Sword&gt;`);
    const inner = cardText("{actor} used {item}", { actor: actorName("Mara"), item: "Whetstone" });
    assert.strictEqual(String(cardText("{verb}. {result}", { verb: inner, result: "Done & dusted" })), `${MARA} used Whetstone. Done &amp; dusted`);
  });
});

test("a message names the character where {character} stands, and escapes the rest", () => {
  assert.strictEqual(String(messageText("Watch out, {character}! <3", "Mara")), `Watch out, ${MARA}! &lt;3`);
});

test("say posts one line with the names in it", async () => {
  await withFormat(() => say({ id: "a1" }, "{actor} is now {status}.", { actor: actorName("Mara"), status: "Prone" }));
  assert.strictEqual(stubState.chat.length, 1);
  assert.match(stubState.chat[0].content, new RegExp(`${MARA} is now Prone\\.`));
});

/** Every .mjs file below a folder. */
function sources(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
    const path = join(folder, entry.name);
    return entry.isDirectory() ? sources(path) : (path.endsWith(".mjs") ? [path] : []);
  });
}

test("no card prints the name of an actor with esc(): it goes through actorName, so it always stands out", () => {
  const plainName = /esc\(\s*(?:\w+\.)*(?:actor|attacker|target|targetActor|victim|who|defender|speaker)\.name\s*\)/;
  const offenders = sources(fileURLToPath(new URL("../module/helpers", import.meta.url)))
    .filter(path => plainName.test(readFileSync(path, "utf8")))
    .map(path => path.replace(/^.*\/module\//, "module/"));
  assert.deepStrictEqual(offenders, []);
});
