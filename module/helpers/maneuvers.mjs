/**
 * Combat maneuvers (Grapple, Pin, Push, Ram, Trip, Entangle): a column in the combat helper dialog. Choosing one rolls the maneuver itself for the attacker (the usual modifier dialog first) and posts one chat card: "X attempted to Grapple Y" with the attacker's roll. A failed attempt says so and offers nothing. Otherwise the target picks an answer (a resisting roll, or giving in); the result card shows both rolls side by side, as the combat cards do, says who won (rules/maneuvers.mjs maneuverWinner) and, when the attacker did, puts the result on the target: the status, a Stumble test, a line (config/maneuvers.mjs `wins`).
 * The maneuvers, their answers and what a win does are data in config/maneuvers.mjs; this file turns them into rolls and statuses.
 */
import { MANEUVERS, COMBAT_SKILLS } from "../config/index.mjs";
import { promptModifier } from "./modifier-prompt.mjs";
import { statusName } from "./statuses.mjs";
import { FLAGS } from "../constants.mjs";
import { skillTestTarget, attributeTestTarget } from "./dice/tests.mjs";
import { rollFumbleStumble } from "./combat/forced-tests.mjs";
import { promptDefense } from "./combat/dialogs.mjs";
import { weaponDsl, weaponAsl, defenseSituational, combatSkillItem, dodgeAgainst, readyItems } from "./combat/lookup.mjs";
import { testBlock, speak, cardHtml, cardSep, cardLine, actorName, cardText } from "./chat.mjs";
import { rollD100 } from "./dice/shared.mjs";
import { findSkillByName } from "./skills.mjs";
import { L } from "./combat/util.mjs";
import { taLines } from "./combat/result-lines.mjs";
import { registerCombatColumn } from "./combat-helper.mjs";
import { esc } from "./escape.mjs";
import { removeActorEffects } from "./remove-effects.mjs";
import { DIALOG_SELECTOR } from "./dialog-keyboard.mjs";
import { maneuverTextValues, capTarget, actorRollBonus, hasHook, maneuverWinner, attemptFailed, isImmovable, opportunity } from "../rules/index.mjs";
import { localizer, collator } from "./i18n.mjs";

const T = localizer("SCARMARK.Maneuver");
const t = (key) => game.i18n.localize(key);
const sorted = () => [...MANEUVERS].sort((a, b) => collator().compare(t(a.name), t(b.name)));
const byId = (id) => MANEUVERS.find(m => m.id === id);

/** The flag of a maneuver chat card: the system's, or the one the old world macro wrote (flags.world.smManeuver, from before the maneuvers were part of the system; the fallback can go in 1.7.0, when no chat log still holds such a card). */
const cardFlag = (message) => message.getFlag(FLAGS.scope, FLAGS.maneuver) ?? message.getFlag("world", "smManeuver");

// ---------- Prefilling the next dialog ----------

const pendingPrefills = new Set();

/** When the dialog a roll opens renders, set its named fields (a modifier, an aim) before the user sees it. */
function prefillDialog(app) {
  const root = app?.element;
  if (!(root instanceof HTMLElement) || !root.matches(DIALOG_SELECTOR)) return;
  const prefill = [...pendingPrefills].reverse().find(entry => !entry.existing.has(root));
  if (!prefill) return;
  const fields = Object.entries(prefill.fields).map(([name, value]) => [root.querySelector(`[name="${name}"]`), value]);
  if (!fields.every(([element]) => element)) return;
  pendingPrefills.delete(prefill);
  for (const [element, value] of fields) {
    element.value = value;
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }
}

/** Run `open` (a roll that opens a dialog) and fill the named fields of the dialog it renders. */
async function withPrefilledFields(fields, open) {
  if (!Object.keys(fields).length) return open();
  const pending = { fields, existing: new Set(document.querySelectorAll(DIALOG_SELECTOR)) };
  pendingPrefills.add(pending);
  try {
    return await open();
  } finally {
    pendingPrefills.delete(pending);
  }
}

const modifierFields = (modifier) => (modifier ? { modifier } : {});

// ---------- Rolls ----------
// A roll is prepared (asks the modifier and returns { title, target, scopes }, or null when the dialog was closed), then rolled.

/** Action: roll the actor's skill (by name; the combat skill key is localized first) with the modifier prefilled. Not the skillTest macro of dice/tests.mjs. */
const skillTestFor = (skillKey, modifier = 0) => async (actor) => {
  const skillName = game.i18n.localize(COMBAT_SKILLS[skillKey] ?? skillKey);
  const skill = combatSkillItem(actor, skillKey) ?? findSkillByName(actor, skillName);
  if (!skill) throw new Error(T("noSkill", { actor: actor.name, skill: skillName }));
  return withPrefilledFields(modifierFields(modifier), () => skillTestTarget(actor, skill.id));
};

