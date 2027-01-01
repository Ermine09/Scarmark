/**
 * The spinning wheel of Kolo Štěstěny (scripts/games/kolo-stesteny.js): a chat message flagged `scarmark.wheel` ({index, offset, users}) shows it turning on the screens of those users. The game picks the field; this only draws it.
 */
import { SYSTEM_ID } from "../constants.mjs";

const FIELD = 30; // degrees of one of the 12 fields
const SPINS = 5;
const SPIN_MS = 6000;
const STAY_MS = 400; // gone before the game asks for the next bet

/**
 * How far the picture turns (clockwise, degrees) to stop with a field under the pointer. The pointer shows to the right; in the picture at rest it is between the last and the first field, the fields follow clockwise.
 *
 * @param {number} index the field, from 0
 * @param {number} offset degrees off the middle of the field (less than half a field)
 */
export const wheelTurn = (index, offset = 0) => SPINS * 360 + (360 - (index * FIELD + FIELD / 2) + offset) % 360;

/** The addresses of the two pictures: the wheel that turns and the centre with the pointer that lies on it. */
export const wheelImages = () => {
  const [disc, center] = ["fortune-wheel", "fortune-wheel-center"].map(name => foundry.utils.getRoute(`systems/${SYSTEM_ID}/scripts/games/kolo-stesteny/${name}.png`));
  return { disc, center };
};

function spin({ index, offset }) {
  document.querySelector(".sm-wheel")?.remove();
  const overlay = document.createElement("div");
  overlay.className = "sm-wheel";
  const [disc, center] = Object.values(wheelImages()).map(src => {
    const image = document.createElement("img");
    image.src = src;
    image.alt = "";
    return overlay.appendChild(image);
  });
  center.className = "sm-wheel-center";
  overlay.addEventListener("click", () => overlay.remove());
  document.body.appendChild(overlay);
  disc.getBoundingClientRect(); // the start position is laid out, so the turn animates
  disc.style.transition = `transform ${SPIN_MS}ms cubic-bezier(0.15, 0.6, 0.15, 1)`;
  disc.style.transform = `rotate(${wheelTurn(index, offset)}deg)`;
  setTimeout(() => overlay.remove(), SPIN_MS + STAY_MS);
}

export function registerWheel() {
  Hooks.on("createChatMessage", message => {
    const wheel = message.flags?.[SYSTEM_ID]?.wheel;
    // Only the players of that game: games of others may run at the same time.
    if (wheel && (!wheel.users || wheel.users.includes(game.user.id))) spin(wheel);
  });
}
