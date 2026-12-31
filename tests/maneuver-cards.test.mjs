// The cards of a maneuver: the attempt (the sentence, the attacker's roll, a button per answer) and the result card of an answer that rolled (both rolls side by side, as in combat).
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { attemptCardHtml, answerCardHtml } from "../module/helpers/maneuvers.mjs";

const attempt = { name: "Mara", title: "Unarmed Combat Test", target: 62, roll: 41, level: "ms" };
const answer = { name: "Orc", title: "Dodge", target: 35, roll: 92, level: "mf" };
const buttons = `<button type="button" data-sm-maneuver="0">Dodge</button>`;

test("attemptCardHtml: the sentence, the attacker's roll with its outcome, then the buttons of the target", () => {
  const html = attemptCardHtml("Mara attempted to Grapple Orc", attempt, buttons);
  assert.ok(html.includes("Mara attempted to Grapple Orc"));
  assert.ok(html.indexOf("Unarmed Combat Test") > html.indexOf("Mara attempted") && html.indexOf("outcome-ms") > html.indexOf("Unarmed Combat Test"));
  assert.ok(html.indexOf('<div class="card-buttons">') > html.indexOf("outcome-ms"), "the answers come after the roll");
  assert.ok(html.includes("Target") && html.includes(">62<") === false && html.includes("62") && html.includes("41"));
});

test("attemptCardHtml: a maneuver that does not roll has no block, one without answers no buttons; the sentence is escaped", () => {
  const plain = attemptCardHtml("Mara <b>attempted</b>", null, "");
  assert.ok(!plain.includes("test-block") && !plain.includes("card-buttons"));
  assert.ok(plain.includes("&lt;b&gt;attempted&lt;/b&gt;"));
});

test("answerCardHtml: the attacker's roll, a separator, then the target's roll with its outcome", () => {
  const html = answerCardHtml(attempt, answer);
  assert.ok(html.startsWith('<div class="scarmark-card result-card">'));
  const separators = (text) => text.split('class="card-sep"').length - 1;
  assert.strictEqual(separators(html), 3, "one inside each block, one between the two");
  assert.ok(html.indexOf("Mara - Unarmed Combat Test") > 0 && html.indexOf("Orc - Dodge") > html.indexOf("Mara - Unarmed Combat Test"), "each block says whose roll it is");
  assert.ok(html.includes("outcome-ms") && html.includes("outcome-mf") && html.includes("92"));
  assert.ok(answerCardHtml({ ...attempt, name: "Mara <b>" }, answer).includes("Mara &lt;b&gt; - Unarmed Combat Test"), "the name is escaped");
});

test("answerCardHtml: an older attempt card that kept no roll gives only the answer", () => {
  const html = answerCardHtml(null, answer);
  assert.strictEqual(html.split('class="card-sep"').length - 1, 1, "only the one inside the answer's own block");
  assert.ok(html.includes("Orc - Dodge") && html.includes("outcome-mf") && !html.includes("Unarmed"));
  assert.ok(answerCardHtml({ ...attempt, name: undefined }, answer).includes("Unarmed Combat Test") && !answerCardHtml({ ...attempt, name: undefined }, answer).includes("- Unarmed"), "a roll with no name keeps its plain title");
});

test("answerCardHtml: a target that gave in has no block of its own; the lines of the verdict come last", async () => {
  const html = answerCardHtml(attempt, null, ["Orc gives in.", "Mara wins the Grapple."]);
  assert.ok(html.includes("Mara - Unarmed Combat Test") && !html.includes("Orc - Dodge"));
  assert.ok(html.indexOf("Mara wins the Grapple.") > html.indexOf("Orc gives in.") && html.indexOf("Orc gives in.") > html.indexOf("outcome-ms"));
});

test("maneuverWinner: the attacker must succeed and roll a higher level; the same level is the defender's; giving in loses to any success", async () => {
  const { maneuverWinner, attemptFailed } = await import("../module/rules/index.mjs");
  assert.strictEqual(maneuverWinner("ms", "mf"), "attacker");
  assert.strictEqual(maneuverWinner("cs", "ms"), "attacker");
  assert.strictEqual(maneuverWinner("ms", "ms"), "defender", "the same level is the defender's");
  assert.strictEqual(maneuverWinner("ms", "cs"), "defender");
  assert.strictEqual(maneuverWinner("mf", "cf"), "defender", "a failed attempt never wins");
  assert.strictEqual(maneuverWinner("ms", null), "attacker", "giving in");
  assert.strictEqual(maneuverWinner("cf", null), "defender");
  assert.deepStrictEqual(["cs", "ms", "mf", "cf"].map(attemptFailed), [false, false, true, true]);
});

