/**
 * Scarmark — Import: Foreign armies (Unaria, Romania, northern barbarians)
 * ------------------------------------------------------------------
 * Creates 14 soldiers in the folders Unaria (Infantry, Heavy Infantry, Archer, Emir), Romania (Legionary, Archer, Centurion) and Barbarians (Barbarian I and II, Berserker I, II and III, Shieldmaiden I and II).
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
  {"name": "Unarian Infantry", "tier": "Veteran", "folder": "Unaria", "type": "npc", "race": "Human", "attrs": {"str": 12, "sta": 12, "dex": 13, "agl": 13, "wil": 12, "per": 12, "pre": 9, "int": 10, "spi": 9}, "skills": {"Vitality": 60, "Stealth": 30, "Close Combat": 52, "Unarmed Combat": 51, "Ranged Combat": 35, "Dodge": 52, "Initiative": 50}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Unarian Clothes", 1], ["Padded Gambeson", 1], ["Mail Habergeon", 1], ["Lamellar Helmet", 1], ["Mail Aventail (for helmet only)", 1], ["Leather Gloves", 1], ["Cloth Cloak", 1], ["Sabre II", 1], ["Round Shield", 1], ["Javelin II (Throwing)", 2], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 2], ["Whetstone (personal)", 1], ["Pfennig", 8], ["Groschen", 3]], "desc": "Light infantryman of the Unarian caliphate, a sabre and a round shield in a mail habergeon and a lamellar helmet with an aventail. He is quick on his feet and fights in loose formation, with javelins first and then the sabre."},
  {"name": "Unarian Heavy Infantry", "tier": "Veteran", "folder": "Unaria", "type": "npc", "race": "Human", "attrs": {"str": 14, "sta": 14, "dex": 12, "agl": 12, "wil": 12, "per": 11, "pre": 9, "int": 10, "spi": 9}, "skills": {"Vitality": 67, "Stealth": 21, "Close Combat": 55, "Unarmed Combat": 51, "Ranged Combat": 28, "Dodge": 39, "Initiative": 48}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Unarian Clothes", 1], ["Padded Gambeson", 1], ["Mail Hauberk", 1], ["Lamellar Cuirass", 1], ["Lamellar Shoulders", 1], ["Lamellar Helmet", 1], ["Mail Aventail (for helmet only)", 1], ["Cuir bouilli Gauntlets", 1], ["Cuir bouilli Greaves", 1], ["Cloth Cloak", 1], ["Sabre III", 1], ["Round Shield", 1], ["Mace II", 1], ["Spear III", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 2], ["Whetstone (personal)", 1], ["Pfennig", 10], ["Groschen", 5]], "desc": "Heavy infantryman of the Unarian caliphate, in mail, lamellar and a full aventail. He holds the line with a spear, and a sabre and a mace serve for the close work."},
  {"name": "Unarian Archer", "tier": "Veteran", "folder": "Unaria", "type": "npc", "race": "Human", "attrs": {"str": 12, "sta": 12, "dex": 14, "agl": 13, "wil": 11, "per": 13, "pre": 9, "int": 10, "spi": 9}, "skills": {"Vitality": 59, "Stealth": 34, "Close Combat": 48, "Unarmed Combat": 52, "Ranged Combat": 60, "Dodge": 52, "Initiative": 47}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Unarian Clothes", 1], ["Leather Jacket", 1], ["Lamellar Helmet", 1], ["Leather Gloves", 1], ["Cloth Cloak", 1], ["Bow (Shortbow)", 1], ["Arrow (Shortbow) II", 30], ["Quiver", 1], ["Sabre I", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 2], ["Whetstone (personal)", 1], ["Pfennig", 8], ["Groschen", 3]], "desc": "Archer of the Unarian caliphate with a short bow, built for volleys at short range and for shooting from the saddle. His kit is light so he can be fast, and he is as dangerous in a pursuit as in a stand."},
  {"name": "Unarian Emir", "tier": "Master", "folder": "Unaria", "type": "npc", "race": "Human", "attrs": {"str": 15, "sta": 14, "dex": 15, "agl": 14, "wil": 15, "per": 13, "pre": 15, "int": 14, "spi": 11}, "skills": {"Vitality": 72, "Stealth": 36, "Close Combat": 81, "Unarmed Combat": 74, "Ranged Combat": 59, "Dodge": 60, "Initiative": 74, "Riding": 71, "Language - Other": 55}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Unarian Fancy Clothes", 1], ["Padded Gambeson", 1], ["Mail Hauberk", 1], ["Lamellar Cuirass with a fauld", 1], ["Lamellar Shoulders", 1], ["Cuir bouilli Full Arms", 1], ["Cuir bouilli Gauntlets", 1], ["Mail Leggings", 1], ["Lamellar Helmet", 1], ["Mail Aventail (for helmet only)", 1], ["Cloth Cloak", 1], ["Sabre IV", 1], ["Round Shield", 1], ["Bow (Shortbow)", 1], ["Arrow (Shortbow) II", 20], ["Quiver", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 1], ["Signet Ring", 1], ["Jewelry", 2], ["Purse", 1], ["Pfennig", 60], ["Groschen", 50], ["Gulden", 25]], "desc": "Emir of the Unarian army, a commander of horse and foot, a master of the sabre and the cavalry charge. He fights in the splendour of lamellar and mail and expects to be obeyed and to be seen obeying."},
  {"name": "Romanian Legionary", "tier": "Veteran", "folder": "Romania", "type": "npc", "race": "Human", "attrs": {"str": 13, "sta": 13, "dex": 12, "agl": 12, "wil": 12, "per": 11, "pre": 9, "int": 9, "spi": 8}, "skills": {"Vitality": 64, "Stealth": 21, "Close Combat": 53, "Unarmed Combat": 50, "Ranged Combat": 29, "Dodge": 39, "Initiative": 48}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Clothes", 1], ["Padded Gambeson", 1], ["Mail Hauberk", 1], ["Lamellar Cuirass", 1], ["Lamellar Helmet", 1], ["Leather Gloves", 1], ["Leather Greaves", 1], ["Woolen Cloak", 1], ["Spear III", 1], ["Short Sword II", 1], ["Heater Shield", 1], ["Javelin II (Throwing)", 2], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 2], ["Whetstone (personal)", 1], ["Pfennig", 8], ["Groschen", 3]], "desc": "Legionary of the Romanian empire in the late Roman style, a mail shirt with a lamellar cuirass, a big shield, a short sword and javelins. He fights in a tight line and is trained to do it every day."},
  {"name": "Romanian Archer", "tier": "Veteran", "folder": "Romania", "type": "npc", "race": "Human", "attrs": {"str": 12, "sta": 12, "dex": 14, "agl": 13, "wil": 11, "per": 13, "pre": 9, "int": 9, "spi": 8}, "skills": {"Vitality": 59, "Stealth": 30, "Close Combat": 48, "Unarmed Combat": 52, "Ranged Combat": 60, "Dodge": 52, "Initiative": 47}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Clothes", 1], ["Mail Habergeon", 1], ["Lamellar Helmet", 1], ["Leather Gloves", 1], ["Woolen Cloak", 1], ["Bow (Shortbow)", 1], ["Arrow (Shortbow) II", 30], ["Quiver", 1], ["Short Sword II", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 2], ["Whetstone (personal)", 1], ["Pfennig", 8], ["Groschen", 3]], "desc": "Archer of the Romanian legions, a mail habergeon and a lamellar helmet, with a short bow behind the shield wall. He is disciplined and fires on command."},
  {"name": "Romanian Centurion", "tier": "Master", "folder": "Romania", "type": "npc", "race": "Human", "attrs": {"str": 15, "sta": 15, "dex": 13, "agl": 13, "wil": 15, "per": 12, "pre": 14, "int": 13, "spi": 9}, "skills": {"Vitality": 75, "Stealth": 31, "Close Combat": 74, "Unarmed Combat": 69, "Ranged Combat": 43, "Dodge": 52, "Initiative": 72, "Riding": 58, "Language - Other": 45}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Clothes", 1], ["Padded Gambeson", 1], ["Mail Hauberk", 1], ["Lamellar Cuirass with a fauld", 1], ["Lamellar Shoulders", 1], ["Cuir bouilli Half Arms", 1], ["Cuir bouilli Gauntlets", 1], ["Mail Leggings", 1], ["Lamellar Helmet", 1], ["Mail Aventail (for helmet only)", 1], ["Woolen Cloak", 1], ["Sword III", 1], ["Heater Shield", 1], ["Short Sword II", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 1], ["Signet Ring", 1], ["Purse", 1], ["Pfennig", 40], ["Groschen", 40], ["Gulden", 8]], "desc": "Centurion of the Romanian empire, a master soldier who commands a hundred in the old Roman manner. Mail and lamellar, a sword and a shield, and a voice that carries across a battlefield."},
  {"name": "Barbarian I", "tier": "Common", "folder": "Barbarians", "type": "npc", "race": "Human", "attrs": {"str": 14, "sta": 14, "dex": 11, "agl": 11, "wil": 11, "per": 11, "pre": 9, "int": 8, "spi": 8}, "skills": {"Vitality": 65, "Stealth": 27, "Close Combat": 40, "Unarmed Combat": 48, "Ranged Combat": 22, "Dodge": 33, "Initiative": 33}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Clothes", 1], ["Fur Cap", 1], ["Leather Vest", 1], ["Leather Gloves", 1], ["Woolen Cloak", 1], ["Handaxe III", 1], ["Spear II", 1], ["Round Shield", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 2], ["Whetstone (personal)", 1], ["Pfennig", 4]], "desc": "Warrior of the northern tribes in leather and fur, a spear, an axe and a round shield. He fights for his clan and for loot, and runs when his chief falls."},
  {"name": "Barbarian II", "tier": "Veteran", "folder": "Barbarians", "type": "npc", "race": "Human", "attrs": {"str": 15, "sta": 15, "dex": 12, "agl": 12, "wil": 12, "per": 11, "pre": 9, "int": 8, "spi": 8}, "skills": {"Vitality": 70, "Stealth": 25, "Close Combat": 56, "Unarmed Combat": 52, "Ranged Combat": 31, "Dodge": 48, "Initiative": 48}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Clothes", 1], ["Fur Cap", 1], ["Leather Jacket", 1], ["Mail Habergeon", 1], ["Leather Gloves", 1], ["Leather Greaves", 1], ["Woolen Cloak", 1], ["Long Axe II", 1], ["Sword II", 1], ["Round Shield", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 2], ["Whetstone (personal)", 1], ["Pfennig", 6], ["Groschen", 2]], "desc": "Veteran warrior of the northern tribes in mail and leather, in the Viking manner. He has raided before, owns a good axe and a sword, and is the one the clan trusts in the shield wall."},
  {"name": "Berserker I", "tier": "Veteran", "folder": "Barbarians", "type": "npc", "race": "Human", "attrs": {"str": 16, "sta": 16, "dex": 12, "agl": 12, "wil": 12, "per": 11, "pre": 8, "int": 8, "spi": 8}, "skills": {"Vitality": 74, "Stealth": 21, "Close Combat": 60, "Unarmed Combat": 54, "Ranged Combat": 26, "Dodge": 39, "Initiative": 48}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Clothes", 1], ["Hood (Animal Head)", 1], ["Fur Cuirass", 1], ["Fur Bracers", 1], ["Fur Greaves", 1], ["Long Axe III", 1], ["Handaxe III", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 2], ["Whetstone (personal)", 1], ["Pfennig", 4]], "desc": "Berserker of the northern tribes, a warrior who goes into battle in animal furs and without a shield, howling. He feels no pain while the rage lasts and has no intention of living long."},
  {"name": "Berserker II", "tier": "Elite", "folder": "Barbarians", "type": "npc", "race": "Human", "attrs": {"str": 17, "sta": 17, "dex": 13, "agl": 12, "wil": 13, "per": 11, "pre": 9, "int": 8, "spi": 8}, "skills": {"Vitality": 79, "Stealth": 26, "Close Combat": 79, "Unarmed Combat": 63, "Ranged Combat": 35, "Dodge": 44, "Initiative": 57}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Clothes", 1], ["Hood (Animal Head)", 1], ["Fur Cuirass", 1], ["Leather Coat", 1], ["Fur Bracers", 1], ["Fur Greaves", 1], ["Zweihander II", 1], ["Long Axe III", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 2], ["Whetstone (personal)", 1], ["Pfennig", 6], ["Groschen", 2]], "desc": "Veteran berserker of the northern tribes, a giant in furs with a great two-handed sword and an axe. Even other berserkers get out of his way when he starts."},
  {"name": "Berserker III", "tier": "Master", "folder": "Barbarians", "type": "npc", "race": "Human", "attrs": {"str": 18, "sta": 18, "dex": 13, "agl": 12, "wil": 14, "per": 11, "pre": 9, "int": 8, "spi": 8}, "skills": {"Vitality": 84, "Stealth": 32, "Close Combat": 80, "Unarmed Combat": 72, "Ranged Combat": 41, "Dodge": 42, "Initiative": 67}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Leather Briefs", 1], ["Fur Bracers", 1], ["Fur Greaves", 1], ["Long Axe III", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 2], ["Whetstone (personal)", 1], ["Pfennig", 4], ["Groschen", 1]], "desc": "Berserker of the northern tribes who is a head taller than other berserkers and does not wear much more than a pair of leather briefs, fur bracers and fur greaves. He needs no armour: he does not feel pain, and the enemy usually runs out of men before he runs out of rage."},
  {"name": "Shieldmaiden I", "tier": "Veteran", "folder": "Barbarians", "type": "npc", "race": "Human", "attrs": {"str": 13, "sta": 13, "dex": 13, "agl": 13, "wil": 12, "per": 12, "pre": 10, "int": 9, "spi": 9}, "skills": {"Vitality": 64, "Stealth": 30, "Close Combat": 56, "Unarmed Combat": 52, "Ranged Combat": 31, "Dodge": 47, "Initiative": 50}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Dress", 1], ["Fur Cap", 1], ["Leather Jacket", 1], ["Mail Habergeon", 1], ["Leather Gloves", 1], ["Woolen Cloak", 1], ["Spear III", 1], ["Round Shield", 1], ["Handaxe II", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 2], ["Whetstone (personal)", 1], ["Pfennig", 5], ["Groschen", 2]], "desc": "Shieldmaiden of the northern tribes, in a mail habergeon and leather. She stands in the shield wall with a spear and a round shield and is as good a fighter as the men beside her."},
  {"name": "Shieldmaiden II", "tier": "Elite", "folder": "Barbarians", "type": "npc", "race": "Human", "attrs": {"str": 14, "sta": 14, "dex": 14, "agl": 14, "wil": 14, "per": 12, "pre": 11, "int": 10, "spi": 9}, "skills": {"Vitality": 70, "Stealth": 38, "Close Combat": 74, "Unarmed Combat": 63, "Ranged Combat": 40, "Dodge": 60, "Initiative": 63}, "items": [["Fist", 1], ["Leg", 1], ["Head", 1], ["Dress", 1], ["Leather Cap", 1], ["Leather Coat", 1], ["Mail Hauberk", 1], ["Leather Gloves", 1], ["Leather Greaves", 1], ["Plate Helmet", 1], ["Woolen Cloak", 1], ["Sword III", 1], ["Round Shield", 1], ["Handaxe III", 1], ["Dagger", 1], ["Waterskin (water)", 1], ["Dried meat (Portion)", 2], ["Whetstone (personal)", 1], ["Signet Ring", 1], ["Pfennig", 8], ["Groschen", 4], ["Gulden", 1]], "desc": "Veteran shieldmaiden of the northern tribes, a clan champion in mail, with a sword, an axe and a round shield. She leads the line and is fast enough to be elsewhere when the blow comes."}
];

(async () => {
  if (!game.user?.isGM) return ui.notifications.error("NPC import: must be run by a GM.");
  const BATCH = "midland-army-2";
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
