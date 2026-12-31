/**
 * What a trap does (docs/TRAPS.md "The flow"), on the client of the player who meets it: by its region (handleTrapEvent), a double click on its token (tryDisarm) or opening a rigged thing (inspectTrap). The GM side: helpers/trap-actors.mjs.
 */
import { FLAGS, QUERIES } from "../constants.mjs";
import { REGION_EVENTS, ACTION_TRIGGER_GOES_OFF, ACTION_KIND_MESSAGE, ACTION_KIND_INJURY, ACTION_KIND_EFFECT, TRAP_KIND_RIGGED, TRAP_STEPS } from "../config/index.mjs";
import { whoMatches, goesOff, isArmed, momentActions, spotRoll, avoidRoll, disarmRoll, behaviorRows, inspectedRows, pickedUpRows, spendsAfterCatch, unarmsAfterCatch, resultOf, triggerOf, trapBase, getPath, disarmNeedsRoll, disarmAward, walksThroughTraps } from "../rules/index.mjs";
import { actorOfOwnEvent, counts, pauseGame } from "./region-triggers.mjs";
import { runActions, collectActions, postActions, rollActionTest, rollTestInto } from "./item-actions.mjs";
import { newRun, addCard } from "./actions/shared.mjs";
import { postRun } from "./actions/cards.mjs";
import { knowsTrap, placedByMe } from "./trap-knowledge.mjs";
import { speak, cardHtml, cardLine } from "./chat.mjs";
import { esc } from "./escape.mjs";
import { warn } from "./notify.mjs";
import { doOrAskGM, gmDoes, gmAnswers } from "./gm-relay.mjs";
import { patrolSettings } from "./patrol-settings.mjs";
import { takerCharacter } from "./characters.mjs";
import { claimTokenDoubleClick } from "./token-double-click.mjs";
import { isTrapActor, learnTrap, spendTrap, unarmTrap, requestTakeTrap, spendRiggedTrap } from "./trap-actors.mjs";
import { askYesNo, askChoice } from "./confirm.mjs";

/**
 * The behavior of a trap as the item the action runner reads (runActions). Entry names are left out: a player could not write them on the GM's trap.
 */
const rowDocument = (trap, row, actions = row.actions) => ({
  isTrap: true,
  documentName: "Actor",
  type: trap.type,
  id: trap.id,
  uuid: trap.uuid,
  name: trap.name,
  img: trap.img,
  parent: null,
  isOwner: trap.isOwner,
  effects: trap.effects,
  system: { actions: actions ?? [] },
  getFlag: (...args) => trap.getFlag(...args),
  setFlag: async () => undefined
});

/** The settings of a trap on its document: the system of a trap actor, `system.trap` of a rigged container or item (rules/trap-actors.mjs trapBase). */
const settingsOf = (document) => getPath(document, trapBase(document.documentName, document.type)) ?? {};

/** The order of what one result of a trap does on its card: what it says, the wounds, then the effects. */
const RESULT_ORDER = [ACTION_KIND_MESSAGE, ACTION_KIND_INJURY, ACTION_KIND_EFFECT];

/** The character noticed the trap: it and its player know it from now on (the trap does not go off for them, and its token is drawn for that player). Through the GM for a player. */
async function noticed(trap, tokenUuid, actor) {
  if (!tokenUuid) return;
  await gmAnswers(learnTrap, QUERIES.learnTrap, { tokenUuid, actorUuid: actor.uuid, userId: game.user.id });
}

/** The roll of a step of a trap on the card of `run`: its test, modifier and tier (rules/trap-actors.mjs spotRoll, avoidRoll, disarmRoll). Gives the level of the outcome, or null when the character cannot take the test. */
async function rollStep(run, step, row, settings) {
  const { test, difficulty } = row.notice ?? {};
  const roll = { spot: () => spotRoll(test, difficulty, settings.spotTier), avoid: () => avoidRoll(settings), disarm: () => disarmRoll(settings) }[step]();
  return rollTestInto(run, roll.test, roll.modifier, roll.multiplier, roll.floor);
}

/** How a disarm turned out: "perfect" (no roll was needed: the trap comes back whole), "blueprint" (a critical success), "parts", "caught" (it goes off on the character) or "nothing". */
const disarmWay = ({ perfect, level, result }) => {
  if (perfect) return "perfect";
  if (result.then === "disarmed") return level === "cs" ? "blueprint" : "parts";
  return result.then === "caught" ? "caught" : "nothing";
};

