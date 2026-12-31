/**
 * Using a potion (docs/POTIONS.md). The order is: pick what it is used on, pick the thing it is used on, ask about a repeat, apply, spend one dose. Everything that can stop the use (a closed dialog, nothing to pick, a wound that does not fit, "no" to the repeat question) comes before anything is changed, so a use that stops costs nothing and spends nothing.
 *
 * A use posts one card (view/potion-card.mjs): who used what on what, the fight over it, what took hold, the toxicity, the note for a person, and the Vitality tests of the dose (a poison's, or the one against the toxicity of any other potion).
 *
 * A second dose of the same potion on the same target asks "do you really want ...": on yes the dose is spent and only the toxicity takes hold (the lines are skipped, the toxicity is the one effect a repeat never skips). The pure part is rules/potions.mjs.
 */
import { POTION_TARGETS } from "../config/index.mjs";
import { FLAGS, QUERIES } from "../constants.mjs";
import { enabledTargets, linesFor, followerOf, isRepeatDose, appliedKeys, potionKey, lineEffectData, keptFollowers, startedFollower, woundFits, coatableWeapon, coatWithToxicity, isPoisonTestLine, doseTests, isImmediateEffect, isToxicityEffect, effectFlags, durationSeconds, wholeLength, stripHtml } from "../rules/index.mjs";
import { changeRows } from "../view/item-tooltip.mjs";
import { effectKeyLabel } from "../view/effects-view.mjs";
import { potionCardLines, doseTestPrompt } from "../view/potion-card.mjs";
import { skillLabel, actionTestName } from "./skills.mjs";
import { pickForItem } from "./potion-dialog.mjs";
import { pickCreatureNear } from "./creature-pick.mjs";
import { splitOneUnit } from "./inventory.mjs";
import { rewriteDocument } from "./rewrite.mjs";
import { stampEffectData } from "./effect-library.mjs";
import { currentWorldTime } from "./world-time.mjs";
import { spendOneUnit } from "./item-actions.mjs";
import { sayText, speak, cardHtml, cardLine, cardPrompt, cardButtons } from "./chat.mjs";
import { warn, fail } from "./notify.mjs";
import { askYesNo } from "./confirm.mjs";
import { mayPourPotion } from "./potion-resist.mjs";
import { doOrAskGM, documentFor } from "./gm-relay.mjs";
import { cardButton } from "./combat/card-buttons.mjs";
import { esc } from "./escape.mjs";
import { localize as t } from "./i18n.mjs";

const plain = (effect) => ({ ...effect.toObject(), id: effect.id });

/** Use one dose of a potion the character carries (the Consume button). */
export async function usePotion(actor, potion) {
  try {
    await use(actor, potion);
  } catch (error) {
    fail("potion", "SCARMARK.Potion.useFailed", error);
  }
}

async function use(actor, potion) {
  const targets = enabledTargets(potion.system);
  if (!targets.length) return warn("SCARMARK.Potion.noTargets", { item: potion.name });

  const target = await pickTarget(potion, targets);
  if (!target) return;
  const holder = await pickHolder(actor, potion, target);
  if (!holder) return;

  const key = potionKey(potion);
  const effects = potion.effects.map(plain);
  const repeat = isRepeatDose({ target, holder, effects: holder.effects.map(plain), key });
  if (repeat && !(await confirmRepeat(potion, holder))) return;

  const card = { actor: actor.name, item: potion.name, target, on: holder === actor ? null : holder.name, repeat };

  // Poured into another creature: its player may fight it (an opposed Unarmed Combat roll); a giver who loses spills the dose. Asked after the repeat question, so nobody fights over a dose the giver then takes back.
  if (target === "creature" && holder !== actor) {
    const verdict = await mayPourPotion(actor, holder);
    if (verdict === "abort") return;
    if (verdict !== "pour") card.fight = verdict === "won" ? "won" : "lost";
    if (verdict === "spilled") {
      await postPotionCard(actor, card);
      await spendOneUnit(potion);
      return;
    }
  }

  const now = currentWorldTime();
  if (!repeat) {
    const made = await putLines({ actor, potion, effects, target, holder, key, now });
    // Nobody could put them on (a creature of somebody else and no GM online; the user was told): nothing is spent.
    if (!made) return;
    card.effects = made.map(data => describeLine(data, now));
  }
  let tests = [];
  // The toxicity goes on the one who takes the dose (a wound potion such as Hořeruš: the one who has the wound), then they roll Vitality on the card: a poison's test, or the test against the toxicity.
  const taker = { creature: holder, wound: actor }[target] ?? null;
  if (taker) {
    card.toxicity = await putToxicity(potion, effects, taker, now);
    tests = doseTests(target === "creature" ? linesFor(effects, target) : [], { victim: taker.uuid, potionName: potion.name, toxicity: card.toxicity?.value ?? 0 });
  }
  if (target === "creature" && isPerson(holder)) card.note = potion.system.personNote ?? "";
  // A blade poison keeps its toxicity for the one the blade wounds.
  if (target === "weapon" && !repeat) card.coat = Number(potion.system.toxicity) || 0;
  await postPotionCard(actor, card, doseTestsHtml(taker, tests));
  await spendOneUnit(potion);
}