test("refusingStatus and lostTurnReasons: no Riposte in a body state, no Dodge while grappled, Pinned down takes every defense but Ignore; Stunned and the effects flagged loseAction cost the turn", async () => {
  const { refusingStatus, lostTurnReasons } = await import("../module/rules/index.mjs");
  assert.strictEqual(refusingStatus("dodge", ["grappled"]), "grappled");
  assert.strictEqual(refusingStatus("block", ["grappled"]), null);
  for (const status of ["grappled", "entangled", "prone"]) {
    assert.strictEqual(refusingStatus("riposte", [status]), status);
    assert.strictEqual(refusingStatus("counterstrike", [status]), null);
  }
  assert.strictEqual(refusingStatus("dodge", ["prone", "entangled"]), null);
  assert.deepStrictEqual(["block", "dodge", "riposte", "counterstrike", "ignore"].map(defense => refusingStatus(defense, new Set(["pinnedDown"]))), ["pinnedDown", "pinnedDown", "pinnedDown", "pinnedDown", null]);
  assert.strictEqual(refusingStatus("dodge", []), null);
  const effects = [{ name: "hesitates", flags: { scarmark: { loseAction: true } } }, { name: "off", disabled: true, flags: { scarmark: { loseAction: true } } }, { name: "is nervous", flags: {} }];
  assert.deepStrictEqual(lostTurnReasons(new Set(["stun", "prone"]), effects), { statuses: ["stun"], effects: ["hesitates"] });
  assert.deepStrictEqual(lostTurnReasons([], []), { statuses: [], effects: [] });
});

test("the maneuvers: each rolls something, its answers have ids and end with giving in, a win does something", async () => {
  const { MANEUVERS, TACTICS, STATUS_MOVE } = await import("../module/config/index.mjs");
  for (const maneuver of MANEUVERS) {
    assert.ok(maneuver.use && (maneuver.use.test || maneuver.use.defense), maneuver.id);
    assert.strictEqual(maneuver.answers.at(-1).id, "giveIn", maneuver.id);
    assert.ok(maneuver.answers.slice(0, -1).every(answer => answer.roll), maneuver.id);
    assert.ok(maneuver.wins && (maneuver.wins.status || maneuver.wins.line || maneuver.wins.release), maneuver.id);
  }
  const { SCARMARK_STATUSES } = await import("../module/helpers/statuses.mjs");
  const move = (id) => SCARMARK_STATUSES.find(status => status.id === id).changes.find(change => change.key === "system.mods.move");
  assert.deepStrictEqual([move("pinnedDown").mode, move("pinnedDown").value], [5, "0"]);
  assert.strictEqual(move("stun"), undefined);
  assert.ok(Object.keys(STATUS_MOVE).every(id => SCARMARK_STATUSES.some(status => status.id === id)));
  for (const tactic of TACTICS.filter(entry => entry.apply)) {
    assert.ok(tactic.apply.changes?.length, tactic.id);
  }
});

test("opportunity: one rule for attacks and maneuvers - a Critical Success is its own side's Opportunity, a Critical Failure the opponent's, equal points cancel", async () => {
  const { opportunity, resolveOutcome } = await import("../module/rules/index.mjs");
  assert.deepStrictEqual(opportunity("cs", "ms"), { ata: true, dta: false });
  assert.deepStrictEqual(opportunity("ms", "cf"), { ata: true, dta: false });
  assert.deepStrictEqual(opportunity("cf", "ms"), { ata: false, dta: true }, "a critically failed maneuver is the defender's Opportunity");
  assert.deepStrictEqual(opportunity("ms", "cs"), { ata: false, dta: true });
  assert.deepStrictEqual(opportunity("cs", "cs"), { ata: false, dta: false });
  assert.deepStrictEqual(opportunity("cf", null), { ata: false, dta: true }, "no answer to roll");
  assert.deepStrictEqual(opportunity("cs"), { ata: true, dta: false });
  assert.deepStrictEqual(opportunity("mf", null), { ata: false, dta: false });
  for (const a of ["cs", "ms", "mf", "cf"]) for (const d of ["cs", "ms", "mf", "cf"]) {
    const out = resolveOutcome(a, "dodge", d);
    assert.deepStrictEqual({ ata: out.ata, dta: out.dta }, opportunity(a, d), `${a} vs ${d}`);
  }
});

test("answerCardHtml: the Opportunity of a maneuver comes after the verdict lines, with the same button as an attack card", async () => {
  const { taLines } = await import("../module/helpers/combat/result-lines.mjs");
  const { opportunity } = await import("../module/rules/index.mjs");
  const chances = taLines(opportunity("cs", "ms"), { name: "Mara" }, { name: "Orc" });
  const html = answerCardHtml({ ...attempt, level: "cs" }, answer, ["Mara wins the Grapple."], chances);
  assert.ok(html.includes("data-ta=\"ata\"") && html.indexOf("data-ta=\"ata\"") > html.indexOf("Mara wins the Grapple."));
  assert.ok(!answerCardHtml(attempt, answer, ["x"], taLines(opportunity("ms", "mf"), { name: "Mara" }, { name: "Orc" })).includes("data-ta"));
  const defender = taLines(opportunity("cf", null), { name: "Mara" }, { name: "Orc" });
  assert.ok(defender.join("").includes("data-ta=\"dta\""));
});