const strengthTest = (modifier = 0) => (actor) => withPrefilledFields(modifierFields(modifier), () => attributeTestTarget(actor, "str"));

const defenseTest = (kind, modifier = 0) => async (actor) => {
  const result = await withPrefilledFields(modifierFields(modifier), () => promptDefense(kind, actor, null));
  if (!result) return null;
  const weapon = actor.items.get(result.weaponId);
  if (kind === "block" && !weapon) throw new Error(T("noBlocker", { actor: actor.name }));
  const base = kind === "block" ? weaponDsl(actor, weapon) : dodgeAgainst(actor);
  const scopes = ["defense", kind];
  return { title: L(kind), target: capTarget(base + result.modifier + defenseSituational(actor) + actorRollBonus(actor, scopes)), scopes };
};

/** The actor's equipped weapon with a hook (rules/names.mjs hasHook): not broken, the first by name. */
function findHook(actor) {
  return readyItems(actor, "weapon")
    .filter(item => !item.system.broken && hasHook(item))
    .sort((a, b) => collator().compare(a.name, b.name))[0];
}

/** Roll: the ASL of the actor's weapon with a hook with the modifier of the maneuver (Trip: -10), the modifier dialog first. */
const hookTest = (modifier, maneuverName) => async (actor) => {
  const weapon = findHook(actor);
  if (!weapon) throw new Error(T("noWeapon", { actor: actor.name }));
  const title = `${t(maneuverName)} (${weapon.name})`;
  const extra = await withPrefilledFields(modifierFields(modifier), () => promptModifier({ title, okLabel: t(maneuverName) }));
  if (extra === null) return null;
  return { title, target: capTarget(weaponAsl(actor, weapon) + extra + actorRollBonus(actor, ["attack"])), scopes: ["attack"] };
};

/** Put a status on the actor (nothing when it has it already). Returns whether it was put on. */
async function putStatus(actor, id) {
  if (!id || actor.statuses?.has(id)) return false;
  await actor.toggleStatusEffect(id, { active: true });
  return true;
}

/** A roll descriptor of config/maneuvers.mjs as the function that prepares it for an actor; `maneuverName` is the lang key of the maneuver it belongs to (the title of a hook roll). */
function rollFor(spec, maneuverName) {
  if (spec.test === "skill") return skillTestFor(spec.skill, spec.modifier ?? 0);
  if (spec.test === "strength") return strengthTest(spec.modifier ?? 0);
  if (spec.test === "hook") return hookTest(spec.modifier ?? 0, maneuverName);
  if (spec.defense) return defenseTest(spec.defense, spec.modifier ?? 0);
  throw new Error(`Unknown maneuver roll ${JSON.stringify(spec)}`);
}

/** Roll what was prepared with the Foundry dice for the actor: the same title and target, the roll, its outcome and the note of an outcome an effect forced. */
async function rollPrepared(prepared, actor) {
  const { roll, level, note } = await rollD100(prepared.target, actor, prepared.scopes);
  return { ...prepared, roll, level, note };
}

/** Is the maneuver offered to this attacker? */
function isOffered(maneuver, actor) {
  const need = maneuver.requires;
  if (!need) return true;
  if (need.weapon === "hook") return !!findHook(actor);
  if (need.ownStatus) return !!actor.statuses?.has(need.ownStatus);
  return true;
}

// ---------- The chat card ----------

/** The numbers of a roll that the card keeps (the dice themselves are on the message), and who rolled it: what the result card shows next to the answer. */
export const kept = ({ title, target, roll, level, note = "" }, actor) => ({ name: actor.name, title, target, roll: roll.total, level, note });

/** The HTML of the attempt card: the sentence, the attacker's roll if there is one (`kept` numbers), what comes after it (HTML, the verdict of a failed attempt) and a button per answer of the target. */
export function attemptCardHtml(sentence, attempt, buttons, after = "") {
  return cardHtml({ cls: "sm-maneuver-card", title: esc(sentence), body: (attempt ? testBlock(attempt) : "") + after, buttons });
}

/** A roll block of the result card, titled "Name (what they rolled)" as in the combat result card; a roll kept without a name keeps its plain title. */
const namedBlock = (roll) => testBlock(roll.name ? { ...roll, title: `${roll.name} - ${roll.title}` } : roll);

