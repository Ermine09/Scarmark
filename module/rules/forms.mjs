/** Forms: what a change of form moves from one sheet to the other (pure; the documents are moved by helpers/forms.mjs). Records are plain: items { id, type, natural, home }, effects { id, home } (`home` is the id of the actor the document belongs to, or null). */
import { FORM_AREAS, FORM_AREA_KEYS, FORM_DEFAULT_PICTURES } from "../config/forms.mjs";
import { nameKey } from "./names.mjs";

/** A carry list cleaned up: only known areas, each once, in the order of the dialog. */
export const validCarry = (list) => FORM_AREA_KEYS.filter(key => (list ?? []).includes(key));

/** The area an item belongs to, or null when it is never carried (a hit location belongs to the body). */
export function areaOfItem(type, natural = false) {
  return FORM_AREA_KEYS.find(key => {
    const rule = FORM_AREAS[key].items;
    return rule && type in rule && (rule[type] === null || rule[type] === Boolean(natural));
  }) ?? null;
}

/** The system fields that are copied for a carry list. */
export const pathsOf = (carry) => validCarry(carry).flatMap(key => FORM_AREAS[key].paths ?? []);

const carries = (carry, area) => area !== null && validCarry(carry).includes(area);

/** Ids of the items of the sheet the character leaves that go along: carried by the list and not at home on that sheet. */
export const itemsToMove = (items, carry, sourceId) => items.filter(item => carries(carry, areaOfItem(item.type, item.natural)) && item.home !== sourceId).map(item => item.id);

/** Ids of the items already on the sheet the character arrives on that stay there: carried by the list, not yet marked. They are marked at home before the rest arrives, so they never leave with the character. */
export const itemsToClaim = (items, carry) => items.filter(item => carries(carry, areaOfItem(item.type, item.natural)) && !item.home).map(item => item.id);

/** The same two for the effects of an actor (the list must carry `effects`). */
export const effectsToMove = (effects, carry, sourceId) => (validCarry(carry).includes("effects") ? effects.filter(effect => effect.home !== sourceId).map(effect => effect.id) : []);
export const effectsToClaim = (effects, carry) => (validCarry(carry).includes("effects") ? effects.filter(effect => !effect.home).map(effect => effect.id) : []);

/** The steps of a change from the sheet that holds the character (activeId) to another (toId): each step goes between the original and one form, so a change between two forms goes back to the original first. { from, to, form } where `form` is the actor that has the carry list. */
export function changeSteps(originId, activeId, toId) {
  if (!toId || toId === activeId) return [];
  if (activeId === originId) return [{ from: originId, to: toId, form: toId }];
  if (toId === originId) return [{ from: activeId, to: originId, form: activeId }];
  return [{ from: activeId, to: originId, form: activeId }, { from: originId, to: toId, form: toId }];
}

/** Whether a name will do for a form of an original: not empty and not the name of the original (case and spaces aside). */
export const formNameOk = (name, originalName) => {
  return nameKey(name) !== "" && nameKey(name) !== nameKey(originalName);
};

/** The picture a token takes when the character changes into a sheet: the picture of its prototype token when somebody chose one (not empty, not Foundry's default, not just the picture of the original it was made from), else its portrait when that was chosen, else whatever there is; "" for none. `original` is the picture of the original's prototype token (null when the character goes back to the original itself). */
export function tokenPicture({ prototype, portrait, original = null }) {
  const chosen = (src) => Boolean(src) && !FORM_DEFAULT_PICTURES.includes(src);
  if (chosen(prototype) && prototype !== original) return prototype;
  if (chosen(portrait) && portrait !== original) return portrait;
  return prototype || portrait || "";
}
