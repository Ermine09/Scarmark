/** Carrying: what the players see. Dropping a small token on a bigger one asks "climb on?"; the owner of the carrier answers on a chat card (let them, or refuse and both roll agility); the token HUD has "get down" and "shake off". */
import { SYSTEM_ID, FLAGS } from "../constants.mjs";
import { byGender, localizer } from "./i18n.mjs";
import { CARRY_MODES } from "../config/index.mjs";
import { maneuverWinner } from "../rules/index.mjs";
import { ridersOf, allRidersOf, ancestorsOf, carrierOf, mayCarry, setCarry, getDownStack, movedBy } from "./carrying.mjs";
import { attributeTestTarget } from "./dice/tests.mjs";
import { rollD100 } from "./dice/shared.mjs";
import { answerCardHtml, kept } from "./maneuvers.mjs";
import { cardHtml, speak, say, cardText, actorName } from "./chat.mjs";
import { esc } from "./escape.mjs";
import { warn } from "./notify.mjs";
import { pickButton } from "./alterations.mjs";
import { addTokenTool, paintToolIcon } from "./token-tools.mjs";
import { askYesNo } from "./confirm.mjs";

const T = localizer("SCARMARK.Carry");

/** Those of a stack (the token at its bottom and everybody on it) that the token may climb on. */
const carriersIn = (token, bottom) => [bottom, ...allRidersOf(bottom)].filter(other => mayCarry(token, other));

/** The token at the bottom of a stack whose area holds the middle of the token, with somebody in the stack to climb on. */
function carrierUnder(token, at = token) {
  const size = token.parent.grid.size;
  const x = at.x + token.width * size / 2;
  const y = at.y + token.height * size / 2;
  return token.parent.tokens.find(other => !carrierOf(other) && carriersIn(token, other).length && x >= other.x && x < other.x + other.width * size && y >= other.y && y < other.y + other.height * size) ?? null;
}

/** The player is asked whether to climb on the carrier (yes or no). Returns the mode of carrying, or null for no. */
async function askClimb(rider, carrier) {
  const yes = await askYesNo({ title: T("askTitle", { carrier: carrier.name }), text: T("ask", { rider: rider.name, carrier: carrier.name }), yes: T("yes"), no: T("no") });
  return yes ? CARRY_MODES[0] : null;
}

/** A rider is put on a carrier, and the chat says so. */
async function climbDone(rider, carrier, mode) {
  if (!await setCarry(rider, carrier, mode)) return false;
  await say(rider.actor, byGender(rider.actor, "SCARMARK.Carry.climbed", "SCARMARK.Carry.climbedF"), { rider: actorName(rider.name), carrier: actorName(carrier.name) });
  return true;
}

/** The rider asks the carrier: the card with the two buttons of the owner of the carrier. */
function postRequest(rider, carrier, mode) {
  const buttons = ["let", "refuse"].map(id => `<button type="button" data-sm-carry="${id}">${esc(T(`button.${id}`))}</button>`).join("");
  const content = cardHtml({ cls: "sm-carry-card", title: esc(T("request", { rider: rider.name, carrier: carrier.name })), buttons });
  return speak(rider.actor, content, { flags: { [SYSTEM_ID]: { [FLAGS.carry]: { sceneId: rider.parent.id, riderId: rider.id, carrierId: carrier.id, mode } } } });
}

/** The climb waiting for an answer: the token that moved onto another ({sceneId, riderId, carrierId}), or null. The icon of the scene controls shows it. */
let pending = null;

/** The tokens of the waiting climb, or null when one of them is gone or the climb is no longer possible. */
function pendingTokens() {
  const scene = pending && game.scenes.get(pending.sceneId);
  const rider = scene?.tokens.get(pending?.riderId);
  const carrier = scene?.tokens.get(pending?.carrierId);
  const carriers = rider && carrier ? carriersIn(rider, carrier) : [];
  return carriers.length ? { rider, carrier, carriers } : null;
}

/** Show the state of the climb icon: grey with nothing waiting, lit with a climb waiting. */
function paintIcon() {
  const button = ui.controls?.element?.querySelector?.('[data-tool="smClimb"]');
  if (!button) return;
  const tokens = pendingTokens();
  const down = tokens ? null : ridersToTakeDown()[0];
  const lit = Boolean(tokens || down);
  button.style.opacity = lit ? "1" : "0.35";
  button.style.color = lit ? "var(--color-warm-2, orange)" : "";
  button.style.boxShadow = lit ? "0 0 6px 1px var(--color-warm-2, orange)" : "";
  // One paw: plain while a climb can be made, crossed out while a click gets down.
  const title = tokens ? T("iconReady", { rider: tokens.rider.name, carrier: tokens.carrier.name }) : down ? T("iconDown", { rider: down.rider.name, carrier: down.carrier.name }) : T("iconIdle");
  paintToolIcon("smClimb", { icon: "fa-paw", crossed: !tokens && Boolean(down), title });
}

