/**
 * Scarmark — Import: Scarmark army and city guard
 * ------------------------------------------------------------------
 * Creates 17 soldiers in the folders City Guard (Guardsman x2, Sergeant, Hauptmann), Army (Infantry x2, Heavy Infantry x2, Army Hauptmann, Crossbowman I and II, Archer), Knights (Knight I and II) and Elvenjäger (I, II, Hauptmann).
 *
 * Actors are created directly in World Actors, in the folder
 * "Midland NPCs / <sub-folder>" (sub-folder per NPC, see the data).
 *
 * Each actor gets: the 9 attributes, the skills below (copied from the Skills
 * compendium, level set directly; a skill missing from the compendium is created
 * with its standard attributes instead), the default humanoid Armor Locations,
 * and its kit (weapons, armor, gear, coins) copied from the system compendia by
 * exact name, with quantities. Everyone also has Fist, Leg and Head (Unarmed
 * Combat). Items with a third entry 0 are put on the actor NOT carried (stored
 * somewhere). The background text goes to the Specialization field (Special Abilities for the creature form). Tokens are
 * NEUTRAL and unlinked; no token or portrait art is set (add it yourself).
 *
 * Items missing from a compendium are listed in the console and in the final
 * notification, never dropped silently.
 *
 * HOW TO USE: as GM, create a new "Script" macro, paste this, Execute.
 * Re-running replaces actors of this batch (same name + flag) in the folder.
 * ONE-TIME import: afterwards edit the actors in Foundry and move them to a
 * compendium by hand.
 */