/** Post the one card of the use: its lines, then the tests of a swallowed poison (HTML). */
function postPotionCard(actor, card, html = "") {
  const body = potionCardLines(t, card).map(line => cardLine(esc(line))).join("") + html;
  return speak(actor, cardHtml({ cls: "potion-card", body }));
}

/** What the tooltips need to name the stats of a change. */
const changeContext = { localize: (key) => game.i18n.localize(key), keyLabel: (key) => effectKeyLabel(key, (k) => game.i18n.localize(k), skillLabel) };

/** A length of time as the chat says it, in its largest whole unit ("3 h", "26 h", "90 min"). */
const lengthText = (seconds) => {
  const { value, units } = wholeLength(seconds, { toMinute: true });
  return t(`SCARMARK.Time.step.${units}`, { amount: value });
};

/** What the card says of one line that went on: its name, what it changes (or, a line the GM plays out, what it does: its description), and how long it lasts, or that it acted at once, or when it starts. */
function describeLine(data, now) {
  const seconds = durationSeconds(data.duration);
  const startsAt = effectFlags(data)[FLAGS.startsAt];
  return {
    name: data.name,
    changes: changeRows(data, changeContext).map(row => `${row.name} ${row.value}`).join(", "),
    text: stripHtml(data.description ?? ""),
    immediate: isImmediateEffect(data),
    length: seconds === null ? "" : lengthText(seconds),
    delay: data.disabled && startsAt != null && now !== null ? lengthText(startsAt - now) : ""
  };
}

/** A person for the note of the potion: a character or an NPC (the creatures are not told apart yet). */
const isPerson = (creature) => ["character", "npc"].includes(creature.type);

/** The picture of each target in the picker (Foundry's own icons). */
const TARGET_IMG = { creature: "icons/svg/mystery-man.svg", weapon: "icons/svg/sword.svg", armor: "icons/svg/shield.svg", wound: "icons/svg/blood.svg" };

/** What the potion is used on: its only target, or the one the player picks. null when the dialog is closed. */
async function pickTarget(potion, targets) {
  if (targets.length === 1) return targets[0];
  const choices = targets.map(key => ({ value: key, img: TARGET_IMG[key] ?? potion.img, name: t(POTION_TARGETS[key].label) }));
  return pickForItem(potion, t("SCARMARK.Potion.pick.whatOn"), [{ choices }]);
}

/** The document the potion is used on: a creature (the character, or one standing next to it), or an item of the character that the player picks (a wound only from those the potion fits, a weapon only a coatable one). null when nothing was picked (nothing is changed). */
async function pickHolder(actor, potion, target) {
  if (target === "creature") return pickCreatureNear(actor, potion);
  const packed = (item) => Boolean(item.system.container && actor.items.get(item.system.container));
  const fits = { wound: (item) => woundFits(potion.system, item), weapon: (item) => coatableWeapon(item, packed(item)) }[target] ?? (() => true);
  const types = POTION_TARGETS[target].itemTypes;
  const items = actor.items.filter(item => types.includes(item.type) && fits(item)).sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
  const kind = t(POTION_TARGETS[target].label);
  if (!items.length) {
    warn("SCARMARK.Action.noItemsToAlter", { actor: actor.name, type: kind });
    return null;
  }
  const choices = items.map(item => ({ value: item.id, img: item.img, name: item.name, note: itemNote(item) }));
  const id = await pickForItem(potion, t("SCARMARK.Potion.pick.whichItem", { kind: kind.toLowerCase() }), [{ choices }]);
  return id ? actor.items.get(id) ?? null : null;
}

/** What a row of an item says under its name: a wound its level and whether it bleeds heavily. */
function itemNote(item) {
  if (item.type !== "injury") return "";
  const level = t("SCARMARK.Potion.pick.woundLevel", { level: item.system?.woundLevel ?? "?" });
  return item.system?.heavyBleeding ? `${level}, ${t("SCARMARK.Potion.pick.bleeding")}` : level;
}

