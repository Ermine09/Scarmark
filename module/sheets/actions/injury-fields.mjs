/** The fields of an apply-injury action (templates/common/injury-fields.hbs), in the action window and in the injury window of a trap. */
import { HEAL_MODES, INJURY_CAUSES, INJURY_PLACE_RANDOM, INJURY_PLACE_TORSO, INJURY_PLACE_ZONE, INJURY_SEVERITIES, INJURY_SIDE_BOTH, INJURY_SIDE_RANDOM, INJURY_SIDE_SAME, INJURY_ZONES, MAX_WOUND_LEVEL, MIN_WOUND_LEVEL, PLACELESS_CAUSES, VITAL_STATES } from "../../config/index.mjs";
import { injuryDataOf, placeValue, severityKey, woundPlaces } from "../../rules/index.mjs";
import { placeText } from "../../helpers/wound-place.mjs";

/** The humanoid places of each aim zone, as a combat strike groups them. */
const ZONE_PLACES = { high: ["head", "neck", "shoulder"], medium: ["torso", "chest", "belly", "arm", "hand"], low: ["hip", "thigh", "shin"] };

/** The places an apply-injury action can name, by aim zone: none or anywhere; a random place of a zone; each place, a two-sided one as random, both, left, right or the side of the last injury; the creature places last. A stored place the lists do not hold stays as its own option. */
function injuryPlaceGroups(current = "") {
  const t = (key, data) => (data ? game.i18n.format(`SCARMARK.Action.${key}`, data) : game.i18n.localize(`SCARMARK.Action.${key}`));
  const places = woundPlaces();
  const optionsOf = (type) => {
    if (type === INJURY_PLACE_TORSO) return [{ value: "torso:", label: t("placeTorso") }];
    const sided = places.filter(place => place.type === type && place.side);
    if (!sided.length) return places.filter(place => place.type === type).map(({ value }) => ({ value, label: placeText(type) }));
    const choice = (side, key) => ({ value: placeValue(type, side), label: t(key, { place: placeText(type) }) });
    return [choice(INJURY_SIDE_RANDOM, "placeRandom"), choice(INJURY_SIDE_BOTH, "placeBoth"), ...sided.map(({ value, side }) => ({ value, label: placeText(type, side) })), choice(INJURY_SIDE_SAME, "placeSame")];
  };
  const named = new Set(Object.values(ZONE_PLACES).flat());
  const groups = [
    { label: t("placeGeneral"), options: [{ value: "", label: game.i18n.localize("SCARMARK.None") }, { value: INJURY_PLACE_RANDOM, label: t("placeAny") }] },
    ...INJURY_ZONES.map(zone => ({ label: t(`zone.${zone}`), options: [{ value: `${INJURY_PLACE_ZONE}:${zone}`, label: t(`zoneAny.${zone}`) }, ...ZONE_PLACES[zone].flatMap(optionsOf)] })),
    { label: t("placeCreature"), options: [...new Set(places.map(place => place.type))].filter(type => !named.has(type)).flatMap(optionsOf) }
  ];
  if (current && !groups.some(group => group.options.some(option => option.value === current))) groups[0].options.push({ value: current, label: current });
  return groups.map(group => ({ ...group, options: group.options.map(option => ({ ...option, selected: option.value === current })) }));
}

/** The fields of an apply-injury action, the ones of an injury's sheet. A poison or disease has no place and may have Wound Level 0; arrowhead, symptoms and contagion show for their kind. */
export function injuryFields(action, prefix) {
  const level = injuryDataOf(action).woundLevel;
  const placeless = PLACELESS_CAUSES.includes(action.injuryCause);
  const lowest = placeless ? 0 : MIN_WOUND_LEVEL;
  const levels = Array.from({ length: MAX_WOUND_LEVEL - lowest + 1 }, (_, index) => lowest + index);
  const chosen = (value, table, none) => [...(none ? [{ value: "", label: game.i18n.localize("SCARMARK.None"), selected: !value }] : []), ...Object.entries(table).map(([key, label]) => ({ value: key, label: game.i18n.localize(label), selected: key === (value ?? "") }))];
  const text = (key) => ({ name: `${prefix}.${key}`, value: action[key] ?? "" });
  // An injury made by an action has no effect on it to wait for, so the mode "effect" is not offered.
  const healModes = Object.fromEntries(Object.entries(HEAL_MODES).filter(([mode]) => mode !== "effect"));
  const mode = action.healMode === "special" ? "special" : "";
  return {
    name: text("injuryName"),
    woundLevel: { name: `${prefix}.woundLevel`, options: levels.map(value => ({ value: String(value), label: value ? `${value} - ${game.i18n.localize(INJURY_SEVERITIES[severityKey(value)])}` : "0", selected: value === level })) },
    // A poison or disease does not bleed or strike a vital place; shown only when it is set already.
    heavyBleeding: placeless && !action.heavyBleeding ? null : { name: `${prefix}.heavyBleeding`, checked: action.heavyBleeding === true },
    vital: placeless && !action.vital ? null : { name: `${prefix}.vital`, options: chosen(action.vital, VITAL_STATES, true) },
    cause: { name: `${prefix}.injuryCause`, options: chosen(action.injuryCause, INJURY_CAUSES, true) },
    place: placeless ? null : { name: `${prefix}.injuryPlace`, grouped: true, groups: injuryPlaceGroups(action.injuryPlace ?? "") },
    healMode: { name: `${prefix}.healMode`, options: chosen(mode, healModes) },
    healDays: mode ? null : text("healDays"),
    healCondition: mode === "special" ? text("healCondition") : null,
    arrowhead: action.injuryCause === "piercing" ? { name: `${prefix}.arrowhead`, checked: action.arrowhead === true } : null,
    disease: action.injuryCause === "disease" ? { symptoms: text("symptoms"), contagion: text("contagion") } : null,
    notes: text("injuryNotes")
  };
}

/** An injury in one line, for a list: its Wound Level, kind and place. */
export function injurySummary(action) {
  const { place, cause } = injuryFields(action, "");
  const picked = (options) => options.find(option => option.selected && option.value)?.label;
  return [`${game.i18n.localize("SCARMARK.Injury.levelShort")} ${injuryDataOf(action).woundLevel}`, picked(cause.options), picked(place?.groups.flatMap(group => group.options) ?? [])].filter(Boolean).join(", ");
}
