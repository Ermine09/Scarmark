/** Hooks on actors: the prototype token name and what a brand-new actor starts with. */
import { defaultArmorLocationItems } from "../helpers/actor-setup.mjs";
import { baseSkillsOf } from "../helpers/skills.mjs";
import { convertCreationData } from "./skill-migration.mjs";

/** Register the actor hooks (called when the module loads). */
export function registerActorHooks() {
  // Keep the Prototype Token's name in sync with the Actor's name. By default Foundry does NOT do this after creation - renaming the Actor leaves prototypeToken.name (and therefore every future token dragged from it) stuck on the old name. This does not retroactively fix tokens already placed on a scene while unlinked - those need a one-time manual rename.
  Hooks.on("preUpdateActor", (actor, changes) => {
    if (changes.name && !foundry.utils.hasProperty(changes, "prototypeToken.name")) {
      foundry.utils.setProperty(changes, "prototypeToken.name", changes.name);
    }
  });

  Hooks.on("preCreateActor", (actor, data) => {
    // Old skill items in the creation data (an old export, an import macro, a drag from an old compendium) become stored skills of the list.
    const converted = convertCreationData(data);
    if (converted) actor.updateSource(converted);
    // A brand-new blank actor gets its default Armor Locations (humanoid body plan for character/npc/creature, quadruped for animal). If the creation data already carries items (duplicate, import, or drag from a compendium) we leave it untouched so nothing is doubled.
    if (!data.items?.length) {
      const items = defaultArmorLocationItems(actor.type);
      if (items.length) actor.updateSource({ items });
    }
    // The base skills of its type (config/actors.mjs BASE_SKILLS) when it brings no skills of its own (a duplicate or an import brings them).
    const ownSkills = converted || Object.keys(data.system?.skills ?? {}).length || data.items?.some(item => item.type === "skill");
    if (!ownSkills) {
      const skills = baseSkillsOf(actor.type);
      if (Object.keys(skills).length) actor.updateSource({ system: { skills } });
    }
  });
}
