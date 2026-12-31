/** The place of a wound in words ("Pravá paže"), shared by the injury sheet and the hook that names a wound after its place. */
import { armorLocationLabel, hasSides, locationKey, placeNameKey } from "../rules/index.mjs";

/** "Pravá paže", "Hlava"; the name of the type alone when the lang file has no full name; "" for no location. */
export function placeText(type, side = "") {
  const key = locationKey(type ?? "");
  if (!key) return "";
  const full = placeNameKey(key, hasSides(key) ? side : "");
  return game.i18n.has(full) ? game.i18n.localize(full) : game.i18n.localize(armorLocationLabel(key));
}
