/**
 * Scarmark - Rybaření (fishing). The fisher plays in a window, chat only gets short results.
 * SETUP: world Script macro, paste this in, run once as GM (gives players Observer so they can start it and click chat buttons).
 * FLOW: GM answers about the water -> fisher's window: cast -> bait (inventory, see BAITS) -> wait -> bite -> nibble -> strike -> catch -> strength fight for big fish.
 * CATCH: every fish and find is a real item copied from the library into the fisher's inventory (the pack Ryby; Drahocennosti / Drobné cennosti; Výbava / Bezcenný brak, see LIBRARY). A name that is not in the library is only listed in chat and a warning goes to the console.
 * TESTS: 1d100 against effective STR x 5 (+ helper bonus), capped at 95, a multiple of 5 is critical.
 */
(async () => {
  const macro = this;
  const SCOPE = "world", FLAG = "scarmarkFishing", END = Symbol("end");

  // ------------------------------------------------------------------
  // CONFIG
  // ------------------------------------------------------------------
  const CFG = {
    bite: { nobait: 15, nofish: 20, small: 60, large: 60 },   // default % bite chance by water (nobait: no bait at all)
    strike: 70,                                               // % to set the hook
    wait: [2, 30], waitNobait: [10, 60],                      // seconds from the cast to the bite test
    nibble: [1, 3],                                           // seconds of "Splávek ťuká!" before "Splávek zabral!"
    window: 2,                                                // seconds to strike after "Splávek zabral!"
    bonus: 15, mult: 5,                                       // helper's bonus; target = effective STR x mult
    baitEffect: "u sebe má rybářskou návnadu",                // an effect with this in its name on the fisher: bait may be chosen
    baitAction: "Umožnit rybaření",                           // an item with an action of this name counts as bait
    cap: CONFIG.SCARMARK?.ESL_CAP ?? 95
  };

  // Baits: [item name, bite % in no-fish water, small-fish water, big-fish water]. null = the default of CFG.bite. A bait not listed here uses the defaults.
  const BAITS = [
    ["Slizoučký červ", null, 70, 65],
    ["Mrskající se žížala", null, null, null],
    ["Chlebová kulička", null, null, null]
  ];

  // Where the caught items come from: [pack, folder or null for the whole pack]. Only these are looked at
  const LIBRARY = [["scarmark.fish", null], ["scarmark.valuables", "Drobné cennosti"], ["scarmark.gear", "Bezcenný brak"]];

  // Loot tables: row(highest d100 roll, kind, label, names). kind: item | fish (no test), big | trophy | mega (strength fight). names = item names of the library (one is picked at random); without names the label itself is the item
  const row = (to, kind, label, names) => ({ to, kind, label, names });
  const JUNK = ["Stará bota", "Otlučený hrnek", "Hromada chaluh", "Zrezivělá přezka od opasku", "Shnilé lano"];
  const TABLES = {
    nofish: [
      row(20, "item", "Stará bota"), row(35, "item", "Otlučený hrnek"), row(50, "item", "Hromada chaluh"),
      row(65, "item", "Zrezivělá přezka od opasku"), row(75, "item", "Shnilé lano"), row(85, "item", "Rozbitá bedýnka"),
      row(95, "item", "Hrouda bahna"), row(100, "item", "Drobný nález", ["Ztracený knoflík", "Bezcenná mince"])
    ],
    nobait: [
      row(25, "item", "Stará bota"), row(40, "item", "Otlučený hrnek"), row(55, "item", "Hromada chaluh"),
      row(70, "item", "Zrezivělá přezka od opasku"), row(80, "item", "Shnilé lano"), row(90, "item", "Rozbitá bedýnka"),
      row(95, "item", "Hrouda bahna"), row(100, "item", "Neidentifikovatelný kus odpadu")
    ],
    small: [
      row(35, "fish", "Malá ryba", ["Střevle", "Malý okoun", "Ouklej", "Drobný kapr"]),
      row(60, "item", "Odpadky", JUNK),
      row(80, "fish", "Běžná ryba", ["Plotice", "Cejn", "Menší kapr"]),
      row(90, "fish", "Vzácný drobný úlovek", ["Okoun", "Malý lín", "Mník jednovousý"]),
      row(100, "item", "Zvláštní nález", ["Malý prsten", "Ztracený přívěsek", "Ztracený knoflík"])
    ],
    large: [
      row(15, "fish", "Malá ryba", ["Střevle", "Malý okoun", "Ouklej"]),
      row(35, "fish", "Běžná ryba", ["Kapr", "Cejn", "Štika", "Úhoř"]),
      row(55, "big", "Velká ryba", ["Velký kapr", "Velká štika", "Sumec"]),
      row(70, "item", "Odpadky", JUNK),
      row(80, "fish", "Vzácná ryba", ["Velký úhoř", "Trofejní štika", "Starý sumec"]),
      row(85, "item", "Velmi vzácný nález", ["Starý prsten", "Ztracená ozdoba", "Stará mince"]),
      row(95, "trophy", "Velká trofejní ryba", ["Obrovský kapr", "Trofejní sumec", "Stará štika"]),
      row(100, "mega", "Megaryba", ["Jeseter", "Trofejní losos", "Trofejní amur"])
    ]
  };

  // The strength tests of a fight: one for a big fish, three for a mega fish
  const CATCH = [{ title: "Tah ryby", fail: "Ryba se utrhla a uplavala." }];
  const MEGA = [
    { title: "Udržení prutu", fail: "Prut ti vyklouzl a zmizel ve vodě. Megaryba je pryč." },
    { title: "Odolání tahu megaryby", fail: "Megaryba tě vtáhla do vody!" },
    { title: "Závěrečný souboj", fail: "Megaryba se uvolnila a zmizela v hlubině." }
  ];

  // ------------------------------------------------------------------
  // HELPERS
  // ------------------------------------------------------------------
  const esc = (s) => Handlebars.escapeExpression(String(s ?? ""));
  const warn = (m) => ui.notifications.warn(m);
  const norm = (s) => String(s ?? "").trim().toLocaleLowerCase("cs");
  const fl = (m) => m?.getFlag(SCOPE, FLAG);
  const taken = (pred) => game.messages.some(m => fl(m) && pred(fl(m)));
  const d100 = () => new Roll("1d100").evaluate();
  const secs = ([a, b]) => (a + CONFIG.Dice.randomUniform() * (b - a)) * 1000;
  const level = (roll, target) => (roll <= target ? (roll % 5 ? "ms" : "cs") : (roll % 5 ? "mf" : "cf"));
  const link = (action, label, arg = "") => `<a class="content-link" data-link data-uuid="${macro.uuid}" data-fish="${action}" data-arg="${arg}"><i class="fa-solid fa-fish"></i> ${label}</a>`;
  const card = ({ title, lines = [], result, lvl = "ms", links = [] }) => `
    <div class="scarmark-card test-card"><div class="test-block">
      <div class="card-title">${esc(title)}</div>
      ${lines.map(l => `<div class="card-line">${esc(l)}</div>`).join("")}
      ${result ? `<hr class="card-sep"><div class="test-outcome outcome-${lvl}">${esc(result)}</div>` : ""}
      ${links.length ? `<hr class="card-sep"><div class="card-buttons" style="flex-direction:column;align-items:flex-start">${links.join("")}</div>` : ""}
    </div></div>`;
  const post = (content, { actor, rolls, whisper, flags } = {}) => ChatMessage.create({
    speaker: actor ? ChatMessage.getSpeaker({ actor }) : { alias: "Rybaření" },
    content, rolls, whisper,
    flags: flags ? { [SCOPE]: { [FLAG]: flags } } : undefined
  });

  /** A strength test for an actor: STR x mult + bonus, capped. Same for the fisher and a helper */
  const strengthTest = async (actor, bonus) => {
    const str = Number(actor.system.attributes?.str?.effective) || 0;
    const target = Math.min(CFG.cap, str * CFG.mult + bonus);
    const roll = await d100();
    return { roll, lvl: level(roll.total, target), line: `${actor.name}: síla ${str} x ${CFG.mult}${bonus ? ` + ${bonus}` : ""} = cíl ${target}, hod ${roll.total}` };
  };
  /** Name -> uuid of every item in the LIBRARY packs and folders */
  const library = new Map();
  for ( const [id, folder] of LIBRARY ) {
    try {
      const pack = game.packs.get(id);
      for ( const e of (await pack?.getIndex({ fields: ["folder"] })) ?? [] ) {
        if ( folder && (pack.folders.get(e.folder)?.name !== folder) ) continue;
        if ( !library.has(norm(e.name)) ) library.set(norm(e.name), e.uuid);
      }
    } catch(e) { console.warn(`Rybaření: kompendium ${id} nejde přečíst`, e); }
  }
  /** Copies the library item of this name to the fisher (a fish keeps its Fresh effect); returns the library name, or the given one when the item cannot be given */
  const give = async (actor, name) => {
    try {
      const doc = await fromUuid(library.get(norm(name)) ?? "");
      if ( !doc ) throw new Error("nenalezeno v knihovně");
      await actor.createEmbeddedDocuments("Item", [game.items.fromCompendium(doc)]);
      return doc.name;
    } catch(e) {
      console.warn(`Rybaření: "${name}" se nepodařilo přidat do inventáře`, e);
      return name;
    }
  };
  const CRIT_FAIL = "Ryba tě táhne do vody! Chceš pustit prut?";
  const critText = (released) => released
    ? "Kritický neúspěch! Prut byl puštěn: rybář zůstal na břehu, ryba uplavala."
    : "Kritický neúspěch! Prut zůstal v rukou, ale rybář spadl do vody. Ryba uplavala.";

  // ------------------------------------------------------------------
  // CLICK SIDE: a link in a chat card (the GM's water answer, a helper's "Pomoct")
  // ------------------------------------------------------------------
  const el = scope.event?.target?.closest?.("a[data-fish]");
  if ( el ) {
    const f = fl(game.messages.get(el.closest("[data-message-id]")?.dataset.messageId));
    if ( !f ) return warn("Karta rybaření nebyla nalezena.");
    if ( taken(x => (x.id === f.id) && (x.kind === "end")) ) return warn("Rybaření už skončilo.");

    if ( el.dataset.fish === "env" ) {
      if ( !game.user.isGM ) return warn("Prostředí vybírá GM.");
      if ( taken(x => (x.id === f.id) && x.env) ) return warn("Voda už byla vyhodnocena.");
      const env = el.dataset.arg, none = env === "none";
      return post(card({ title: "Rybaření", lvl: none ? "mf" : "ms", result: none ? "V okolí není vhodná vodní plocha." : "Poblíž je vhodná vodní plocha." }), { flags: { id: f.id, env } });
    }

    // assist
    if ( taken(x => x.helped === f.helpId) ) return warn("Pomáhá už někdo jiný.");
    const sel = canvas.tokens?.controlled ?? [];
    const helper = (sel.length === 1 && sel[0].actor?.isOwner ? sel[0].actor : null) ?? game.user.character ?? game.actors.find(a => (a.type === "character") && a.isOwner);
    if ( !helper ) return warn("Nemáš postavu, za kterou bys mohl pomoct.");
    if ( helper.uuid === f.actorUuid ) return warn("Pomocník musí být jiná postava než rybář.");
    const t = await strengthTest(helper, CFG.bonus);
    const released = t.lvl === "cf"
      ? await foundry.applications.api.DialogV2.confirm({ window: { title: "Rybaření" }, content: `<p>${CRIT_FAIL}</p>`, yes: { label: "Pustit prut" }, no: { label: "Nepustit prut" }, rejectClose: false }) === true
      : null;
    const result = { cs: "Kritický úspěch", ms: "Úspěch", mf: "Neúspěch", cf: critText(released) }[t.lvl];
    return post(card({ title: `${helper.name} pomáhá s taháním`, lines: [t.line], result, lvl: t.lvl }), {
      actor: helper, rolls: [t.roll], flags: { id: f.id, helped: f.helpId, lvl: t.lvl, released, line: t.line }
    });
  }

  // ------------------------------------------------------------------
  // START: the fisher runs the macro
  // ------------------------------------------------------------------
  if ( game.user.isGM && ((macro.ownership.default ?? 0) < CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER) ) {
    await macro.update({ "ownership.default": CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER });
    ui.notifications.info("Hráči teď mohou rybaření spustit a klikat na jeho tlačítka.");
  }
  const picked = canvas.tokens?.controlled ?? [];
  const actor = (picked.length === 1 ? picked[0].actor : null) ?? game.user.character;
  if ( !actor ) return warn("Vyber token své postavy (nebo si nastav postavu v nastavení uživatele).");
  if ( !actor.isOwner ) return warn("Rybařit můžeš jen za svou postavu.");
  if ( !actor.system.attributes?.str ) return warn(`${actor.name} nemá atribut síly.`);

  const id = foundry.utils.randomID();
  const hooks = [];
  /** Resolve with the flags of the first chat message (from any client) of this fishing that matches */
  const waitFor = (pred) => new Promise((resolve) => {
    const h = Hooks.on("createChatMessage", (m) => {
      const f = fl(m);
      if ( f && (f.id === id) && pred(f) ) { Hooks.off("createChatMessage", h); resolve(f); }
    });
    hooks.push(h);
  });

  // 1. The GM answers about the water
  const answered = waitFor(f => f.env);
  await post(card({ title: `${actor.name} chce rybařit`, lines: ["Jestlipak je poblíž vhodná voda?"] }), { actor });
  await post(card({
    title: `${actor.name} chce rybařit!`, lines: ["Nachází se v okolí vhodná vodní plocha?"],
    links: [link("env", "Ne", "none"), link("env", "Ano, ale nejsou tam ryby", "nofish"), link("env", "Ano - malé ryby", "small"), link("env", "Ano - velké ryby", "large")]
  }), { whisper: ChatMessage.getWhisperRecipients("GM").map(u => u.id), flags: { id } });
  const { env } = await answered;
  if ( env === "none" ) { hooks.forEach(h => Hooks.off("createChatMessage", h)); return; }

  // 2. The fisher's window. choose() shows a text and buttons and resolves with the key clicked (or "timeout" after `ms`, or the value of `until`); closing the window throws END
  let settle = null, closed = false, timer;
  const dlg = new foundry.applications.api.DialogV2({
    window: { title: "Rybaření" },
    position: { width: 560 },
    content: `<div style="text-align:center">
      <p class="fish-msg" style="font-size:1.3em;margin:.5em 0"></p>
      <div class="fish-bar" style="height:10px;background:#7a1f1f;visibility:hidden"></div>
      <div class="fish-btns" style="display:flex;gap:.5rem;flex-wrap:wrap;justify-content:center;margin-top:.6rem"></div></div>`,
    buttons: [{ action: "end", label: "Ukončit rybaření", icon: "fa-solid fa-xmark", callback: () => stop() }],
    close: () => stop()
  });
  // The ending must not depend on one hook: the end button, the dialog's close option and its close event all call the same stop()
  const stop = () => {
    if ( closed ) return;
    closed = true;
    clearTimeout(timer);
    settle?.(END);
  };
  dlg.addEventListener?.("close", stop);
  await dlg.render({ force: true });
  const choose = (text, options = {}, { ms, bar, until } = {}) => new Promise((resolve, reject) => {
    if ( closed ) return reject(END);
    clearTimeout(timer);
    const done = (v) => { clearTimeout(timer); settle = null; resolve(v); };
    settle = reject;
    const root = dlg.element;
    root.querySelector(".fish-msg").textContent = text;
    const barEl = root.querySelector(".fish-bar");
    barEl.getAnimations().forEach(a => a.cancel());
    barEl.style.visibility = bar ? "visible" : "hidden";
    if ( bar ) barEl.animate([{ width: "100%" }, { width: "0%" }], { duration: ms, fill: "forwards" });
    root.querySelector(".fish-btns").replaceChildren(...Object.entries(options).map(([key, label]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.style.cssText = "width:auto;height:auto;min-height:2.2rem;padding:.4rem .9rem;line-height:1.2;white-space:nowrap";
      b.addEventListener("click", () => done(key));
      return b;
    }));
    if ( ms ) timer = setTimeout(() => done("timeout"), ms);
    until?.then(done);
  });

  // 3. Bait from the inventory: asked only with the bait effect on the fisher; offers items that have the bait action, spends one unit of the pick
  const baitRows = new Map(BAITS.map(([name, ...chances]) => [norm(name), Object.fromEntries(["nofish", "small", "large"].map((w, i) => [w, chances[i]]))]));
  const biteChance = (bait) => (bait ? baitRows.get(norm(bait))?.[env] : null) ?? CFG.bite[bait ? env : "nobait"];
  const hasBaitEffect = () => actor.effects.some(e => !e.disabled && norm(e.name).includes(norm(CFG.baitEffect)));
  const baitItems = () => actor.items.filter(i => (Number(i.system.quantity ?? 1) > 0) && (i.system.actions ?? []).some(a => !a.disabled && norm(a.name) === norm(CFG.baitAction)));
  /** The name of the bait used (one unit spent: one less in a stack, the last one removes the item), or null for fishing without bait */
  const pickBait = async () => {
    const items = hasBaitEffect() ? baitItems() : [];
    if ( !items.length ) return null;
    const key = await choose("Vyber návnadu:", { ...Object.fromEntries(items.map(i => [i.id, `${i.name}${i.system.quantity > 1 ? ` (${i.system.quantity}x)` : ""}`])), none: "Bez návnady" });
    const item = actor.items.get(key);
    if ( !item ) return null;
    if ( Number(item.system.quantity ?? 1) > 1 ) await item.update({ "system.quantity": item.system.quantity - 1 });
    else await item.delete();
    note({ title: `${actor.name}: návnada`, result: `Použito: ${item.name}`, lvl: "ms" });
    return item.name;
  };

  // The names of everything caught this session (fish and items), listed in chat when the fishing ends
  const caught = [];

  // The fishing's own messages (casts, bait, results) all go into ONE chat message that is updated as the fishing goes on. Calls are queued so that two quick notes never create two messages
  const entries = [];
  let journal = null, queue = Promise.resolve();
  const note = (c) => {
    entries.push(card(c));
    return queue = queue.then(async () => {
      const content = entries.join("");
      if ( journal ) await journal.update({ content });
      else journal = await post(content, { actor, flags: { id, kind: "journal" } });
    }).catch(e => console.error(e));
  };

  // 4. One cast: returns the text of its result, which is also posted to chat with the rolls
  const attempt = async (bait) => {
    const log = { lines: [`Návnada: ${bait ?? "ne"}`], rolls: [] };
    const end = (text, lvl = "mf") => {
      note({ title: `${actor.name}: rybaření`, lines: log.lines, result: text, lvl });
      return text;
    };
    // A successful catch goes into the inventory and into the final list; the text gets the item's own name
    const win = async (name, text, lvl) => {
      const given = await give(actor, name);
      caught.push(given);
      return end(text.replace(name, given), lvl);
    };
    // A silent check leaves no roll or line in the log
    const check = async (label, chance, silent = false) => {
      const r = await d100();
      if ( !silent ) { log.rolls.push(r); log.lines.push(`${label}: hod ${r.total}, šance ${chance} %`); }
      return r.total <= chance;
    };
    const table = bait ? env : "nobait";

    note({ title: `${actor.name} nahazuje udici...` });
    // Without bait the bite roll is silent: a long wait, no word about a fish, and the fisher reels in when tired of waiting
    const reel = bait ? {} : { reel: "Stáhnout udici" };
    const bite = await check("Záběr", biteChance(bait), !bait);
    if ( await choose("Čekáš na záběr...", reel, { ms: secs(bait ? CFG.wait : CFG.waitNobait) }) === "reel" ) return end("Udice stažena.");
    if ( !bite ) {
      if ( bait ) return end("Ale ne! Ta drzá ryba nejenže uplavala, ale ještě sežrala návnadu.");
      await choose("Voda je klidná. Nic se neděje...", reel);
      return end("Udice stažena.");
    }
    if ( await choose("Splávek ťuká!", { strike: "Zaseknout" }, { ms: secs(CFG.nibble) }) === "strike" ) return end("Ale ne... Ryba se lekla a uplavala.");
    if ( await choose("Splávek zabral!", { strike: "Zaseknout!" }, { ms: CFG.window * 1000, bar: true }) !== "strike" ) return end("Ale ne, ryba stihla sežrat návnadu a uplavat!");
    if ( !(await check("Zaseknutí", CFG.strike)) ) return end("Zaseknutí se nepovedlo, ryba uplavala.");

    // The catch
    const r = await d100();
    log.rolls.push(r);
    const found = TABLES[table].find(x => r.total <= x.to);
    const name = found.names ? found.names[(await new Roll(`1d${found.names.length}`).evaluate()).total - 1] : found.label;
    log.lines.push(`Úlovek: ${found.label}, hod ${r.total}`);
    if ( (found.kind === "item") || (found.kind === "fish") ) return await win(name, `Úlovek: ${name}`, "ms");

    // The fight: every test alone or with a helper
    const mega = found.kind === "mega";
    if ( mega ) note({ title: `${actor.name}: MEGARYBA!`, result: `Na druhém konci je ${name}!`, lvl: "cs" });
    for ( const stage of mega ? MEGA : CATCH ) {
      const how = await choose(`${mega ? "MEGARYBA! " : ""}${stage.title}: potřebuješ test síly.`, { alone: "Zkusit to sám", help: "Požádat o pomoc" });
      let t;
      if ( how === "alone" ) {
        t = await strengthTest(actor, 0);
        log.rolls.push(t.roll);
        if ( t.lvl === "cf" ) t.released = await choose(CRIT_FAIL, { yes: "Pustit prut", no: "Nepustit prut" }) === "yes";
      } else {
        const helpId = foundry.utils.randomID();
        const helped = waitFor(f => f.helped === helpId);
        await post(card({
          title: "Pomoci s taháním", lines: [`${actor.name} se snaží vytáhnout velkou rybu! Kdo mu pomůže?`, `Pomocník hodí test síly za svou postavu s bonusem +${CFG.bonus}.`],
          links: [link("assist", "Pomoct")]
        }), { actor, flags: { id, helpId, actorUuid: actor.uuid } });
        t = await choose("Čekáš na pomocníka...", {}, { until: helped });
      }
      log.lines.push(t.line);
      if ( t.lvl === "cf" ) return end(critText(t.released));
      if ( t.lvl === "mf" ) return end(stage.fail);
    }
    return await win(name, mega ? `MEGARYBA ZDOLÁNA! Úlovek: ${name}` : `Úlovek na břehu: ${name}`, mega ? "cs" : "ms");
  };

  // 5. The loop: cast again until the fisher ends the fishing
  let last = "Ha! Vidíš vhodnou vodní plochu!", casts = 0;
  try {
    for ( ;; ) {
      await choose(last, { cast: casts++ ? "Znovu nahodit" : "Nahodit" });
      last = await attempt(await pickBait());
    }
  } catch(e) {
    if ( e !== END ) throw e;
  } finally {
    hooks.forEach(h => Hooks.off("createChatMessage", h));
    if ( !closed ) dlg.close();
    await note({ title: `${actor.name}`, result: "končí s rybařením.", lvl: "mf" });
    // Mark the journal as ended, so that the chat buttons of this fishing stop working
    await journal?.update({ flags: { [SCOPE]: { [FLAG]: { kind: "end" } } } });
    const counts = new Map();
    caught.forEach(n => counts.set(n, (counts.get(n) ?? 0) + 1));
    const list = [...counts].map(([n, c]) => (c > 1 ? `${n} (${c}x)` : n));
    await post(card({ title: "Seznam úlovků:", lines: list.length ? list : ["Nic se nepodařilo chytit."] }), { actor });
  }
})();