/** What the flow gives when nobody was caught and nothing was disarmed. */
const STOPPED = { state: "stopped" };

/**
 * A trap goes off on `actor`: each roll followed by what its result says and does, on one card. A result leads only forward (config/traps.mjs TRAP_THEN); a disarm roll at disarm tier 0 is not rolled and always works.
 *
 * @param {object} o
 * @param {"spot"|"avoid"|"disarm"} [o.from] the first roll (who knows the trap skips the spot roll)
 * @param {{step: string, level: string}|null} [o.forced] the first result, already rolled (a disarm that went wrong)
 * @param {string|null} [o.tokenUuid] the trap's token (a rigged container or item has none)
 * @param {string} [o.intro] the key of SCARMARK.TrapActor that opens the card: what the character did
 * @param {() => Promise<void>} [o.learn] makes the character know the trap (default: written on the trap's token)
 * @param {() => Promise<boolean>} [o.decide] asked between noticing and avoiding; false stops there
 * @returns {Promise<{state: "caught"|"stopped"|"disarmed", way?: string}>} `way`: how it was disarmed (disarmWay)
 */
async function goOff(trap, row, actor, { from = "spot", forced = null, tokenUuid = null, intro = "setOff", learn = () => noticed(trap, tokenUuid, actor), decide = null }) {
  const settings = settingsOf(trap);
  const run = newRun(actor);
  run.inOrder = true;
  addCard(run, `SCARMARK.TrapActor.${intro}`, { actor: actor.name, trap: trap.name });
  const done = [];
  let learns = false;
  let outcome = null;
  let step = forced?.step ?? from;
  while (!outcome) {
    if (step === "disarm" && !forced && !disarmNeedsRoll(settings.disarmTier)) {
      outcome = { state: "disarmed", way: "perfect" };
      break;
    }
    const level = forced ? forced.level : await rollStep(run, step, row, settings);
    const result = resultOf(row, step, level);
    const actions = momentActions(row.actions, [result.slot]);
    if (actions.length) done.push(await collectActions(rowDocument(trap, row, actions), ACTION_TRIGGER_GOES_OFF, { actor, run, first: RESULT_ORDER }));
    learns ||= result.learn;
    if (TRAP_STEPS.indexOf(result.then) <= TRAP_STEPS.indexOf(step)) {
      if (result.then === "disarmed") outcome = { state: "disarmed", way: disarmWay({ level, result }) };
      else outcome = result.then === "caught" ? { state: "caught" } : STOPPED;
    } else if (decide && step === "spot" && result.then === "avoid" && !(await decide())) {
      // Noticed, and the character chose not to go on: they have seen it.
      learns = true;
      outcome = STOPPED;
    } else step = result.then;
  }
  if (learns) await learn();
  // One card for the whole trap, also when no result did anything.
  if (done.length) await postActions(done);
  else await postRun(ACTION_TRIGGER_GOES_OFF, rowDocument(trap, row, []), run);
  return outcome;
}

/** goOff, with an error logged and read as "stopped", so what the character was doing goes on. A trap with nothing to go off only says what they did (`intro`). */
async function setOff(trap, row, character, o) {
  if (!row) {
    await sayDone(character, trap, o.intro);
    return STOPPED;
  }
  try {
    return await goOff(trap, row, character, o);
  } catch (err) {
    console.error("Scarmark | a trap failed to go off", err);
    return STOPPED;
  }
}

/** What a trap on the map does after it caught somebody (`after`), through the GM for a player. */
async function afterCatch(trap, tokenUuid) {
  const payload = { tokenUuid, userId: game.user.id };
  if (spendsAfterCatch(trap.system.after)) await gmDoes(spendTrap, QUERIES.spendTrap, payload);
  else if (unarmsAfterCatch(trap.system.after)) await gmDoes(unarmTrap, QUERIES.unarmTrap, payload);
}

/** Take a trap off the map into the character's inventory; `mode` as in takeTrap. Whether it worked (a refusal is told). */
async function take(trap, tokenUuid, character, mode) {
  const answer = await requestTakeTrap({ tokenUuid, targetUuid: character.uuid, mode });
  if (answer && !answer.ok) warn(`SCARMARK.TrapActor.refused.${answer.reason}`, { trap: trap.name });
  return answer?.ok === true;
}

