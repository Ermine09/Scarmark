/** What the GM's key box of an item sheet shows (templates/item/partials/key-field.hbs): the stable key of a skill, weapon, missile, gear or container, and the armor-piercing, polearm and hook boxes of a weapon. (The missile has its own box, "Bodkin", in its Missile section: the same flag, shown to everybody.) Null for anybody else and for other item types. */
import { FLAGS } from "../constants.mjs";
import { keyOf, isArmorPiercing, isPolearm, hasHook } from "../rules/index.mjs";

const KEYED_TYPES = ["skill", "weapon", "missile", "gear", "potion", "container"];

export function keyFieldContext(item) {
  if (!globalThis.game?.user?.isGM || !KEYED_TYPES.includes(item.type)) return null;
  const flags = item.flags?.[FLAGS.scope] ?? {};
  return {
    key: flags[FLAGS.itemKey] ?? "",
    keyName: `flags.${FLAGS.scope}.${FLAGS.itemKey}`,
    // The key it would have without a stored one.
    placeholder: keyOf({ name: item.name, flags: { ...item.flags, [FLAGS.scope]: {} } }),
    // The boxes show what the rules use now, so saving the sheet changes nothing.
    armorPiercing: item.type === "weapon" ? { name: `flags.${FLAGS.scope}.${FLAGS.armorPiercing}`, checked: isArmorPiercing(item) } : null,
    polearm: item.type === "weapon" ? { name: `flags.${FLAGS.scope}.${FLAGS.polearm}`, checked: isPolearm(item) } : null,
    hook: item.type === "weapon" ? { name: `flags.${FLAGS.scope}.${FLAGS.hook}`, checked: hasHook(item) } : null
  };
}
