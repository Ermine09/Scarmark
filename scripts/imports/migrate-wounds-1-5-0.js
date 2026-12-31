/**
 * Scarmark — Wound system 1.5.0 (one-shot migration macro)
 * --------------------------------------------------------
 * Run once on a world after updating to 1.5.0. Until it has run, wounds do NOT
 * heal by themselves (old diseases are still injuries and would heal away).
 *
 *  1. Wounds: the old names of the five Wound Levels become the names of the six
 *     (the NUMBER stays). A severed limb goes from level 5 to 6. The damage
 *     aspect is stored on the wound. A wound is renamed only when its name AND
 *     its level are those of the old catalog, so wounds made with the new
 *     version are left alone.
 *  2. Armor locations: the new wound thresholds are saved.
 *  3. Diseases (injury Items of the Diseases compendium and their copies on
 *     actors) become physical traits; their Wound Level moves into an effect.
 *  4. Drunkenness and hangover effects become physical traits (Diseases
 *     compendium, folder "Opilost a kocovina") whose item goes when the effect
 *     runs out; the old effects are deleted.
 *  5. Medical aids: names, prices, weights, notes and rules keys; the new
 *     "Silný líh". Also the copies on actors and in the world.
 *  6. Texts: the psionic talent Léčení and the Red Elf trait; the two wound
 *     effects are deleted.
 *  7. Healing by time is switched on.
 *
 * "Report only" changes nothing: it lists what would happen, and the injuries
 * it does not recognise. CHECK that list: after Apply every injury with a level
 * heals by time, so an affliction in it should be turned into a trait first.
 * Apply downloads a JSON backup of everything it changes or deletes. Locked
 * packs are unlocked and re-locked. Safe to repeat.
 *
 * HOW TO USE (GM): back up the world AND the system folder, new Script macro ->
 * paste this file -> Execute -> "Report only" -> run again -> "Apply".
 */
