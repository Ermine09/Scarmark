/**
 * What a token looks like from outside: click a token that is not yours (anyone else's character or an NPC, for a player) and a small label over it stays until the next click (on the token again or anywhere else) and shows what a person looking at it would see, in up to three columns: the armor (on every place the outermost piece, and under the outer layer the one below it; one line per material, \"material: pieces\"), the equipped weapons not worn concealed (never missiles) and the containers carried (never the ones packed in another). Names only, no stats, nothing in \"(...)\" for weapons and containers, and no roman numeral at the end of a weapon name (\"Meč II\" is \"Meč\"). The GM gets no label.
 */
import { outermostArmor, withoutParens, withoutNumeral, weaponIsSeen, containerIsSeen } from "../rules/index.mjs";
import { isWornArmor } from "./combat/armor.mjs";

let label = null;

/** Is this actor one the user only looks at: the ones not owned by the user, for a player only (the GM gets no label). */
const isOnlooked = (actor) => Boolean(actor) && !game.user.isGM && !actor.isOwner;

/** The names of some items without their "(...)" parts (and whatever else `clean` takes off), each once. */
const namesOf = (items, clean = withoutParens) => [...new Set(items.map(item => clean(item.name)))];

/** The columns the onlooker sees on an actor: the armor (lines by material), the equipped weapons not worn concealed (never missiles) and the containers carried (never the ones packed in another). Empty columns are left out. */
const seenOn = (actor) => [
  ["armor", outermostArmor(actor.items.filter(item => isWornArmor(actor, item)))],
  ["weapons", namesOf(actor.items.filter(item => weaponIsSeen(item, Boolean(item.system.container && actor.items.get(item.system.container)))), withoutNumeral)],
  ["containers", namesOf(actor.items.filter(containerIsSeen))]
].filter(([, lines]) => lines.length);

const hide = () => { if (label) label.style.display = "none"; };

function show(token) {
  const columns = seenOn(token.actor);
  if (!columns.length) return hide();
  label ??= Object.assign(document.createElement("div"), { className: "scarmark sm-token-look" });
  if (!label.isConnected) document.body.append(label);
  // One short paragraph per group, its heading in front and the names run on, wrapping: a lot of armor takes a few lines, not a column.
  label.replaceChildren(...columns.map(([key, lines]) => {
    const group = Object.assign(document.createElement("div"), { className: "sm-token-look-group" });
    group.append(Object.assign(document.createElement("span"), { className: "sm-token-look-head", textContent: game.i18n.localize(`SCARMARK.TokenLook.${key}`) }), lines.join(key === "armor" ? "\n" : " · "));
    return group;
  }));
  label.style.display = "block";
  const view = canvas.app.view.getBoundingClientRect();
  const bounds = token.getBounds();
  const box = label.getBoundingClientRect();
  const above = view.top + bounds.top - box.height - 6;
  label.style.left = `${Math.max(8, Math.min(view.left + bounds.left + bounds.width / 2 - box.width / 2, innerWidth - box.width - 8))}px`;
  label.style.top = `${above >= 8 ? above : view.top + bounds.bottom + 6}px`;
}

/** Set up the hooks (the label is made on first use). A click is a press on the board and a release within a few pixels of it (wherever it lands: a double click opens a dialog on the second press, and that release must still hide the label): a drag of the token or of the canvas shows nothing. */
export function registerTokenLook() {
  let shownOn = null;
  let down = null;
  const onBoard = (event) => event.button === 0 && event.target === canvas?.app?.view;
  document.addEventListener("pointerdown", (event) => { down = onBoard(event) ? { x: event.clientX, y: event.clientY } : null; }, true);
  document.addEventListener("pointerup", (event) => {
    const start = down;
    down = null;
    if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5) return;
    const token = canvas.tokens?.hover;
    // The same token again hides the label; any other click on the board, on a token or off one, moves or hides it.
    if (!token || token === shownOn || !isOnlooked(token.actor)) { shownOn = null; return hide(); }
    shownOn = token;
    show(token);
  }, true);
  const clear = () => { shownOn = null; hide(); };
  Hooks.on("canvasPan", clear);
  Hooks.on("canvasTearDown", clear);
}
