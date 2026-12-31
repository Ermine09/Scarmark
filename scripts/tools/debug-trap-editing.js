/**
 * Debugging only: lets players edit every trap, and takes it back again (docs/TRAPS.md "Debugging").
 * "On" makes every player an owner of the trap actors, the rigged containers and the trap items of the world, shows them the Trap tab of those containers, and unlocks the system packs gear, actors and formulas for them. "Off" puts back the ownership and the locks as they were.
 *
 * Run as a Script macro by the GM. Run "On" again for traps made or placed since. A trap a player may edit is still a trap: opening a rigged item or container can set it off. While it is on, guards on patrol take the traps for tokens of players. Traps carried by characters are not touched (their players edit them already).
 */
if (!game.user.isGM) return ui.notifications.warn("Only the GM can change who edits traps.");

const scope = game.system.id;
const FLAG = "trapDebug"; // on a document: the default ownership it had; on the GM's user: the packs as they were
const OWNER = CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER;

const choice = await foundry.applications.api.DialogV2.wait({
  window: { title: "Players edit traps (debug)" },
  content: "<p>Let every player edit every trap? Turn it off when you are done.</p>",
  buttons: [{ action: "on", label: "On" }, { action: "off", label: "Off", default: true }],
  rejectClose: false
});
if (!choice) return;
const on = choice === "on";

const traps = [
  ...game.actors.filter((actor) => actor.type === "trap" || (actor.type === "container" && actor.system.isTrap)),
  ...game.items.filter((item) => item.type === "gear" && item.system.isTrap)
];
let changed = 0;
for (const doc of traps) {
  const was = doc.getFlag(scope, FLAG);
  if (on ? was !== undefined : was === undefined) continue;
  await doc.update(on
    ? { "ownership.default": OWNER, [`flags.${scope}.${FLAG}`]: doc.ownership.default }
    : { "ownership.default": was, [`flags.${scope}.${FLAG}`]: new foundry.data.operators.ForcedDeletion() });
  changed++;
}

// Another GM may have switched it on.
const keeper = game.users.find((user) => user.getFlag(scope, FLAG)) ?? game.user;
const saved = foundry.utils.deepClone(keeper.getFlag(scope, FLAG) ?? {});
for (const name of ["gear", "traps", "actors", "formulas"]) {
  const pack = game.packs.get(`${scope}.${name}`);
  if (!pack) continue;
  if (on) {
    saved[name] ??= { locked: pack.locked, ownership: foundry.utils.deepClone(pack.ownership) };
    await pack.configure({ locked: false, ownership: { ...pack.ownership, PLAYER: "OWNER", TRUSTED: "OWNER" } });
  } else if (saved[name]) await pack.configure(saved[name]);
}
if (on) await keeper.setFlag(scope, FLAG, saved);
else await keeper.unsetFlag(scope, FLAG);

ui.notifications.info(on ? `Players can edit traps: ${changed} in the world, and the packs gear, actors, formulas.` : `Off: ${changed} traps in the world and the packs are as they were.`);