/** The HTML of the result card of an answer: the attacker's roll (when the attempt card kept it) and the target's (none when it gave in), side by side as in the combat result card, then the lines of the verdict. The rolls are `kept` numbers; the lines are HTML-safe. */
export function answerCardHtml(attempt, answer, lines = [], opportunityHtml = []) {
  const blocks = [attempt ? namedBlock(attempt) : "", answer ? namedBlock(answer) : ""].filter(Boolean).join(cardSep);
  return cardHtml({ cls: "result-card", body: `${blocks}${lines.length ? `${cardSep}${lines.map(line => cardLine(line)).join("")}` : ""}${opportunityHtml.join("")}` });
}

/**
 * The Attacker's / Defender's Opportunity lines of a maneuver, by the same rule as an attack (rules/outcome.mjs opportunity): a Critical Success of the attacker is its Opportunity, a Critical Failure of the attacker (or a Critical Success of the target's answer) is the defender's. Same card line and "initiate" button as an attack card.
 *
 * @param {{name: string}} attacker who tried the maneuver
 * @param {{name: string}} target who it was aimed at
 * @param {string} attackLevel the attempt's outcome level
 * @param {string|null} answerLevel the answer's, null when the target gave in or had no roll
 * @returns {string[]} HTML-safe card pieces, empty when nobody has the Opportunity
 */
const opportunityLines = (attacker, target, attackLevel, answerLevel) => taLines(opportunity(attackLevel, answerLevel), attacker, target);

/**
 * Post the chat card of an attempted maneuver, with the attacker's roll and a button per answer of the target; a failed attempt says so and has no buttons. The flag lets wireManeuverCard find the maneuver again, and keeps the attacker's roll for the result card.
 *
 * @param {object} attempt the attacker's rolled maneuver ({ title, target, roll, level })
 */
function postManeuverCard(actor, target, maneuver, attempt) {
  const failed = attemptFailed(attempt.level);
  // A target too strong for the maneuver withstands without a roll: no answers to offer.
  const withstood = !failed && isImmovable(maneuver, target.actor?.system.attributes?.str?.effective);
  const buttons = failed || withstood ? "" : maneuver.answers
    .map(answer => `<button type="button" data-sm-maneuver="${esc(answer.id)}">${esc(t(answer.label))}</button>`)
    .join("");
  const numbers = kept(attempt, actor);
  const sentence = T("attempted", { actor: actor.name, maneuver: t(maneuver.name), target: target.name });
  let verdict = "";
  if (failed) verdict = String(cardText("SCARMARK.Maneuver.attemptFailed", { actor: actorName(actor.name) }));
  else if (withstood) verdict = String(cardText("SCARMARK.Maneuver.immovable", { target: actorName(target.name) }));
  const content = attemptCardHtml(sentence, numbers, buttons, verdict ? `${cardLine(verdict)}${opportunityLines(actor, target, attempt.level, null).join("")}` : "");
  return speak(actor, content, {
    rolls: [attempt.roll],
    flags: { [FLAGS.scope]: { [FLAGS.maneuver]: { maneuver: maneuver.id, actorUuid: actor.uuid, targetUuid: target.actor?.uuid ?? null, attempt: numbers } } }
  });
}

/** The actor the maneuver was aimed at, if the user may act for it. */
function maneuverTarget(flag) {
  if (!flag?.targetUuid) throw new Error(T("noTargetSaved"));
  const actor = fromUuidSync(flag.targetUuid);
  if (!actor || actor.documentName !== "Actor") throw new Error(T("targetGone"));
  if (!actor.isOwner) throw new Error(T("notPermitted", { name: actor.name }));
  return actor;
}

/** Take a status off the attacker (breaking free), through the GM when the one who answered does not own them. Returns whether it was taken off. */
async function releaseStatus(actor, id) {
  const ids = actor?.effects.filter(effect => effect.statuses.has(id)).map(effect => effect.id) ?? [];
  return ids.length ? removeActorEffects(actor, ids) : false;
}

/**
 * What a win of the attacker does (config/maneuvers.mjs `wins`): the status of the target, the line of the result card, a status taken off the attacker. Returns the lines of the card (HTML).
 */
async function applyWin(maneuver, target, attacker) {
  const wins = maneuver.wins ?? {};
  const lines = [];
  if (await putStatus(target, wins.status)) lines.push(cardText("SCARMARK.Maneuver.statusNow", { actor: actorName(target.name), status: statusName(wins.status) }));
  if (wins.release && await releaseStatus(attacker, wins.release)) lines.push(cardText("SCARMARK.Maneuver.released", { actor: actorName(attacker.name), status: statusName(wins.release) }));
  if (wins.line) lines.push(cardText(`SCARMARK.Maneuver.win.${wins.line}`, { actor: actorName(target.name) }));
  return lines;
}