await (async () => {
  if ( !game.i18n.has("SCARMARK.Treatment.treatTitle") ) return ui.notifications.error("Wound system 1.5.0: this macro needs Scarmark 1.5.0 or later. Update the system and reload the world (F5).");
  const SYS = "scarmark";
  const TITLE = "Wound system 1.5.0";
  if ( game.system.id !== SYS ) return ui.notifications.error(`${TITLE}: this world does not run the Scarmark system.`);
  if ( !game.user.isGM ) return ui.notifications.warn(`${TITLE}: run this as the GM.`);

  /* ---------------------------------------- */
  /*  Data                                    */
  /* ---------------------------------------- */

  const DEGREES_OLD_CS = ["Lehká", "Těžká", "Vážná", "Hrozivá", "Smrtelná"];
  const DEGREES_OLD_EN = ["Light", "Heavy", "Severe", "Dire", "Mortal"];
  const OLD_NAMES = [];   // { name, aspect, level }
  const old = (aspect, names) => names.forEach((name, i) => OLD_NAMES.push({ name, aspect, level: i + 1 }));
  old("blunt", ["Modřina", "Pohmožděnina", "Zlomenina", "Rozdrcení", "Smrtelné rozdrcení"]);
  old("blunt", ["Bruise", "Contusion", "Fracture", "Crush", "Mortal Crush"]);
  for ( const [aspect, cs, en] of [["edged", "sečná rána", "Cut"], ["piercing", "bodná rána", "Stab"], ["fire", "popálenina", "Burn"]] ) {
    old(aspect, DEGREES_OLD_CS.map(d => `${d} ${cs}`));
    old(aspect, DEGREES_OLD_EN.map(d => `${d} ${en}`));
  }
  OLD_NAMES.sort((a, b) => b.name.length - a.name.length);   // the longer name first ("Smrtelné rozdrcení" before "Rozdrcení")
  const OLD_TOP = 5, NEW_TOP = 6;

  const AIDS = [
    { match: ["obvaz", "bandage"], name: "Obvaz", key: "bandage", value: 5, weight: 0.05, set: { consumable: true },
      notes: "Zastavuje silné krvácení, a to ihned (v boji za dlouhou akci). Přidává +5 k Ranhojičství. Je potřeba k ošetření každé rány. Jeden obvaz na jednu ránu." },
    { match: ["nit na šití ran", "sada na šití ran", "sutures", "suture set"], name: "Sada na šití ran", key: "suture-set", value: 15, weight: 0.025, uses: 5, set: { consumable: false, usable: true },
      notes: "Povinná u sečných a bodných ran od Těžké, volitelná u Lehké a Střední. Přidává +5 k Ranhojičství. Vystačí na 5 ran." },
    { match: ["dlaha", "splint"], name: "Dlaha", key: "splint", value: 10, weight: 0.25, set: { consumable: false },
      notes: "Povinná u tupých ran paže, ruky, stehna a holeně od Střední (Nalomení). Přidává +5 k Ranhojičství. Nespotřebuje se, na končetině zůstává do zahojení." },
    { match: ["silný líh", "strong spirit"], name: "Silný líh", key: "strong-spirit", value: 10, weight: 0.25, uses: 5, set: { consumable: false, usable: true },
      notes: "Čistí sečné a bodné rány a popáleniny. Přidává +5 k Ranhojičství. Na infekci se pak hází prostý test na Tuhý kořínek. Vystačí na 5 ran." },
    { match: ["kleště na hroty šípů", "arrowhead pliers"], name: "Kleště na hroty šípů", key: "arrow-tongs", value: 20, weight: 0.25, set: { consumable: false },
      notes: "Povinné, když v ráně zůstal hrot. Přidávají +5 k Ranhojičství. Nespotřebují se." },
    { match: ["léčitelská sada", "healing kit"], name: "Léčitelská sada", key: "healer-kit", value: 80, weight: 1, set: { consumable: false },
      notes: "Specializované nástroje, byliny a prostředky na tlumení bolesti. Přidává +10 k Ranhojičství navíc k ostatním pomůckám. Nenahrazuje obvaz, sadu na šití ani líh. Nesčítá se s chirurgickou sadou." },
    { match: ["chirurgická sada", "surgery kit"], name: "Chirurgická sada", key: "surgeon-kit", value: 150, weight: 1.5, set: { consumable: false },
      notes: "Přidává +20 k Ranhojičství navíc k ostatním pomůckám. Použije ji jen postava s Ranhojičstvím 50 a víc. Nenahrazuje obvaz, sadu na šití ani líh. Nesčítá se s léčitelskou sadou." },
    { match: ["pijavice", "volrsliebská pijavice", "leech"], name: "Volrsliebská pijavice", key: "volrslieb-leech", value: 50, weight: 0, set: { consumable: false },
      notes: "Vyrovnává rovnováhu čtyř tělesných šťáv, pomáhá na neduhy těla i mysli. U zranění zkrátí zbývající hojení o 1 den (nejméně 1 den zbude), jen jednou na jedno zranění. Spotřebuje se." }
  ];

  const TEXTS = [
    { type: "psionic", name: "Léčení",
      replace: [["Úspěšné použití zvýší Healing Rate cíle o +1 (S) nebo +2 (CS).", "Úspěšné použití zkrátí hojení jednoho zranění o 1 den (S), nebo o 2 dny (CS)."]] },
    { type: "trait", name: "Rudý elf",
      replace: [["i smrtelná újma mu dopřeje ještě jedno kolo", "i po Kritickém zásahu vydrží ještě jedno kolo (setnutí se to netýká)"]] }
  ];
  const WOUND_EFFECTS = ["Krvácení je zastaveno", "Zranění je zaléčeno"];
  const AFFLICTION_EFFECT_PACKS = ["alcohol-effects", "alcohol-hangover"];
  const DRUNK_FOLDER = "Opilost a kocovina";

  const esc = (s) => Handlebars.escapeExpression(String(s ?? ""));
  const norm = (name) => String(name ?? "").replace(/\s*\(\d+\)\s*$/, "").trim().toLowerCase();
  const originalName = (doc) => (Array.isArray(doc.flags?.world?.smCsOriginal) ? doc.flags.world.smCsOriginal.find(o => o?.path === "name")?.text : "") ?? "";
  const aidFor = (item) => (item.type === "gear" ? AIDS.find(a => a.match.includes(norm(item.name)) || (originalName(item) && a.match.includes(norm(originalName(item))))) : undefined);

  const mode = globalThis.SCARMARK_AUTO_MIGRATE ? "apply" : await foundry.applications.api.DialogV2.wait({
    window: { title: TITLE },
    content: `<p>Move this world to the six Wound Levels, healing by time, afflictions as traits and the new medical aids.
      Apply downloads a backup file first.</p><p><b>Back up the world and the system folder first.</b></p>`,
    buttons: [
      { action: "report", label: "Report only", default: true },
      { action: "apply", label: "Apply" }
    ],
    rejectClose: false
  });
  if ( !mode ) return;
  const apply = mode === "apply";

  const errors = [];
  const fail = (where, err) => {
    console.error(`Scarmark | ${TITLE} failed at ${where}`, err);
    errors.push({ where, error: err?.message ?? String(err) });
  };

  /* ---------------------------------------- */
  /*  Collect                                 */
  /* ---------------------------------------- */

  const isSystemPack = (p) => p.metadata.packageType === "system" && p.metadata.packageName === SYS;
  const packs = game.packs.filter(p => ["Item", "Actor", "ActiveEffect"].includes(p.documentName) && (isSystemPack(p) || p.metadata.packageType === "world"));
  const docs = new Map();
  for ( const pack of packs ) {
    try { docs.set(pack, await pack.getDocuments()); }
    catch ( err ) { fail(`[${pack.metadata.label}]`, err); }
  }

  // Every Item in play or in a compendium, with where it is. `actor` = who carries it.
  const items = [];
  const addItem = (item, where, pack = null, actor = null) => items.push({ item, where: `${where} › ${item.name}`, pack, actor });
  const addActor = (actor, where, pack = null, only = null) => {
    for ( const item of actor.items ) if ( !only || only.has(item.id) ) addItem(item, where, pack, actor);
  };
  for ( const [pack, list] of docs ) {
    const label = `[${pack.metadata.label}]`;
    if ( pack.documentName === "Actor" ) for ( const actor of list ) addActor(actor, `${label} ${actor.name}`, pack);
    if ( pack.documentName === "Item" ) for ( const item of list ) addItem(item, label, pack);
  }
  for ( const item of game.items ) addItem(item, "World Items");
  // Unlinked tokens: only what their own delta holds, and before the world actors.
  for ( const scene of game.scenes ) {
    for ( const token of scene.tokens ) {
      if ( token.actorLink || !token.actor || !token.delta ) continue;
      const only = new Set((token.delta._source?.items ?? []).filter(i => !i._tombstone).map(i => i._id));
      if ( only.size ) addActor(token.actor, `Scene ${scene.name} › ${token.name}`, null, only);
    }
  }
  for ( const actor of game.actors ) addActor(actor, `World actor ${actor.name}`);

  const diseasePacks = [...docs.keys()].filter(p => p.documentName === "Item" && p.metadata.name === "diseases");
  const diseaseNames = new Set(diseasePacks.flatMap(p => docs.get(p).map(i => norm(i.name))));
  const isDisease = (item) => item.type === "injury"
    && (diseaseNames.has(norm(item.name)) || /\.diseases\./.test(item._stats?.compendiumSource ?? ""));

  const wounds = [];      // { entry, update }
  const unknown = [];     // injuries nobody recognises
  const diseases = [];    // entries to turn into traits
  const locations = [];   // armor location entries
  const aids = [];        // { entry, aid }
  const texts = [];       // { entry, update }

  for ( const entry of items ) {
    const { item } = entry;
    if ( item.type === "armorLocation" ) locations.push(entry);
    else if ( isDisease(item) ) diseases.push(entry);
    else if ( item.type === "injury" ) {
      const level = item.system.woundLevel ?? 0;
      const lower = item.name.toLowerCase();
      const severed = /^(zmrzačení|severed)/i.test(item.name);
      const match = OLD_NAMES.find(o => lower.includes(o.name.toLowerCase()) && o.level === level);
      const update = {};
      if ( severed && level === OLD_TOP ) Object.assign(update, { "system.woundLevel": NEW_TOP, "system.severed": true, "system.devastating": true });
      else if ( match ) {
        const key = `SCARMARK.InjuryName.${match.aspect}.${match.level}`;
        const at = lower.indexOf(match.name.toLowerCase());
        const fresh = game.i18n.has(key) ? game.i18n.localize(key) : match.name;
        const name = item.name.slice(0, at) + fresh + item.name.slice(at + match.name.length);
        if ( name !== item.name ) update.name = name;
        if ( !item.system.aspect ) update["system.aspect"] = match.aspect;
      }
      else if ( level > 0 && !severed && !item.system.aspect ) unknown.push(entry);
      if ( Object.keys(update).length ) wounds.push({ entry, update });
    }
    else {
      const aid = aidFor(item);
      if ( aid ) {
        const same = item.name === aid.name && item.system.notes === aid.notes && item.flags?.[SYS]?.key === aid.key;
        if ( !same ) aids.push({ entry, aid });
        continue;
      }
      const text = TEXTS.find(x => x.type === item.type && norm(item.name) === x.name.toLowerCase());
      if ( !text ) continue;
      const update = {};
      for ( const field of ["description", "notes", "misfire"] ) {
        let value = item.system[field];
        if ( typeof value !== "string" ) continue;
        for ( const [from, to] of text.replace ) value = value.split(from).join(to);
        if ( value !== item.system[field] ) update[`system.${field}`] = value;
      }
      if ( Object.keys(update).length ) texts.push({ entry, update });
    }
  }

  // Effects that become traits, and the two wound effects that go.
  const effectsToTraits = [];
  const effectsToDelete = [];
  for ( const [pack, list] of docs ) {
    if ( pack.documentName !== "ActiveEffect" ) continue;
    for ( const effect of list ) {
      if ( AFFLICTION_EFFECT_PACKS.includes(pack.metadata.name) ) effectsToTraits.push({ effect, pack, where: `[${pack.metadata.label}] ${effect.name}` });
      else if ( pack.metadata.name === "wound-effects" && WOUND_EFFECTS.includes(effect.name) ) effectsToDelete.push({ effect, pack, where: `[${pack.metadata.label}] ${effect.name}` });
    }
  }

  const gearPack = game.packs.get(`${SYS}.gear`);
  const spirit = AIDS.find(a => a.key === "strong-spirit");
  const needSpirit = Boolean(gearPack) && !(docs.get(gearPack) ?? []).some(i => aidFor(i)?.key === spirit.key);

  /* ---------------------------------------- */
  /*  Apply                                   */
  /* ---------------------------------------- */

  const done = { wounds: 0, locations: 0, diseases: 0, drunk: 0, aids: 0, texts: 0, effectsDeleted: 0 };
  if ( apply ) {
    const backup = JSON.stringify([
      ...[...wounds, ...texts].map(w => w.entry), ...aids.map(a => a.entry), ...diseases, ...locations
    ].map(e => ({ where: e.where, uuid: e.item.uuid, data: e.item.toObject() }))
      .concat([...effectsToTraits, ...effectsToDelete].map(e => ({ where: e.where, uuid: e.effect.uuid, data: e.effect.toObject() }))), null, 2);
    foundry.utils.saveDataToFile(backup, "application/json", `scarmark-before-wounds-1-5-0-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);

    const unlocked = new Set();
    const unlock = async (pack) => {
      if ( !pack?.locked ) return;
      await pack.configure({ locked: false });
      unlocked.add(pack);
    };
    const attempt = async (where, fn) => {
      try { await fn(); return true; }
      catch ( err ) { fail(where, err); return false; }
    };

    try {
      for ( const { entry, update } of wounds ) {
        await unlock(entry.pack);
        if ( await attempt(entry.where, () => entry.item.update(update, { scarmarkHealing: true })) ) done.wounds++;
      }

      for ( const entry of locations ) {
        await unlock(entry.pack);
        // diff: false, because the loaded data already shows the new thresholds while the stored data does not.
        if ( await attempt(entry.where, () => entry.item.update({ "system.injury": { ...entry.item.system.toObject().injury } }, { diff: false })) ) done.locations++;
      }

      /** The effects of a disease injury as the effects of its trait; its Wound Level moves into one of them. */
      const traitEffects = (injury) => {
        const effects = injury.effects.map(e => ({ ...e.toObject(), transfer: true }));
        const level = injury.system.woundLevel ?? 0;
        const changesOfData = (e) => e.system?.changes ?? e.changes ?? [];
        if ( level > 0 && !effects.some(e => changesOfData(e).some(c => c.key === "system.mods.injury")) ) {
          const change = { key: "system.mods.injury", value: level, type: "add", priority: 20, phase: "initial" };
          if ( effects.length ) effects[0] = { ...effects[0], system: { ...effects[0].system, changes: [...changesOfData(effects[0]), change] } };
          else effects.push({ name: injury.name, img: injury.img, transfer: true, system: { changes: [change] } });
        }
        return effects;
      };

      for ( const entry of diseases ) {
        const injury = entry.item;
        await unlock(entry.pack);
        const ok = await attempt(entry.where, async () => {
          const data = {
            name: injury.name, type: "trait", img: injury.img,
            system: { category: "physical", notes: injury.system.notes ?? "", description: "" },
            effects: traitEffects(injury), flags: injury.toObject().flags,
            folder: injury.folder?.id ?? null, sort: injury.sort
          };
          const where = injury.parent ? { parent: injury.parent } : (entry.pack ? { pack: entry.pack.collection } : {});
          if ( injury.parent ) delete data.folder;
          const created = await Item.create(data, where);
          if ( !created ) throw new Error("the trait was not created");
          await injury.delete();
        });
        if ( ok ) done.diseases++;
      }

      const target = diseasePacks.find(isSystemPack) ?? diseasePacks[0];
      if ( effectsToTraits.length && target ) {
        await unlock(target);
        let folder = target.folders.find(f => f.name === DRUNK_FOLDER);
        folder ??= await Folder.create({ name: DRUNK_FOLDER, type: "Item" }, { pack: target.collection });
        for ( const { effect, pack, where } of effectsToTraits ) {
          await unlock(pack);
          const ok = await attempt(where, async () => {
            if ( !docs.get(target).some(i => i.type === "trait" && i.name === effect.name) ) {
              const data = effect.toObject();
              delete data._id;
              data.transfer = true;
              data.start = null;
              foundry.utils.setProperty(data, `flags.${SYS}.removeItemOnExpiry`, true);
              const created = await Item.create({ name: effect.name, type: "trait", img: effect.img, system: { category: "physical" }, effects: [data], folder: folder.id }, { pack: target.collection });
              if ( !created ) throw new Error("the trait was not created");
            }
            await effect.delete();
          });
          if ( ok ) done.drunk++;
        }
      }

      for ( const { entry, aid } of aids ) {
        const item = entry.item;
        await unlock(entry.pack);
        const update = {
          name: aid.name, "system.value": aid.value, "system.weight": aid.weight * (game.settings.get(SYS, "metricUnits") ? 1 : 2),
          "system.notes": aid.notes, [`flags.${SYS}.key`]: aid.key
        };
        for ( const [field, value] of Object.entries(aid.set) ) update[`system.${field}`] = value;
        if ( aid.uses && !(item.system.uses >= 0) ) update["system.uses"] = aid.uses;
        if ( await attempt(entry.where, () => item.update(update)) ) done.aids++;
      }
      if ( needSpirit ) {
        await unlock(gearPack);
        const bandage = (docs.get(gearPack) ?? []).find(i => aidFor(i)?.key === "bandage");
        await attempt(`[Gear] ${spirit.name}`, () => Item.create({
          name: spirit.name, type: "gear", img: "icons/svg/tankard.svg", folder: bandage?.folder?.id ?? null,
          system: { value: spirit.value, weight: spirit.weight * (game.settings.get(SYS, "metricUnits") ? 1 : 2), quantity: 1, notes: spirit.notes, uses: spirit.uses, usable: true },
          flags: { [SYS]: { key: spirit.key } }
        }, { pack: gearPack.collection }));
      }

      for ( const { entry, update } of texts ) {
        await unlock(entry.pack);
        if ( await attempt(entry.where, () => entry.item.update(update)) ) done.texts++;
      }
      for ( const { effect, pack, where } of effectsToDelete ) {
        await unlock(pack);
        if ( await attempt(where, () => effect.delete()) ) done.effectsDeleted++;
      }

      if ( !errors.length ) await game.settings.set(SYS, "woundsMigrated", true);
    }
    catch ( err ) { fail("apply", err); }
    finally {
      for ( const pack of unlocked ) await pack.configure({ locked: true });
    }
  }

  /* ---------------------------------------- */
  /*  Report                                  */
  /* ---------------------------------------- */

  console.log(`Scarmark | ${TITLE} (${apply ? "APPLY" : "REPORT"})`);
  if ( wounds.length ) console.table(wounds.map(w => ({ wound: w.entry.where, change: JSON.stringify(w.update) })));
  if ( unknown.length ) console.table(unknown.map(e => ({ unknownInjury: e.where, level: e.item.system.woundLevel })));
  if ( diseases.length ) console.table(diseases.map(e => ({ diseaseToTrait: e.where })));
  if ( aids.length ) console.table(aids.map(a => ({ medicalAid: a.entry.where, becomes: a.aid.name })));
  if ( texts.length ) console.table(texts.map(x => ({ text: x.entry.where })));
  if ( errors.length ) console.table(errors);

  const line = (html) => `<div class="card-line">${html}</div>`;
  const count = (label, planned, made) => line(`${label}: <b>${planned}</b>${apply ? ` (done ${made})` : ""}`);
  let content = `<div class="scarmark-card"><div class="card-title">${TITLE} — ${apply ? "done" : "report only"}</div>`;
  content += count("Wounds renamed or severed", wounds.length, done.wounds);
  content += count("Armor locations saved", locations.length, done.locations);
  content += count("Diseases to traits", diseases.length, done.diseases);
  content += count("Drunkenness effects to traits", effectsToTraits.length, done.drunk);
  content += count("Medical aids updated", aids.length, done.aids);
  content += line(`New Silný líh: <b>${needSpirit ? "yes" : "no"}</b>`);
  content += count("Texts updated", texts.length, done.texts);
  content += count("Wound effects deleted", effectsToDelete.length, done.effectsDeleted);
  if ( apply ) content += line(errors.length ? "<b>Healing by time stays OFF until a run without errors.</b>" : "<b>Healing by time is on.</b>");
  if ( unknown.length ) {
    content += `<hr class="card-sep">${line(`<b>Injuries not recognised (${unknown.length}) - they will heal by time, check them:</b>`)}`;
    for ( const e of unknown.slice(0, 25) ) content += line(`${esc(e.where)} (${e.item.system.woundLevel})`);
    if ( unknown.length > 25 ) content += line("… (F12)");
  }
  if ( errors.length ) {
    content += `<hr class="card-sep"><div class="card-line broken"><b>${errors.length} error(s)</b> — see F12; run again after fixing.</div>`;
    for ( const e of errors.slice(0, 10) ) content += line(`${esc(e.where)}: ${esc(e.error)}`);
  }
  content += `${line("<i>Full lists: F12 console.</i>")}</div>`;
  await ChatMessage.create({ content, whisper: [game.user.id], speaker: { alias: "Scarmark" } });
})();
