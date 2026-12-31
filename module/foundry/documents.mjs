/** Data models and sheets of the system's document types (the init hook). */
import { SYSTEM_ID } from "../constants.mjs";
import ScarmarkCharacterData from "../data/actor-character.mjs";
import ScarmarkCreatureData from "../data/actor-creature.mjs";
import ScarmarkNpcData from "../data/actor-npc.mjs";
import ScarmarkAnimalData from "../data/actor-animal.mjs";
import ScarmarkContainerActorData from "../data/actor-container.mjs";
import ScarmarkShopActorData from "../data/actor-shop.mjs";
import ScarmarkTrapActorData from "../data/actor-trap.mjs";
import ScarmarkTraitData from "../data/item-trait.mjs";
import ScarmarkGearData from "../data/item-gear.mjs";
import ScarmarkPotionData from "../data/item-potion.mjs";
import ScarmarkSkillData from "../data/item-skill.mjs";
import ScarmarkWeaponData from "../data/item-weapon.mjs";
import ScarmarkMissileData from "../data/item-missile.mjs";
import ScarmarkArmorLocationData from "../data/item-armor-location.mjs";
import ScarmarkArmorData from "../data/item-armor.mjs";
import ScarmarkContainerData from "../data/item-container.mjs";
import ScarmarkInjuryData from "../data/item-injury.mjs";
import ScarmarkFormulaData from "../data/item-formula.mjs";
import ScarmarkInvocationData from "../data/item-invocation.mjs";
import ScarmarkSpellData from "../data/item-spell.mjs";
import ScarmarkPsionicData from "../data/item-psionic.mjs";
import ScarmarkActionData from "../data/item-action.mjs";
import ScarmarkRegionData from "../data/item-region.mjs";
import ScarmarkCharacterSheet from "../sheets/actor-character-sheet.mjs";
import ScarmarkCreatureSheet from "../sheets/actor-creature-sheet.mjs";
import ScarmarkNpcSheet from "../sheets/actor-npc-sheet.mjs";
import ScarmarkAnimalSheet from "../sheets/actor-animal-sheet.mjs";
import ScarmarkContainerActorSheet from "../sheets/actor-container-sheet.mjs";
import ScarmarkShopActorSheet from "../sheets/actor-shop-sheet.mjs";
import ScarmarkTrapActorSheet from "../sheets/actor-trap-sheet.mjs";
import ScarmarkEffectSheet from "../sheets/effect-sheet.mjs";
import { registerRegionBehaviors } from "./region-behaviors.mjs";
import ScarmarkTraitSheet from "../sheets/item-trait-sheet.mjs";
import ScarmarkGearSheet from "../sheets/item-gear-sheet.mjs";
import ScarmarkPotionSheet from "../sheets/item-potion-sheet.mjs";
import ScarmarkSkillSheet from "../sheets/item-skill-sheet.mjs";
import ScarmarkWeaponSheet from "../sheets/item-weapon-sheet.mjs";
import ScarmarkMissileSheet from "../sheets/item-missile-sheet.mjs";
import ScarmarkArmorLocationSheet from "../sheets/item-armor-location-sheet.mjs";
import ScarmarkArmorSheet from "../sheets/item-armor-sheet.mjs";
import ScarmarkContainerSheet from "../sheets/item-container-sheet.mjs";
import ScarmarkInjurySheet from "../sheets/item-injury-sheet.mjs";
import ScarmarkFormulaSheet from "../sheets/item-formula-sheet.mjs";
import ScarmarkInvocationSheet from "../sheets/item-invocation-sheet.mjs";
import ScarmarkSpellSheet from "../sheets/item-spell-sheet.mjs";
import ScarmarkPsionicSheet from "../sheets/item-psionic-sheet.mjs";
import ScarmarkActionSheet from "../sheets/item-action-sheet.mjs";
import ScarmarkRegionItemSheet from "../sheets/item-region-sheet.mjs";

/** Document type -> [data model, sheet, SCARMARK.SheetLabels key (the type itself when left out)]. */
const ACTORS = {
  character: [ScarmarkCharacterData, ScarmarkCharacterSheet],
  creature: [ScarmarkCreatureData, ScarmarkCreatureSheet],
  npc: [ScarmarkNpcData, ScarmarkNpcSheet],
  animal: [ScarmarkAnimalData, ScarmarkAnimalSheet],
  container: [ScarmarkContainerActorData, ScarmarkContainerActorSheet, "containerActor"],
  shop: [ScarmarkShopActorData, ScarmarkShopActorSheet, "shopActor"],
  trap: [ScarmarkTrapActorData, ScarmarkTrapActorSheet, "trapActor"]
};

const ITEMS = {
  trait: [ScarmarkTraitData, ScarmarkTraitSheet],
  gear: [ScarmarkGearData, ScarmarkGearSheet],
  potion: [ScarmarkPotionData, ScarmarkPotionSheet],
  skill: [ScarmarkSkillData, ScarmarkSkillSheet],
  weapon: [ScarmarkWeaponData, ScarmarkWeaponSheet],
  missile: [ScarmarkMissileData, ScarmarkMissileSheet],
  armorLocation: [ScarmarkArmorLocationData, ScarmarkArmorLocationSheet],
  armor: [ScarmarkArmorData, ScarmarkArmorSheet],
  container: [ScarmarkContainerData, ScarmarkContainerSheet],
  injury: [ScarmarkInjuryData, ScarmarkInjurySheet],
  invocation: [ScarmarkInvocationData, ScarmarkInvocationSheet],
  spell: [ScarmarkSpellData, ScarmarkSpellSheet],
  psionic: [ScarmarkPsionicData, ScarmarkPsionicSheet],
  action: [ScarmarkActionData, ScarmarkActionSheet],
  region: [ScarmarkRegionData, ScarmarkRegionItemSheet],
  formula: [ScarmarkFormulaData, ScarmarkFormulaSheet]
};

function register(collection, dataModels, table) {
  for (const [type, [model, sheet, label = type]] of Object.entries(table)) {
    dataModels[type] = model;
    collection.registerSheet(SYSTEM_ID, sheet, { types: [type], makeDefault: true, label: `SCARMARK.SheetLabels.${label}` });
  }
}

/** Register the data models and the sheets of every actor and item type (the init hook). */
export function registerDocuments() {
  const { Actors, Items } = foundry.documents.collections;
  Actors.unregisterSheet("core", foundry.appv1.sheets.ActorSheet);
  Items.unregisterSheet("core", foundry.appv1.sheets.ItemSheet);
  register(Actors, CONFIG.Actor.dataModels, ACTORS);
  register(Items, CONFIG.Item.dataModels, ITEMS);
  // A trap dragged from a compendium onto the map is known by its index entry (helpers/trap-drop.mjs).
  if (Array.isArray(CONFIG.Item.compendiumIndexFields) && !CONFIG.Item.compendiumIndexFields.includes("system.isTrap")) CONFIG.Item.compendiumIndexFields.push("system.isTrap");
  // Active Effects open in the system's own sheet (sheets/effect-sheet.mjs) instead of Foundry's.
  foundry.applications.apps.DocumentSheetConfig.registerSheet(foundry.documents.ActiveEffect, SYSTEM_ID, ScarmarkEffectSheet, { makeDefault: true, label: "SCARMARK.SheetLabels.effect" });
  registerRegionBehaviors();
}
