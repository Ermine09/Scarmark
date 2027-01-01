/** The tooltip of a trap on the map: whether it is armed and who knows about it. */
import { isArmed } from "../rules/index.mjs";
import { TRAP_ACTOR_TYPE } from "../config/index.mjs";
import { localize } from "./i18n.mjs";
import { userOfEntry, userEntry } from "./trap-knowledge.mjs";

let tip = null;

const hide = () => { tip?.remove(); tip = null; };

/** Only the GM and those who know the trap: everybody sees a rigged item, and the tooltip must not give it away. */
const mayRead = (actor, user) => user.isGM || (actor.system.knownBy ?? []).some(entry => entry === userEntry(user.id) || fromUuidSync(entry)?.testUserPermission?.(user, "OWNER") === true);

/** The name of an entry of `knownBy`; null when what it names is gone. */
function knowerName(entry) {
  const user = userOfEntry(entry);
  if (!user) return fromUuidSync(entry)?.name ?? null;
  return user.isGM ? localize("SCARMARK.Trap.tip.unowned") : user.name;
}

function show(token) {
  const actor = token.actor;
  if (actor?.type !== TRAP_ACTOR_TYPE || !mayRead(actor, game.user)) return;
  const names = (actor.system.knownBy ?? []).map(knowerName).filter(Boolean);
  const lines = [
    actor.name,
    localize(isArmed(actor.system) ? "SCARMARK.Trap.tip.armed" : "SCARMARK.Trap.tip.unarmed"),
    `${localize("SCARMARK.Trap.tip.knownBy")}: ${names.join(", ") || localize("SCARMARK.Trap.tip.nobody")}`
  ];
  tip = document.createElement("div");
  tip.className = "sm-trap-tooltip";
  // textContent: names are written by users.
  for (const line of lines) tip.appendChild(document.createElement("div")).textContent = line;
  const { x, y } = canvas.clientCoordinatesFromCanvas({ x: token.document.x + token.w, y: token.document.y });
  Object.assign(tip.style, { left: `${x + 8}px`, top: `${y}px` });
  document.body.appendChild(tip);
}

export function registerTrapTooltip() {
  Hooks.on("hoverToken", (token, hovered) => {
    hide();
    if (hovered) show(token);
  });
  for (const hook of ["canvasPan", "canvasTearDown", "deleteToken"]) Hooks.on(hook, hide);
}