/** The card line of what a disarm gave (disarmAward). */
const AWARD_TEXT = { item: "disarmed", parts: "disarmedParts", blueprint: "disarmedBlueprint", defused: "defused" };

/** A trap on the map was disarmed: the character gets what that gives, and the card says so. */
async function takeDisarmed(trap, tokenUuid, character, way) {
  const award = disarmAward(trap.system.kind, way);
  if (await take(trap, tokenUuid, character, award)) await sayDone(character, trap, AWARD_TEXT[award]);
}

/**
 * A region event reached the region of a trap: it goes off when this user moved the token, the event is the one its trigger waits for, the token is one it is for (`who`) and its actor does not know the trap.
 *
 * @param {RegionBehavior} behavior its `system.row` is the id of the trap's behavior; its region's flag (FLAGS.trapToken) names the trap's token
 * @param {{name: string, user: User, data: {token: TokenDocument}}} event
 */
export async function handleTrapEvent(behavior, event) {
  if (!REGION_EVENTS.includes(event.name)) return;
  const actor = actorOfOwnEvent(event);
  if (!actor) return;
  // A patrolling guard with Nehmotnost walks through traps without setting them off (docs/PATROLS.md).
  if (walksThroughTraps(event.data?.token?.getFlag?.(FLAGS.scope, FLAGS.patrol), patrolSettings(event.data?.token))) return;
  const tokenUuid = behavior.parent?.getFlag(FLAGS.scope, FLAGS.trapToken);
  const trap = tokenUuid ? fromUuidSync(tokenUuid)?.actor : null;
  // A trap never sets off a trap: its token lying in another trap's region is no one who steps on it.
  if (!isTrapActor(trap) || isTrapActor(actor) || knowsTrap(trap, actor)) return;
  const row = trap.system.behaviors?.[behavior.system.row];
  if (!row || !counts(behavior, event, triggerOf(trap.system, row)) || !whoMatches(row.who, actor) || !goesOff(trap.system, row, actor.uuid)) return;
  if (row.pause) await pauseGame();
  const { state, way } = await setOff(trap, row, actor, { tokenUuid });
  if (state === "caught") await afterCatch(trap, tokenUuid);
  else if (state === "disarmed") await takeDisarmed(trap, tokenUuid, actor, way);
}

/** Say on a card what a character did to a trap (a lang key of SCARMARK.TrapActor). */
const sayDone = (character, trap, key) => speak(character, cardHtml({ cls: "trap-card", title: esc(trap.name), body: cardLine(esc(game.i18n.format(`SCARMARK.TrapActor.${key}`, { actor: character.name, trap: trap.name }))) }));

/** Do the actions of one result in a run of their own: what a disarm that worked says and does, before the trap and its actions are gone. */
async function runResult(trap, row, character, slot) {
  const actions = momentActions(row.actions, [slot]);
  if (actions.length) await runActions(rowDocument(trap, row, actions), ACTION_TRIGGER_GOES_OFF, { actor: character });
}

/** The words and the icon of what a character came to do with a rigged item. */
const VERBS = {
  take: { ask: "riggedAskTake", go: "takeIt", icon: "fa-solid fa-hand" },
  open: { ask: "riggedAskOpen", go: "openIt", icon: "fa-solid fa-box-open" }
};

/** The question about a rigged item the character has seen through: `ask()` puts it (once, however often it is called) and gives `way`: "go" (take it, open it), "disarm", null when they closed it, undefined while it was not asked. */
function asker(trap, character, verb) {
  const { ask, go, icon } = VERBS[verb];
  const question = {
    way: undefined,
    async ask() {
      if (question.way === undefined) {
        question.way = await askChoice({
          title: trap.name,
          text: game.i18n.format(`SCARMARK.TrapActor.${ask}`, { actor: character.name, trap: trap.name }),
          choices: [
            { action: "go", label: game.i18n.localize(`SCARMARK.TrapActor.${go}`), icon },
            { action: "disarm", label: game.i18n.localize("SCARMARK.TrapActor.disarmIt"), icon: "fa-solid fa-screwdriver-wrench" }
          ]
        });
      }
      return question.way;
    }
  };
  return question;
}