/** Put a climb on the icon, or take it off (nothing under the token any more). */
function setPending(next) {
  pending = next;
  paintIcon();
}

/** updateToken (the client that moved the token): the token landed on another, so the icon lights up; moving off again turns it grey. Nothing opens by itself. */
function onMoved(token, changes, options, userId) {
  if (userId !== game.user.id || options?.scarmarkCarry || !token.isOwner || !token.actor) return;
  if (!movedBy(changes)) return;
  // Where the token is going: at this point of the update the document may still hold the place it left.
  const carrier = carrierUnder(token, { x: changes.x ?? token.x, y: changes.y ?? token.y });
  if (carrier) setPending({ sceneId: token.parent.id, riderId: token.id, carrierId: carrier.id });
  else if (pending?.riderId === token.id) setPending(null);
}

/** A carried token that the user may take down: their own, or one on a carrier of theirs. */
const downable = (token) => { const carrier = carrierOf(token); return carrier && (token.isOwner || carrier.isOwner) ? { rider: token, carrier } : null; };

/** The ids of the tokens the user has selected. */
const selectedIds = () => canvas.tokens?.controlled.map(placeable => placeable.id) ?? [];

/** The carried tokens of the scene that the user may take down; those on a selected carrier first, when one is selected. */
function ridersToTakeDown() {
  const all = canvas.scene?.tokens.map(downable).filter(Boolean) ?? [];
  const chosen = new Set(selectedIds());
  // A selected token stands for its whole stack: the ones higher up are hidden and cannot be selected.
  const onChosen = all.filter(({ carrier }) => [carrier, ...ancestorsOf(carrier)].some(token => chosen.has(token.id)));
  return onChosen.length ? onChosen : all;
}

/** The whole stack of a rider gets down, and the chat says so for each. */
async function getDown(rider) {
  const bottom = ancestorsOf(rider).at(-1);
  if (!bottom) return;
  const pairs = allRidersOf(bottom).map(token => ({ token, carrier: carrierOf(token) }));
  if (!await getDownStack(rider)) return;
  for (const { token, carrier } of pairs) await say(token.actor, "SCARMARK.Carry.gotDown", { rider: actorName(token.name), carrier: actorName(carrier.name) });
}

/** The icon with no climb waiting: a stack gets down (with several stacks, the player picks which). */
async function getDownFromIcon() {
  const stacks = new Map(ridersToTakeDown().map(({ rider }) => [ancestorsOf(rider).at(-1), rider]));
  if (!stacks.size) return warn("SCARMARK.Carry.nothingWaiting");
  if (stacks.size === 1) return getDown([...stacks.values()][0]);
  const picked = await pickButton({ title: T("pickDown"), choices: [...stacks].map(([bottom, rider]) => ({ value: rider, label: `${allRidersOf(bottom).map(token => token.name).join(", ")} (${bottom.name})` })), cancel: T("no") });
  if (picked) await getDown(picked);
}

/** The icon is clicked: the question of the waiting climb, or, with none waiting, getting down. */
async function onIcon() {
  const tokens = pendingTokens();
  if (!tokens) return getDownFromIcon();
  const { rider, carriers } = tokens;
  // With a stack under the token the player picks whom to climb on: the ones on top are hidden, so they cannot be dropped on.
  const picked = carriers.length > 1 ? await pickButton({ title: T("pickCarrier"), choices: carriers.map(token => ({ value: token, label: carrierOf(token) ? `${token.name} (${carrierOf(token).name})` : token.name })), cancel: T("no") }) : null;
  const carrier = carriers.length > 1 ? picked : carriers[0];
  if (!carrier) return;
  const mode = carriers.length > 1 ? CARRY_MODES[0] : await askClimb(rider, carrier);
  if (!mode) return;
  setPending(null);
  // Whoever owns both (a player and the pet, the GM) needs nobody's leave.
  if (carrier.isOwner) await climbDone(rider, carrier, mode);
  else await postRequest(rider, carrier, mode);
}

/** getSceneControlButtons: the climb icon among the token tools. */
function addIcon(controls) {
  addTokenTool(controls, { name: "smClimb", title: T("iconIdle"), icon: "fa-paw", order: 90, onChange: () => { onIcon().catch(error => console.error("Scarmark | climbing on failed", error)); } });
}

/** The test of an attribute for a character, with the modifier dialog, as the kept numbers the result card shows (null when the dialog was closed). */
async function rollKept(token, attributeKey) {
  const test = await attributeTestTarget(token.actor, attributeKey);
  if (!test) return null;
  const { roll, level, note } = await rollD100(test.target, token.actor, test.scopes);
  return { roll, kept: kept({ title: test.title, target: test.target, roll, level, note }, token) };
}

