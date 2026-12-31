/** What Scarmark adds to the sidebar combat tracker: every creature of the scene (greyed out until it fights), the sword that adds or removes it, the round it joined in and the surprise attack button. */

import { FLAGS } from "../../constants.mjs";
import { localize } from "../i18n.mjs";
import { isActiveGM } from "../gm-relay.mjs";
import { declareSurprise } from "./turn.mjs";

/** A token that can fight: a creature, not a pile, chest or trap. */
const canFight = (token) => Boolean(token.actor?.system?.attributes);

/** The creatures of the viewed scene that are not in the combat; a player is not shown hidden ones. */
export function benchTokens(combat) {
  const fighting = new Set(combat?.combatants.map(c => c.tokenId));
  return canvas.scene?.tokens.filter(token => canFight(token) && !fighting.has(token.id) && (game.user.isGM || !token.hidden)) ?? [];
}

/** Whether an update of a token changes how the combat lists show it (moving does not). */
export const changesListing = (changes) => ["hidden", "name", "texture"].some(key => key in changes);

/** An element with classes and, optionally, a text (set as text, never as HTML). */
function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** An icon button with a tooltip. */
function iconButton(icon, key, onClick) {
  const button = element("button", `inline-control combatant-control icon fa-solid ${icon}`);
  button.type = "button";
  button.dataset.tooltip = button.ariaLabel = localize(key);
  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    onClick();
  });
  return button;
}

/** Put a token into the combat of the scene, making the combat when there is none. */
export async function join(combat, token) {
  const target = combat ?? await CONFIG.Combat.documentClass.create({ scene: token.parent.id, active: true });
  await target.createEmbeddedDocuments("Combatant", [{ tokenId: token.id, sceneId: token.parent.id, actorId: token.actorId, hidden: token.hidden }]);
}

/** A greyed row of a token that is not fighting. */
function benchRow(combat, token) {
  const row = element("li", "combatant sm-bench flexrow");
  const image = element("img", "token-image");
  image.src = token.texture.src;
  image.alt = "";
  const name = element("div", "token-name flexcol");
  name.append(element("strong", "name", token.name));
  if (game.user.isGM) name.append(iconButton("fa-sword", "SCARMARK.Combat.join", () => join(combat, token)));
  row.append(image, name);
  return row;
}

/** renderCombatTracker: safe to run again over its own additions. */
function decorate(app, html) {
  const list = html.querySelector("ol.combat-tracker");
  if (!list || !canvas.scene) return;
  for (const old of html.querySelectorAll(".sm-bench, .sm-added")) old.remove();
  const combat = app.viewed ?? null;
  for (const row of list.querySelectorAll("li.combatant[data-combatant-id]")) {
    const combatant = combat?.combatants.get(row.dataset.combatantId);
    if (!combatant) continue;
    const joined = combatant.getFlag(FLAGS.scope, FLAGS.joinedRound) ?? 1;
    row.querySelector(".token-name .name")?.append(element("small", "sm-added sm-joined", localize("SCARMARK.Combat.joinedSince", { round: joined })));
    if (game.user.isGM) row.querySelector(".combatant-controls")?.prepend(iconButton("fa-sword sm-added active", "SCARMARK.Combat.leave", () => combatant.delete()));
  }
  for (const token of benchTokens(combat)) list.append(benchRow(combat, token));
  if (game.user.isGM && combat && !combat.started && combat.combatants.size) {
    const button = element("button", "sm-added", localize("SCARMARK.Combat.surprise"));
    button.type = "button";
    button.addEventListener("click", () => declareSurprise(combat));
    list.before(button);
  }
}

/** deleteCombatant: remember on the token when it joined, so leaving and rejoining does not restart its fatigue count. */
async function rememberJoined(combatant) {
  if (!isActiveGM() || !combatant.parent || !combatant.token) return;
  await combatant.token.setFlag(FLAGS.scope, FLAGS.leftCombat, { combat: combatant.parent.id, round: combatant.getFlag(FLAGS.scope, FLAGS.joinedRound) ?? 1 });
}

/** Register the hooks of the tracker. */
export function registerCombatTracker() {
  Hooks.on("renderCombatTracker", decorate);
  Hooks.on("deleteCombatant", rememberJoined);
  for (const hook of ["createToken", "deleteToken", "canvasReady"]) Hooks.on(hook, () => ui.combat?.render());
  Hooks.on("updateToken", (token, changes) => { if (changesListing(changes)) ui.combat?.render(); });
}