/**
 * The disarm roll of a trap; none when it is `free` or at disarm tier 0 (`perfect`). Null when the character cannot take the test (they were told why, rolls.mjs).
 *
 * @returns {Promise<{perfect: boolean, level?: string, result?: object}|null>}
 */
async function rollDisarm(settings, row, character, { free }) {
  if (free || !disarmNeedsRoll(settings.disarmTier)) return { perfect: true };
  const { test, modifier, multiplier, floor } = disarmRoll(settings);
  const level = (await rollActionTest(character, test, modifier, multiplier, floor))?.level ?? null;
  return level === null ? null : { perfect: false, level, result: resultOf(row, "disarm", level) };
}

/** A disarm that did not work: its result, already rolled, on one card with what they did (no second roll). */
const botchedDisarm = (trap, row, character, { level }, tokenUuid = null) => setOff(trap, row, character, { tokenUuid, forced: { step: "disarm", level }, intro: level === "cf" ? "disarmSprung" : "disarmFailed" });

/** The first (and only) behavior of a trap, or undefined. */
const rowOf = (settings) => behaviorRows(settings)[0]?.[1];

/** Disarm a trap on the map: the roll, then what it gives or the hurt. No roll for the one who set it, nor for a trap that cannot go off. */
async function disarmToken(token, character) {
  const trap = token.actor;
  const tokenUuid = token.document.uuid;
  const row = rowOf(trap.system);
  const rolled = await rollDisarm(trap.system, row, character, { free: placedByMe(trap) || !isArmed(trap.system) });
  if (!rolled) return;
  const way = disarmWay(rolled);
  if (way === "caught" || way === "nothing") {
    const { state } = await botchedDisarm(trap, row, character, rolled, tokenUuid);
    if (state === "caught") await afterCatch(trap, tokenUuid);
    return;
  }
  if (rolled.result) await runResult(trap, row, character, rolled.result.slot);
  await takeDisarmed(trap, tokenUuid, character, way);
}

/**
 * A character takes a rigged item off the map (docs/TRAPS.md "A rigged item"): who knows it is rigged is asked first, who does not rolls the spot roll and is asked when it shows them the trap. They end up with the item unless they closed the question; the one who set it just takes it.
 */
async function pickUpRigged(token, character) {
  const trap = token.actor;
  const tokenUuid = token.document.uuid;
  const question = asker(trap, character, "take");
  const mine = placedByMe(trap);
  const known = mine || knowsTrap(trap, character);
  if (known && !(await question.ask())) return;
  if (question.way === "disarm") return disarmToken(token, character);
  const row = mine ? undefined : pickedUpRows(trap.system)[0]?.[1];
  const { state } = await setOff(trap, row, character, { tokenUuid, from: known ? "avoid" : "spot", intro: "takes", decide: async () => (await question.ask()) === "go" });
  if (question.way === "disarm") return disarmToken(token, character);
  if (question.way === null) return;
  const caught = state === "caught";
  // Unarmed on the map first, so the item is taken as it is now; a spent one is taken without its trap instead, for spending it would remove it from the map.
  if (caught && unarmsAfterCatch(trap.system.after)) await afterCatch(trap, tokenUuid);
  const defused = state === "disarmed" || (caught && spendsAfterCatch(trap.system.after));
  await take(trap, tokenUuid, character, defused ? "defused" : "item");
}

/**
 * A player double-clicked a trap token: their character disarms it after a yes; a rigged item can be taken as well (pickUpRigged).
 *
 * @param {Token} token the trap's token on the canvas
 */
export async function tryDisarm(token) {
  const trap = token.actor;
  const character = takerCharacter();
  if (!character) return warn("SCARMARK.Container.noTaker");
  if (trap.system.kind === TRAP_KIND_RIGGED) return pickUpRigged(token, character);
  const yes = await askYesNo({ title: trap.name, text: game.i18n.format("SCARMARK.TrapActor.disarmAsk", { actor: character.name, trap: trap.name }) });
  if (yes) await disarmToken(token, character);
}

/** The uuids of the rigged items and containers in a flag of the character (FLAGS.knownTraps, FLAGS.inspectedTraps). */
const listed = (actor, flag) => actor.getFlag(FLAGS.scope, flag) ?? [];

