/**
 * The tags of effects, shaped like the tags of items (rules/tags.mjs): a vocabulary by axis, and parents. A tag also counts as its parents ("poison-strong" counts as "poison"), so a cure that names the parent takes off all its children. Tags are free text; this list is a guide for the sheets and the roll-down of a remove action. The shown name is SCARMARK.EffectTag.<tag> and the axis SCARMARK.EffectTagGroup.<axis>. "sleeping" and "unconscious" are also the ids of statuses, which count as tags of an effect.
 */
export const EFFECT_TAG_VOCABULARY = Object.freeze({
  source: ["potion", "narcotic", "perfume", "alcohol", "drink", "meal", "weapon-poison"],
  ailment: ["poison-mild", "poison-strong", "poison-fatal", "illness", "infection", "plague", "hangover"],
  state: ["fear", "shock", "nerves", "blind", "sleeping", "unconscious", "combat"],
  other: ["grooming", "bait", "repair", "until-sleep", "painkiller-mild", "painkiller-strong", "painkiller-strongest"]
});

/** A tag that also counts as its parents. A tag cannot be its own parent; the parents that are no vocabulary tag are the general ones (poison, disease, mental). */
export const EFFECT_TAG_PARENTS = Object.freeze({
  "poison-mild": ["poison"], "poison-strong": ["poison"], "poison-fatal": ["poison"],
  illness: ["disease"], infection: ["disease"], plague: ["disease"],
  fear: ["mental"], shock: ["mental"], nerves: ["mental"],
  sleeping: ["unconscious"],
  perfume: ["grooming"],
  "painkiller-mild": ["painkiller"], "painkiller-strong": ["painkiller"], "painkiller-strongest": ["painkiller"]
});

/** Tags that rank within a family, weakest first: only the strongest of a family counts. An effect with a higher grade removes the effects of the lower grades of the same family when it is added (rules/effect-unique.mjs supersededEffects), and one with a lower grade than an effect already there does not take hold (outrankingEffect). Pain relief does not add up (Makové mléko, Nesmrtelník, Opium: the guide "Průvodce lektvary"). */
export const EFFECT_TAG_GRADES = Object.freeze({
  poison: ["poison-mild", "poison-strong", "poison-fatal"],
  painkiller: ["painkiller-mild", "painkiller-strong", "painkiller-strongest"]
});

/** The general tags: the parents that are no specific tag of the vocabulary. The add menu of the effect sheet offers them last. */
export const effectGeneralTags = () => {
  const specific = new Set(Object.values(EFFECT_TAG_VOCABULARY).flat());
  return [...new Set(Object.values(EFFECT_TAG_PARENTS).flat())].filter(tag => !specific.has(tag));
};

/** Every tag a remove action can name: the vocabulary, then the general ones. */
export const EFFECT_TAGS = Object.freeze([...Object.values(EFFECT_TAG_VOCABULARY).flat(), ...effectGeneralTags()]);
