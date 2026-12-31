/** The "apply injury" actions: put an Injury item on the target. The injury is made by hand in the action (name, Wound Level, Heavy Bleeding, vital state, notes). Its Condition aftermath (a character at 0 falls unconscious, a request for a Shock Roll) is checked after the card of the run is posted. */
import { ACTION_RESULTS } from "../../config/index.mjs";
import { injuryDataOf, isFemale, injuryPlaces } from "../../rules/index.mjs";
import { injuryDetails } from "../../view/action-card.mjs";
import { warn } from "../notify.mjs";
import { placeText } from "../wound-place.mjs";
import { createInjury, conditionAftermath, causedByNote } from "../combat/wounds.mjs";
import { addCard, actionTargets, DONE, REFUSED } from "./shared.mjs";

/**
 * One apply-injury action, as `actor`: it puts an injury on its targets (the character that acts, or the selected tokens when the action asks), the ones the user owns. A target the user does not own is reported and left alone. The card says who suffers what: "<target> suffers <injury> (Wound Level 3, Severe, Heavy Bleeding)."
 *
 * @returns {Promise<string>} DONE when somebody was injured, else REFUSED (the user is told why)
 */
export async function injuryAction({ item, trigger, run, hit }, action, actor) {
  const wound = injuryDataOf(action);
  const { targets } = await actionTargets(action, trigger, actor, { hit, item, run });
  // "same side" reads the side the last injury of this run put on this target.
  const sides = (run.injurySides ??= new Map());
  let injured = 0;
  for (const target of targets) {
    if (!target.isOwner) {
      warn("SCARMARK.Action.noPermissionInjury", { actor: target.name });
      continue;
    }
    const locations = target.items?.filter?.(item => item.type === "armorLocation");
    const places = injuryPlaces(wound, locations, Math.random, sides.get(target.id));
    for (const place of places) {
      if (place.side) sides.set(target.id, place.side);
      // Two injuries from "both" are told apart by their place.
      const name = places.length > 1 ? `${wound.name} (${placeText(place.bodyPart, place.side)})` : wound.name;
      // A trap is the cause of its own wounds, not the one it caught; its notes often only repeat its name.
      const cause = item.isTrap ? item.name : actor?.name;
      const note = item.isTrap && wound.notes === item.name ? "" : wound.notes;
      await createInjury(target, { ...wound, ...place, name, notes: [causedByNote(cause), note].filter(Boolean).join(" - ") });
      addCard(run, ACTION_RESULTS.injured, { target: target.name, injury: name, ...injuryDetails(wound, key => game.i18n.localize(key), isFemale(target)) });
    }
    run.after.push(() => conditionAftermath(target, { newWound: true }));
    injured++;
  }
  return injured ? DONE : REFUSED;
}