/** A contest between a rider and its carrier (the roles name them in the result line, whoever attacks): the attacker rolls its attribute against the attribute of the defender; the attacker must succeed and beat the defender (rules/maneuvers.mjs maneuverWinner). Posts the result card; returns whether the attacker won (null when a dialog was closed). */
async function contest(attacker, attackerKey, defender, defenderKey, winLine, loseLine, { rider, carrier }) {
  const first = await rollKept(attacker, attackerKey);
  if (!first) return null;
  const second = await rollKept(defender, defenderKey);
  if (!second) return null;
  const won = maneuverWinner(first.kept.level, second.kept.level) === "attacker";
  const names = { rider: actorName(rider.name), carrier: actorName(carrier.name) };
  await speak(attacker.actor, answerCardHtml(first.kept, second.kept, [cardText(won ? winLine : loseLine, names)]), { rolls: [first.roll, second.roll] });
  return won;
}

/** The card buttons: the owner of the carrier lets the character on, or refuses and both roll agility. */
async function answerRequest(flag, id) {
  const scene = game.scenes.get(flag.sceneId);
  const rider = scene?.tokens.get(flag.riderId);
  const carrier = scene?.tokens.get(flag.carrierId);
  if (!rider || !carrier || !mayCarry(rider, carrier)) return warn("SCARMARK.Carry.gone");
  if (!carrier.isOwner) return warn("SCARMARK.Carry.notYours", { name: carrier.name });
  if (id === "let") return climbDone(rider, carrier, flag.mode);
  if (await contest(rider, "agl", carrier, "agl", byGender(rider.actor, "SCARMARK.Carry.climbWins", "SCARMARK.Carry.climbWinsF"), byGender(carrier.actor, "SCARMARK.Carry.climbFails", "SCARMARK.Carry.climbFailsF"), { rider, carrier })) await setCarry(rider, carrier, flag.mode);
}

/** Wire the buttons of a carry request card (renderChatMessageHTML): they show to the owner of the carrier only. */
function wireRequestCard(message, element) {
  const flag = message.getFlag(SYSTEM_ID, FLAGS.carry);
  if (!flag || !(element instanceof HTMLElement) || element.dataset.smCarryWired) return;
  element.dataset.smCarryWired = "1";
  // Only the owner of the carrier (the GM too) answers; for anybody else the card is just the question.
  const carrier = game.scenes.get(flag.sceneId)?.tokens.get(flag.carrierId);
  if (!carrier?.isOwner) for (const button of element.querySelectorAll("[data-sm-carry]")) button.parentElement.hidden = true;
  element.addEventListener("click", (event) => {
    const button = event.target.closest?.("[data-sm-carry]");
    if (!button) return;
    event.preventDefault();
    for (const other of element.querySelectorAll("[data-sm-carry]")) other.disabled = true;
    answerRequest(flag, button.dataset.smCarry).catch(error => console.error("Scarmark | carrying request failed", error));
  });
}

/** The carrier tries to shake a passenger off: strength against the agility of the passenger. */
async function shakeOff(carrier) {
  const riders = ridersOf(carrier);
  if (!riders.length) return;
  const rider = riders.length === 1 ? riders[0] : await pickButton({ title: T("pickRider"), choices: riders.map(token => ({ value: token, label: token.name })) });
  if (!rider) return;
  if (await contest(carrier, "str", rider, "agl", "SCARMARK.Carry.shakeWins", "SCARMARK.Carry.shakeFails", { rider, carrier })) await setCarry(rider);
}

/** A HUD button: an icon with a tooltip that runs the action. */
function hudButton(icon, label, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "control-icon";
  button.dataset.tooltip = label;
  button.setAttribute("aria-label", label);
  button.innerHTML = `<i class="fa-solid ${icon}"></i>`;
  button.addEventListener("click", (event) => {
    event.preventDefault();
    action().catch(error => console.error("Scarmark | carrying action failed", error));
  });
  return button;
}

/** renderTokenHUD: a carried token has "get down", a carrier with passengers has "shake off". */
function addHudButtons(hud, html) {
  const token = hud.object?.document;
  const column = html.querySelector(".col.left");
  if (!token || !column) return;
  const carrier = carrierOf(token);
  if (carrier && (token.isOwner || carrier.isOwner)) {
    column.append(hudButton("fa-person-falling", T("hudDown"), async () => { hud.close(); await getDown(token); }));
  }
  if (ridersOf(token).length && token.isOwner) column.append(hudButton("fa-hand", T("hudShake"), async () => { hud.close(); await shakeOff(token); }));
}

/** Register the hooks (called when the module loads). */
export function registerCarryingUi() {
  Hooks.on("updateToken", onMoved);
  Hooks.on("getSceneControlButtons", addIcon);
  Hooks.on("renderSceneControls", paintIcon);
  Hooks.on("scarmarkRidersChanged", paintIcon);
  Hooks.on("controlToken", paintIcon);
  Hooks.on("renderTokenHUD", addHudButtons);
  Hooks.on("renderChatMessageHTML", wireRequestCard);
}