/** Put a rigged item or container on such a list. */
async function addListed(actor, flag, uuid) {
  const list = listed(actor, flag);
  if (!list.includes(uuid)) await actor.setFlag(FLAGS.scope, flag, [...list, uuid]);
}

/** Change the trap of a rigged item or container after it was disarmed or caught somebody: it comes off, or with `unarm` it stays unarmed. The owner does it at once, a player asks the GM. */
async function changeRigged(document, unarm = false) {
  const payload = { uuid: document.uuid, unarm, userId: game.user.id };
  await doOrAskGM(document, () => spendRiggedTrap(payload), QUERIES.spendRiggedTrap, payload);
}

/** The trap of a rigged item or container was disarmed. */
async function defuse(document, character) {
  await changeRigged(document);
  await sayDone(character, document, "defused");
}

/** What a rigged item or container does after its trap went off on the character (setOff): its `after` when it caught them, and it comes off when they disarmed it. */
async function settleRigged(document, character, { state }) {
  const { after } = settingsOf(document);
  if (state === "disarmed") await defuse(document, character);
  else if (state === "caught" && spendsAfterCatch(after)) await changeRigged(document);
  else if (state === "caught" && unarmsAfterCatch(after)) await changeRigged(document, true);
}

/** Disarm a rigged item or container the character knows is rigged: the roll, then the trap comes off it or hurts them. */
async function disarmDocument(document, character) {
  const settings = settingsOf(document);
  const row = rowOf(settings);
  const rolled = await rollDisarm(settings, row, character, { free: !isArmed(settings) });
  if (!rolled) return;
  const way = disarmWay(rolled);
  if (way === "caught" || way === "nothing") return settleRigged(document, character, await botchedDisarm(document, row, character, rolled));
  if (rolled.result) await runResult(document, row, character, rolled.result.slot);
  await defuse(document, character);
}

/** The character a player opens a rigged document with: the one that carries the item, or the player's own for a container (null, and told so, when they have none). */
function openerOf(document) {
  if (document.documentName !== "Actor") return document.isOwner && document.parent?.documentName === "Actor" ? document.parent : null;
  if (!game.user.character) warn("SCARMARK.Action.noCharacter");
  return game.user.character ?? null;
}

/**
 * A player opened the sheet of a rigged container or item (docs/TRAPS.md "A rigged item"): its trap goes off once for each character (flag inspectedTraps). Who knows it is rigged is asked first whether to open or disarm it.
 *
 * @param {Actor|Item} document a container actor, or a gear item
 */
export async function inspectTrap(document) {
  if (game.user.isGM || document.system?.isTrap !== true) return;
  const [entry] = inspectedRows(settingsOf(document), { container: document.documentName === "Actor" });
  const actor = entry ? openerOf(document) : null;
  if (!actor) return;
  const { uuid } = document;
  const been = listed(actor, FLAGS.inspectedTraps).includes(uuid);
  const knows = listed(actor, FLAGS.knownTraps).includes(uuid);
  if (been && !knows) return;
  const question = asker(document, actor, "open");
  if (knows) {
    if (!(await question.ask())) return;
    if (question.way === "disarm") return disarmDocument(document, actor);
    if (been) return;
  }
  // Written before the rolls, so opening the sheet again meanwhile does not set it off twice.
  await addListed(actor, FLAGS.inspectedTraps, uuid);
  const outcome = await setOff(document, entry[1], actor, { from: knows ? "avoid" : "spot", intro: "opens", learn: () => addListed(actor, FLAGS.knownTraps, uuid), decide: async () => (await question.ask()) === "go" });
  // They noticed it and did not open it: the avoid roll still waits for them.
  if (question.way === null || question.way === "disarm") await actor.setFlag(FLAGS.scope, FLAGS.inspectedTraps, listed(actor, FLAGS.inspectedTraps).filter(other => other !== uuid));
  if (question.way === "disarm") await disarmDocument(document, actor);
  else await settleRigged(document, actor, outcome);
}

/** Take over a player's double click on a trap token (the ready hook): it is a disarm attempt. The GM's double click opens the trap's sheet as before. Asked before the combat helper, which would attack it. */
export function registerTrapDisarm() {
  claimTokenDoubleClick({ owns: (token) => !game.user.isGM && isTrapActor(token.actor), run: (token) => { tryDisarm(token).catch(err => console.error("Scarmark | disarming a trap failed", err)); } }, { first: true });
}
