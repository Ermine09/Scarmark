/** While a combat runs, a player cannot move a token of that combat out of its turn, or after attacking in it (rules/turn-movement.mjs mayMoveNow), unless the GM allows the move when asked; a GM always can. Off with the world setting "Lock movement out of turn". The check runs on the client that moves the token, before the move is written. */
import { movedBy } from "../helpers/carrying.mjs";
import { SYSTEM_ID, SETTINGS, QUERIES } from "../constants.mjs";
import { mayMoveNow, mayMoveWithMove } from "../rules/index.mjs";
import { warn } from "../helpers/notify.mjs";
import { localize } from "../helpers/i18n.mjs";
import { askYesNo } from "../helpers/confirm.mjs";
import { documentFor, gmDoes } from "../helpers/gm-relay.mjs";
import { actingCombatant, surpriseOf, hasAttacked } from "../helpers/combat/turn.mjs";

/** The running combat (started, or in its surprise round) the token fights in, or null. Found by its combatant: a combat need not be linked to the scene, and another one may run on it. */
export const combatOf = (token) => game.combats?.find(combat => (combat.started || surpriseOf(combat)) && combat.combatants.some(c => c.tokenId === token.id && (c.sceneId ?? combat.scene?.id) === token.parent?.id)) ?? null;

/** Tokens whose move the GM is being asked about: one question at a time. */
const pending = new Set();

/** Whether the setting is on (true when it cannot be read). */
function enabled() {
  try { return game.settings.get(SYSTEM_ID, SETTINGS.lockMovementOutOfTurn) !== false; }
  catch { return true; }
}

/** The player's move is held: say why and ask the GM to decide. */
async function requestMove(token, { x = token.x, y = token.y }, attacked) {
  if (pending.has(token.uuid)) return;
  pending.add(token.uuid);
  warn(attacked ? "SCARMARK.Combat.noFleeing" : "SCARMARK.Combat.notYourTurn", { name: token.name });
  const payload = { uuid: token.uuid, x, y };
  await gmDoes(approveMove, QUERIES.approveMove, payload).finally(() => pending.delete(token.uuid));
}

/** GM side of the question (registered in queries.mjs): move the token when the GM says yes. */
export async function approveMove({ uuid, x, y } = {}) {
  const token = await documentFor(uuid, document => document?.documentName === "Token" && Number.isFinite(x) && Number.isFinite(y));
  const combat = combatOf(token);
  const key = combat && hasAttacked(token, combat) ? "SCARMARK.Combat.askMoveAfterAttack" : "SCARMARK.Combat.askMoveOutOfTurn";
  if (await askYesNo({ title: localize("SCARMARK.Combat.askMoveTitle"), text: localize(key, { name: token.name }) })) await token.update({ x, y });
  return true;
}

/** preUpdateToken: hold a change of the position out of turn or after an attack (false stops it) and ask the GM. */
function refuseOutOfTurn(token, changes) {
  if (!movedBy(changes)) return true;
  const combat = combatOf(token);
  const isCurrent = Boolean(combat) && actingCombatant(combat)?.tokenId === token.id;
  const attacked = isCurrent && hasAttacked(token, combat);
  const allowed = mayMoveNow({ enabled: enabled(), isGM: game.user.isGM, started: Boolean(combat), inCombat: Boolean(combat), isCurrent, attacked });
  if (!allowed) requestMove(token, changes, attacked);
  return allowed;
}

/** preUpdateToken: refuse a change of the position of a token whose actor has no Move left (Move 0), unless it is a rider following its carrier (the carrying hooks write that move). */
function refuseNoMove(token, changes, options) {
  if (options?.scarmarkCarry || (!movedBy(changes))) return true;
  const allowed = mayMoveWithMove({ isGM: game.user.isGM, move: token.actor?.system?.move });
  if (!allowed) warn("SCARMARK.Combat.noMove", { name: token.name });
  return allowed;
}

/** Register the hooks (called when the module loads). */
export function registerTurnMovement() {
  Hooks.on("preUpdateToken", refuseNoMove);
  Hooks.on("preUpdateToken", refuseOutOfTurn);
}