/** "Do you really want to use another one?" true on yes; false on no or a closed dialog. */
async function confirmRepeat(potion, holder) {
  return askYesNo({ title: t("SCARMARK.Potion.againTitle", { item: potion.name }), text: t("SCARMARK.Potion.again", { item: potion.name, target: holder.name }) });
}

/**
 * Put the lines of the target on the creature or the item: an item of the character gets one unit of its stack split off first, so the others of the stack stay as they were; a wound changed at once keeps the potion's key (appliedKeys), so the next dose asks first.
 *
 * @returns {Promise<object[]|null>} the effect data of the lines put on, for the card; null when they could not be put on
 */
async function putLines({ actor, potion, effects, target, holder, key, now }) {
  const lines = linesFor(effects, target).filter(line => !isPoisonTestLine(line));
  if (!lines.length) return [];
  const made = lines.map(line => lineEffectData(line, { target, key, origin: potion.uuid, now, follower: followerOf(effects, line) }));
  if (target === "weapon") coatWithToxicity(made, potion.system.toxicity, potion.name);
  if (target === "creature") return (await putOnCreature(holder, made)) ? made : null;
  const item = await splitOneUnit(actor, holder.id);
  await applyEffects(item, made);
  if (target === "wound" && made.some(isImmediateEffect)) await item.setFlag(FLAGS.scope, FLAGS.potionsApplied, [...appliedKeys(item), key]);
  return made;
}

/** Put effect data on a document: an immediate one rewrites its stored values once, the others become its effects. */
async function applyEffects(document, made) {
  for (const data of made.filter(isImmediateEffect)) await rewriteDocument(document, data);
  const ongoing = made.filter(data => !isImmediateEffect(data));
  if (ongoing.length) await document.createEmbeddedDocuments("ActiveEffect", ongoing);
}

/** Put effect data on a creature: directly when this user owns it, else by the active GM (another player's character, an NPC). Whether it was done (no GM online: the user is told). */
const putOnCreature = (creature, made) => doOrAskGM(creature, () => applyEffects(creature, made), QUERIES.potionApply, { uuid: creature.uuid, effects: made });

/** GM-side handler of putOnCreature. Narrow: only an actor, only effect data. */
export async function handlePotionApply({ uuid, effects } = {}) {
  await applyEffects(await documentFor(uuid, document => document instanceof Actor), Array.isArray(effects) ? effects : []);
  return true;
}

/** The tests of a dose on the card (rules/potions.mjs doseTests): per test who rolls what, and the button, pressed by the one who took the dose (or the GM). "" with no test. */
function doseTestsHtml(taker, tests) {
  return tests.map(payload => {
    const prompt = doseTestPrompt(t, { target: taker.name, test: actionTestName(payload.test), name: payload.name, potion: payload.potion });
    return cardPrompt(esc(prompt)) + cardButtons(cardButton("poison", payload, esc(t("SCARMARK.Potion.card.rollTest"))));
  }).join("");
}

/**
 * The toxicity of the potion: its own effect (made by foundry/toxicity-effect.mjs), put on the creature every dose, repeat or not.
 *
 * @returns {Promise<{value: number, on: string, skill: string}|null>} what went on, for the card; null when nothing did
 */
async function putToxicity(potion, effects, creature, now) {
  const own = effects.find(isToxicityEffect);
  const value = Number(potion.system.toxicity) || 0;
  if (!own || !(value > 0)) return null;
  const data = { ...own };
  delete data.id;
  if (!(await putOnCreature(creature, [stampEffectData(data, { now, origin: potion.uuid })]))) return null;
  return { value, on: creature.name, skill: skillLabel("Vitality") };
}

/** A timed effect has run out (the sweep, foundry/effect-expiry.mjs): put its followers (a potion's next line, a fish's Smradlavá and Páchne) on the same document and say its end message. */
export async function runFollower(effect) {
  const holder = effect.parent;
  if (!holder) return;
  const followers = keptFollowers(effect);
  if (followers.length) {
    const now = currentWorldTime();
    await holder.createEmbeddedDocuments("ActiveEffect", followers.map(data => startedFollower(data, now)));
  }
  const message = effectFlags(effect)[FLAGS.endMessage];
  if (!message) return;
  const actor = [holder, holder.parent].find(doc => doc?.documentName === "Actor") ?? null;
  await sayText(actor, t("SCARMARK.Potion.ended", { effect: effect.name, text: message }));
}