/** The target answers: the roll is asked (modifier dialog) and rolled, or the target gives in; the result card shows both rolls, who won and what happened. */
async function answer(flag, answerSpec) {
  const target = maneuverTarget(flag);
  const maneuver = byId(flag.maneuver);
  let rolled = null;
  if (answerSpec.roll) {
    const prepared = await rollFor(answerSpec.roll, maneuver.name)(target);
    if (!prepared) return undefined;
    rolled = await rollPrepared(prepared, target);
  }
  const attackerName = flag.attempt?.name ?? fromUuidSync(flag.actorUuid)?.name ?? "";
  const attempt = flag.attempt && { ...flag.attempt, name: attackerName };
  const winner = maneuverWinner(flag.attempt?.level, rolled?.level ?? null);
  const lines = [];
  if (!rolled) lines.push(cardText("SCARMARK.Maneuver.gaveIn", { target: actorName(target.name) }));
  lines.push(cardText(winner === "attacker" ? "SCARMARK.Maneuver.attackerWins" : "SCARMARK.Maneuver.defenderWins", { attacker: actorName(attackerName), target: actorName(target.name), maneuver: t(maneuver.name) }));
  if (winner === "attacker") lines.push(...await applyWin(maneuver, target, fromUuidSync(flag.actorUuid)));
  // An older card kept no attempt: nothing to judge an Opportunity by.
  const chances = flag.attempt ? opportunityLines(fromUuidSync(flag.actorUuid) ?? { name: attackerName }, target, flag.attempt.level, rolled?.level ?? null) : [];
  await speak(target, answerCardHtml(attempt, rolled && kept(rolled, target), lines, chances), { rolls: rolled ? [rolled.roll] : [] });
  // After the result card that causes it. Its failure is only reported: the answer is posted, so the buttons must stay off.
  if (winner === "attacker" && maneuver.wins?.stumbleOnCritical && flag.attempt?.level === "cs") {
    await rollFumbleStumble(target, "stumble").catch(error => {
      console.error("Scarmark | the Stumble test of a maneuver failed", error);
      ui.notifications.error(error.message);
    });
  }
  return true;
}

const wired = new WeakSet();

/** Wire the buttons of a maneuver chat card (call from renderChatMessageHTML). */
export function wireManeuverCard(message, element) {
  const flag = element instanceof HTMLElement && cardFlag(message);
  if (!flag || wired.has(element)) return;
  wired.add(element);

  element.addEventListener("click", (event) => {
    const button = event.target.closest?.("[data-sm-maneuver]");
    if (!button) return;
    event.preventDefault();
    // A card posted before the answers had ids keeps a number here: its button is gone.
    const spec = byId(flag.maneuver)?.answers.find(entry => entry.id === button.dataset.smManeuver);
    if (!spec) return ui.notifications.warn(T("buttonGone"));
    // One answer per card on this client: the buttons go quiet once one is picked.
    const setDisabled = (off) => { for (const other of element.querySelectorAll("[data-sm-maneuver]")) other.disabled = off; };
    setDisabled(true);
    Promise.resolve()
      .then(() => answer(flag, spec))
      .then((posted) => { if (!posted) setDisabled(false); })
      .catch((error) => {
        setDisabled(false);
        console.error("Scarmark | maneuver", { error, actorUuid: flag.actorUuid, targetUuid: flag.targetUuid });
        ui.notifications.error(error?.message || T("failed"));
      });
  });
}

// ---------- The combat helper column ----------

/** Register the maneuvers as a column of the combat helper dialog, and the hook that prefills the roll dialogs they open (call once, at ready). */
export function registerManeuvers() {
  Hooks.on("renderApplicationV2", prefillDialog);
  registerCombatColumn("maneuvers", {
    title: T("columnTitle"),
    order: 100,
    keepOpen: true,
    entries: (actor) => sorted()
      .filter(maneuver => isOffered(maneuver, actor))
      .map(maneuver => ({
        id: maneuver.id,
        name: t(maneuver.name),
        img: maneuver.img ?? "icons/svg/combat.svg",
        tooltip: game.i18n.format(maneuver.description, maneuverTextValues(maneuver.id))
      })),
    async run(actor, target, id) {
      const maneuver = byId(id);
      if (!maneuver) throw new Error(T("notFound"));
      const prepared = await rollFor(maneuver.use, maneuver.name)(actor);
      if (!prepared) return;   // the modifier dialog was closed: nothing was attempted
      await postManeuverCard(actor, target, maneuver, await rollPrepared(prepared, actor));
    }
  });
}