const NPCS = [
  {"name": "Guardsman (Spear)", "tier": "Common", "folder": "City Guard", "type": "npc", "race": "Human", "attrs": {"str": 12, "sta": 12, "dex": 11, "agl": 11, "wil": 11, "per": 11, "pre": 9, "int": 9, "spi": 8}, "skills": {"Vitality": 59, "Stealth": 24, "Close Combat": 36, "Unarmed Combat": 46, "Ranged Combat": 24, "Dodge": 33, "Initiative": 33}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Clothes", 1], ["Padded Gambeson", 1], ["Padded Cap", 1], ["Plate Helmet", 1], ["Leather Gloves", 1], ["Woolen Cloak", 1], ["Spear II", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 1], ["Pfennig", 6]], "desc": "Town guardsman of the watch with a spear. Worse kit than a soldier of the field army: a gambeson and an iron cap. He knows the streets, the taverns and the faces, and he is brave exactly as long as his sergeant is watching."},
  {"name": "Guardsman (Shield)", "tier": "Common", "folder": "City Guard", "type": "npc", "race": "Human", "attrs": {"str": 12, "sta": 12, "dex": 11, "agl": 11, "wil": 11, "per": 11, "pre": 9, "int": 9, "spi": 8}, "skills": {"Vitality": 59, "Stealth": 24, "Close Combat": 38, "Unarmed Combat": 46, "Ranged Combat": 24, "Dodge": 33, "Initiative": 33}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Clothes", 1], ["Padded Gambeson", 1], ["Padded Cap", 1], ["Plate Helmet", 1], ["Leather Gloves", 1], ["Woolen Cloak", 1], ["Sword II", 1], ["Round Shield", 1], ["Club II", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 1], ["Pfennig", 6]], "desc": "Town guardsman with a sword, club and shield, the kind that breaks up brawls and escorts drunks to the cells. Worse kit than a soldier of the field army: a gambeson and an iron cap."},
  {"name": "Guardsman Sergeant", "tier": "Elite", "folder": "City Guard", "type": "npc", "race": "Human", "attrs": {"str": 14, "sta": 14, "dex": 13, "agl": 13, "wil": 13, "per": 12, "pre": 12, "int": 11, "spi": 9}, "skills": {"Vitality": 69, "Stealth": 32, "Close Combat": 66, "Unarmed Combat": 60, "Ranged Combat": 39, "Dodge": 50, "Initiative": 59}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Clothes", 1], ["Padded Gambeson", 1], ["Brigandine Cuirass with a fauld", 1], ["Cuir bouilli Half Arms", 1], ["Cuir bouilli Greaves", 1], ["Cuir bouilli Gauntlets", 1], ["Padded Cap", 1], ["Plate Helmet", 1], ["Woolen Cloak", 1], ["Sword III", 1], ["Round Shield", 1], ["Mace II", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 1], ["Signet Ring", 1], ["Pfennig", 15], ["Groschen", 10], ["Gulden", 1]], "desc": "Deputy commander of the town watch, a veteran sergeant who keeps the guardsmen in line and the Hauptmann informed. He wears a brigandine with cuir bouilli and has seen enough street fights to end most of them in one move."},
  {"name": "Hauptmann (City Guard)", "tier": "Master", "folder": "City Guard", "type": "npc", "race": "Human", "attrs": {"str": 15, "sta": 15, "dex": 14, "agl": 13, "wil": 15, "per": 13, "pre": 14, "int": 13, "spi": 10}, "skills": {"Vitality": 75, "Stealth": 35, "Close Combat": 78, "Unarmed Combat": 70, "Ranged Combat": 45, "Dodge": 52, "Initiative": 72, "Riding": 68, "Language - Other": 35}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Clothes", 1], ["Padded Gambeson", 1], ["Brigandine Cuirass with a fauld", 1], ["Plate Shoulders", 1], ["Plate Half Arms", 1], ["Plate Gauntlets", 1], ["Plate Half Legs", 1], ["Plate Boots", 1], ["Padded Cap", 1], ["Plate Great Helmet", 1], ["Woolen Cloak", 1], ["Sword IV", 1], ["Dagger", 1], ["Heater Shield", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 1], ["Signet Ring", 1], ["Purse", 1], ["Pfennig", 30], ["Groschen", 30], ["Gulden", 5]], "desc": "Hauptmann, commander of the town watch, a master soldier answerable to the burgomaster and to nobody else. He wears a brigandine with a plate harness, knows every criminal of the town by name and is a better fighter than most of them hope."},
  {"name": "Infantry (Spearman)", "tier": "Veteran", "folder": "Army", "type": "npc", "race": "Human", "attrs": {"str": 13, "sta": 13, "dex": 12, "agl": 12, "wil": 12, "per": 11, "pre": 9, "int": 9, "spi": 8}, "skills": {"Vitality": 64, "Stealth": 25, "Close Combat": 50, "Unarmed Combat": 50, "Ranged Combat": 29, "Dodge": 48, "Initiative": 48}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Clothes", 1], ["Padded Gambeson", 1], ["Mail Hood", 1], ["Plate Helmet", 1], ["Leather Gloves", 1], ["Leather Greaves", 1], ["Woolen Cloak", 1], ["Spear III", 1], ["Dagger", 1], ["Short Sword II", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 2], ["Whetstone (personal)", 1], ["Pfennig", 8], ["Groschen", 2]], "desc": "Light infantryman of the field army, a spearman in a gambeson and mail hood. He stands in the line, holds the front rank and counts on the man beside him."},
  {"name": "Infantry (Halberdier)", "tier": "Veteran", "folder": "Army", "type": "npc", "race": "Human", "attrs": {"str": 13, "sta": 13, "dex": 12, "agl": 12, "wil": 12, "per": 11, "pre": 9, "int": 9, "spi": 8}, "skills": {"Vitality": 64, "Stealth": 25, "Close Combat": 50, "Unarmed Combat": 50, "Ranged Combat": 29, "Dodge": 48, "Initiative": 48}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Clothes", 1], ["Padded Gambeson", 1], ["Mail Hood", 1], ["Plate Helmet", 1], ["Leather Gloves", 1], ["Leather Greaves", 1], ["Woolen Cloak", 1], ["Poleaxe II", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 2], ["Whetstone (personal)", 1], ["Pfennig", 8], ["Groschen", 2]], "desc": "Light infantryman of the field army with a halberd, a polearm that cuts, hooks and pierces. He holds the second rank and finishes what the spears begin."},
  {"name": "Heavy Infantry (Polehammer)", "tier": "Veteran", "folder": "Army", "type": "npc", "race": "Human", "attrs": {"str": 15, "sta": 15, "dex": 12, "agl": 11, "wil": 12, "per": 11, "pre": 9, "int": 9, "spi": 8}, "skills": {"Vitality": 70, "Stealth": 21, "Close Combat": 56, "Unarmed Combat": 51, "Ranged Combat": 28, "Dodge": 36, "Initiative": 47}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Clothes", 1], ["Padded Gambeson", 1], ["Mail Hauberk", 1], ["Brigandine Cuirass", 1], ["Cuir bouilli Half Arms", 1], ["Cuir bouilli Greaves", 1], ["Leather Gloves", 1], ["Padded Cap", 1], ["Plate Helmet", 1], ["Woolen Cloak", 1], ["Polehammer III", 1], ["Mace II", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 2], ["Whetstone (personal)", 1], ["Pfennig", 10], ["Groschen", 5]], "desc": "Heavy infantryman of a seasoned army, a polehammer in his hands and a mace at his belt to crack armour. In brigandine and mail he is slow, hard to kill and trained to fight armoured enemies."},
  {"name": "Heavy Infantry (Warhammer and Shield)", "tier": "Veteran", "folder": "Army", "type": "npc", "race": "Human", "attrs": {"str": 15, "sta": 15, "dex": 12, "agl": 11, "wil": 12, "per": 11, "pre": 9, "int": 9, "spi": 8}, "skills": {"Vitality": 70, "Stealth": 21, "Close Combat": 56, "Unarmed Combat": 51, "Ranged Combat": 28, "Dodge": 36, "Initiative": 47}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Clothes", 1], ["Padded Gambeson", 1], ["Mail Hauberk", 1], ["Brigandine Cuirass", 1], ["Cuir bouilli Half Arms", 1], ["Cuir bouilli Greaves", 1], ["Leather Gloves", 1], ["Padded Cap", 1], ["Plate Helmet", 1], ["Woolen Cloak", 1], ["Spear III", 1], ["Warhammer II", 1], ["Heater Shield", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 2], ["Whetstone (personal)", 1], ["Pfennig", 10], ["Groschen", 5]], "desc": "Heavy infantryman of a seasoned army, with a spear to hold the line, and a warhammer and heater shield for the moment it breaks. In brigandine and mail he is slow, hard to kill and trained to fight armoured enemies."},
  {"name": "Army Hauptmann", "tier": "Master", "folder": "Army", "type": "npc", "race": "Human", "attrs": {"str": 16, "sta": 15, "dex": 14, "agl": 13, "wil": 15, "per": 13, "pre": 15, "int": 13, "spi": 10}, "skills": {"Vitality": 75, "Stealth": 35, "Close Combat": 80, "Unarmed Combat": 72, "Ranged Combat": 46, "Dodge": 52, "Initiative": 72, "Riding": 68, "Language - Other": 40}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Clothes", 1], ["Padded Gambeson", 1], ["Brigandine Cuirass with a fauld", 1], ["Plate Shoulders", 1], ["Plate Full Arms", 1], ["Plate Gauntlets", 1], ["Plate Full Legs", 1], ["Plate Boots", 1], ["Padded Cap", 1], ["Plate Great Helmet", 1], ["Woolen Cloak", 1], ["Sword IV", 1], ["Warhammer III", 1], ["Dagger", 1], ["Heater Shield", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 1], ["Signet Ring", 1], ["Purse", 1], ["Pfennig", 40], ["Groschen", 40], ["Gulden", 10]], "desc": "Hauptmann of an army unit, a master soldier who commands hundreds and fights in the front rank when it must be done. He wears a brigandine with a full plate harness, and what he sees on the field he sees clearly."},
  {"name": "Crossbowman I", "tier": "Veteran", "folder": "Army", "type": "npc", "race": "Human", "attrs": {"str": 12, "sta": 12, "dex": 13, "agl": 12, "wil": 11, "per": 12, "pre": 9, "int": 9, "spi": 8}, "skills": {"Vitality": 59, "Stealth": 25, "Close Combat": 46, "Unarmed Combat": 50, "Ranged Combat": 57, "Dodge": 48, "Initiative": 46}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Clothes", 1], ["Padded Gambeson", 1], ["Padded Cap", 1], ["Plate Helmet", 1], ["Leather Gloves", 1], ["Woolen Cloak", 1], ["Crossbow", 1], ["Bolt (Medium) II", 20], ["Quiver", 1], ["Short Sword II", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 2], ["Whetstone (personal)", 1], ["Pfennig", 8], ["Groschen", 2]], "desc": "Crossbowman of the light infantry, a medium crossbow, a gambeson and an iron cap. He shoots from behind the spears and does not need long training to do it."},
  {"name": "Crossbowman II", "tier": "Veteran", "folder": "Army", "type": "npc", "race": "Human", "attrs": {"str": 14, "sta": 14, "dex": 12, "agl": 11, "wil": 12, "per": 11, "pre": 9, "int": 9, "spi": 8}, "skills": {"Vitality": 67, "Stealth": 21, "Close Combat": 46, "Unarmed Combat": 50, "Ranged Combat": 55, "Dodge": 38, "Initiative": 47}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Clothes", 1], ["Padded Gambeson", 1], ["Mail Hauberk", 1], ["Padded Cap", 1], ["Plate Helmet", 1], ["Leather Gloves", 1], ["Leather Greaves", 1], ["Woolen Cloak", 1], ["Crossbow (Heavy)", 1], ["Bolt (Heavy) II", 15], ["Quiver", 1], ["Pavise", 1, 0], ["Sword II", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 2], ["Whetstone (personal)", 1], ["Pfennig", 10], ["Groschen", 4]], "desc": "Crossbowman of the heavy infantry with a heavy crossbow, in mail, who sets his pavise on the ground and shoots at armoured targets. The pavise is stored, not carried."},
  {"name": "Archer", "tier": "Veteran", "folder": "Army", "type": "npc", "race": "Human", "attrs": {"str": 13, "sta": 12, "dex": 14, "agl": 13, "wil": 11, "per": 13, "pre": 9, "int": 9, "spi": 8}, "skills": {"Vitality": 59, "Stealth": 34, "Close Combat": 50, "Unarmed Combat": 54, "Ranged Combat": 62, "Dodge": 52, "Initiative": 47}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Clothes", 1], ["Leather Jacket", 1], ["Leather Cap", 1], ["Leather Gloves", 1], ["Woolen Cloak", 1], ["Bow (Longbow)", 1], ["Arrow (Longbow) II", 24], ["Quiver", 1], ["Short Sword II", 1], ["Handaxe II", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 2], ["Whetstone (personal)", 1], ["Pfennig", 8], ["Groschen", 2]], "desc": "Longbowman of the field army in light kit, a leather jacket and a cap. He shoots volleys of long arrows from the second line and knows how to shoot far and fast."},
  {"name": "Knight I", "tier": "Elite", "folder": "Knights", "type": "npc", "race": "Human", "attrs": {"str": 15, "sta": 14, "dex": 13, "agl": 12, "wil": 14, "per": 12, "pre": 13, "int": 11, "spi": 10}, "skills": {"Vitality": 70, "Stealth": 27, "Close Combat": 68, "Unarmed Combat": 60, "Ranged Combat": 37, "Dodge": 44, "Initiative": 60, "Riding": 72, "Language - Other": 30}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Clothes", 1], ["Padded Gambeson", 1], ["Mail Hauberk", 1], ["Plate Cuirass", 1], ["Plate Shoulders", 1], ["Plate Half Arms", 1], ["Plate Gauntlets", 1], ["Mail Leggings", 1], ["Plate Boots", 1], ["Padded Cap", 1], ["Plate Full Helmet", 1], ["Woolen Cloak", 1], ["Longsword III", 1], ["Heater Shield", 1], ["Mace II", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 1], ["Signet Ring", 1], ["Purse", 1], ["Pfennig", 20], ["Groschen", 30], ["Gulden", 12]], "desc": "Knight of the lower nobility, a landed warrior in very good kit. A plate cuirass over mail, a full helmet and a longsword make him an officer, a duellist and a heavy rider."},
  {"name": "Knight II", "tier": "Master", "folder": "Knights", "type": "npc", "race": "Human", "attrs": {"str": 16, "sta": 15, "dex": 14, "agl": 13, "wil": 15, "per": 13, "pre": 15, "int": 12, "spi": 11}, "skills": {"Vitality": 75, "Stealth": 29, "Close Combat": 80, "Unarmed Combat": 72, "Ranged Combat": 46, "Dodge": 52, "Initiative": 72, "Riding": 93, "Language - Other": 55}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Fancy Clothes", 1], ["Quilted Gambeson (Harden)", 1], ["Mail Hauberk", 1], ["Plate Cuirass with a fauld", 1], ["Plate Shoulders", 1], ["Plate Full Arms", 1], ["Plate Gauntlets", 1], ["Plate Full Legs", 1], ["Plate Boots", 1], ["Plate Gorget (Neck)", 1], ["Padded Cap", 1], ["Plate Great Helmet", 1], ["Woolen Cloak", 1], ["Longsword IV", 1], ["Kite Shield", 1], ["Warhammer III", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 1], ["Signet Ring", 1], ["Jewelry", 1], ["Purse", 1], ["Pfennig", 60], ["Groschen", 50], ["Gulden", 40]], "desc": "Knight of the high nobility, a lord at the head of his own retinue. His equipment is the best a smith can make, from the full plate harness to the sword with a family name. He fights like a man who has done nothing else since he was seven."},
  {"name": "Elvenjäger I (Crossbow)", "tier": "Elite", "folder": "Elvenjäger", "type": "npc", "race": "Human", "attrs": {"str": 14, "sta": 14, "dex": 14, "agl": 14, "wil": 14, "per": 14, "pre": 10, "int": 11, "spi": 9}, "skills": {"Vitality": 70, "Stealth": 45, "Close Combat": 66, "Unarmed Combat": 63, "Ranged Combat": 77, "Dodge": 57, "Initiative": 63}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Clothes", 1], ["Padded Gambeson", 1], ["Brigandine Cuirass with a fauld", 1], ["Cuir bouilli Half Arms", 1], ["Cuir bouilli Greaves", 1], ["Cuir bouilli Gauntlets", 1], ["Padded Cap", 1], ["Mail Hood", 1], ["Plate Helmet", 1], ["Woolen Cloak", 1], ["Crossbow", 1], ["Bolt (Medium) II", 18], ["Bolt (Bodkin)", 6], ["Quiver", 1], ["Sword III", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 2], ["Whetstone (personal)", 1], ["Healing Kit", 1], ["Pfennig", 12], ["Groschen", 10]], "desc": "Elvenjäger, a human hunter of the elves, trained for the forests. A brigandine with cuir bouilli, a crossbow with bodkin bolts for the armoured ones, and patience in an ambush."},
  {"name": "Elvenjäger II (Shield)", "tier": "Elite", "folder": "Elvenjäger", "type": "npc", "race": "Human", "attrs": {"str": 14, "sta": 14, "dex": 14, "agl": 14, "wil": 14, "per": 14, "pre": 10, "int": 11, "spi": 9}, "skills": {"Vitality": 70, "Stealth": 45, "Close Combat": 74, "Unarmed Combat": 63, "Ranged Combat": 56, "Dodge": 57, "Initiative": 63}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Clothes", 1], ["Padded Gambeson", 1], ["Brigandine Cuirass with a fauld", 1], ["Cuir bouilli Half Arms", 1], ["Cuir bouilli Greaves", 1], ["Cuir bouilli Gauntlets", 1], ["Padded Cap", 1], ["Mail Hood", 1], ["Plate Helmet", 1], ["Woolen Cloak", 1], ["Sword III", 1], ["Round Shield", 1], ["Handaxe III", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 2], ["Whetstone (personal)", 1], ["Healing Kit", 1], ["Pfennig", 12], ["Groschen", 10]], "desc": "Elvenjäger, a human hunter of the elves, trained for the forests, who fights in close with a sword and shield. He is the one who goes in first when the crossbowmen have done their work."},
  {"name": "Elvenjäger Hauptmann", "tier": "Master", "folder": "Elvenjäger", "type": "npc", "race": "Human", "attrs": {"str": 15, "sta": 15, "dex": 14, "agl": 14, "wil": 15, "per": 14, "pre": 13, "int": 13, "spi": 10}, "skills": {"Vitality": 75, "Stealth": 49, "Close Combat": 78, "Unarmed Combat": 72, "Ranged Combat": 75, "Dodge": 56, "Initiative": 74, "Riding": 69, "Language - Other": 45}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Clothes", 1], ["Padded Gambeson", 1], ["Brigandine Cuirass with a fauld", 1], ["Plate Shoulders", 1], ["Plate Half Arms", 1], ["Plate Gauntlets", 1], ["Plate Half Legs", 1], ["Plate Boots", 1], ["Padded Cap", 1], ["Plate Great Helmet", 1], ["Woolen Cloak", 1], ["Sword IV", 1], ["Crossbow", 1], ["Bolt (Medium) II", 12], ["Bolt (Bodkin)", 8], ["Quiver", 1], ["Heater Shield", 1], ["Dagger", 1], ["Healing Kit", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 1], ["Signet Ring", 1], ["Purse", 1], ["Pfennig", 30], ["Groschen", 30], ["Gulden", 5]], "desc": "Hauptmann of the Elvenjäger, a hunter of the elves and a master of the forest war. Brigandine and a plate harness, a sword for the fight and a crossbow for the elf who runs. He knows how the elves move and how they die."}
];

(async () => {
  if (!game.user?.isGM) return ui.notifications.error("NPC import: must be run by a GM.");
  const BATCH = "midland-army-1";
  const PARENT = "Midland NPCs";
  const PACKS = ["weapons", "armor", "gear", "gear-funny", "valuables", "currencies", "alchemy"].map(n => `scarmark.${n}`);
  // Standard definitions, used only when the Skills compendium does not have the skill yet.
  const SKILL_DEFS = {
    "arcane": ["esoterics", "arcane", "int", "spi", "wil"],
    "handicraft": ["skill", "", "dex", "dex", "wil"],
    "erminfried": ["esoterics", "religion", "pre", "int", "str"],
    "alchemy": ["skill", "", "per", "int", "spi"],
    "animal handling": ["skill", "", "agl", "pre", "wil"],
    "lockpicking": ["skill", "", "dex", "per", "wil"],
    "language - other": ["skill", "", "int", "int", "wil"]
  };
  const norm = (s) => String(s).toLowerCase().replace(/[‐-―−]/g, "-").replace(/\s+/g, " ").trim();

  // folders
  const ensureFolder = async (name, parent) => {
    const hit = game.folders.find(f => f.type === "Actor" && f.name === name && (f.folder?.id ?? null) === (parent?.id ?? null));
    return hit ?? Folder.create({ name, type: "Actor", folder: parent?.id ?? null });
  };
  const parent = await ensureFolder(PARENT, null);
  const folders = {};
  for (const name of new Set(NPCS.map(n => n.folder))) folders[name] = await ensureFolder(name, parent);

  // pack indexes
  const index = new Map(); // normalized name -> {pack, id}
  for (const key of PACKS) {
    const pack = game.packs.get(key);
    if (!pack) { console.warn(`NPC import | pack ${key} not found`); continue; }
    for (const e of await pack.getIndex()) { const k = norm(e.name); if (!index.has(k)) index.set(k, { pack, id: e._id }); }
  }
  const skillPack = game.packs.get("scarmark.skills");
  if (!skillPack) return ui.notifications.error("NPC import: skills pack scarmark.skills not found.");
  const skillIndex = new Map((await skillPack.getIndex()).map(e => [norm(e.name), e._id]));

  const getItem = async (name) => {
    const hit = index.get(norm(name)); if (!hit) return null;
    const d = (await hit.pack.getDocument(hit.id)).toObject();
    delete d._id; delete d.folder; delete d.sort;
    return d;
  };
  const getSkill = async (name, level) => {
    const id = skillIndex.get(norm(name));
    if (id) {
      const d = (await skillPack.getDocument(id)).toObject();
      delete d._id; delete d.folder; delete d.sort;
      d.system.level = level;
      return d;
    }
    const def = SKILL_DEFS[norm(name)];
    if (!def) return null;
    const [category, kind, a1, a2, a3] = def;
    console.warn(`NPC import | skill "${name}" not in the Skills compendium, created from its standard definition`);
    return { name, type: "skill", system: { category, esotericKind: kind, attribute1: a1, attribute2: a2, attribute3: a3, level } };
  };

  const missing = [];
  let made = 0;
  for (const n of NPCS) {
    const folder = folders[n.folder];
    // replace a previous run of this batch
    for (const old of game.actors.filter(a => a.name === n.name && a.getFlag("scarmark", "npcBatch") === BATCH)) await old.delete();

    const items = game.scarmark.defaultArmorLocationItems(n.type ?? "npc");

    for (const [skill, level] of Object.entries(n.skills)) {
      const d = await getSkill(skill, level);
      if (!d) { missing.push(`${n.name}: skill ${skill}`); continue; }
      items.push(d);
    }
    for (const [name, qty, carried] of n.items) {
      const d = await getItem(name);
      if (!d) { missing.push(`${n.name}: item ${name}`); continue; }
      d.system.quantity = qty;
      // armor copied from the compendium: Original durability = Durability when the compendium has none
      if (d.type === "armor" && !(d.system.originalQuality > 0) && d.system.quality > 0) d.system.originalQuality = d.system.quality;
      if (carried === 0) d.system.carried = false;
      items.push(d);
    }

    const attributes = Object.fromEntries(Object.entries(n.attrs).map(([k, v]) => [k, { base: v }]));
    await Actor.create({
      name: n.name,
      type: n.type ?? "npc",
      folder: folder.id,
      system: n.type === "creature" ? { attributes, species: n.species, specialAbilities: n.special } : { attributes, race: n.race ?? "Human", specialization: n.desc },
      prototypeToken: { name: n.token ?? n.name, actorLink: false, disposition: CONST.TOKEN_DISPOSITIONS.NEUTRAL, texture: { scaleX: n.scale ?? 1, scaleY: n.scale ?? 1 } },
      flags: { scarmark: { npcBatch: BATCH, tier: n.tier } },
      items
    });
    made++;
  }

  if (missing.length) console.warn("NPC import | not found:", missing);
  ui.notifications[missing.length ? "warn" : "info"](
    `NPC import: ${made} actors created in "${PARENT}"` + (missing.length ? `, ${missing.length} items/skills not found (see console F12)` : "."));
})();
