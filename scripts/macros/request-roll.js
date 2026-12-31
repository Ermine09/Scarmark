/**
 * Scarmark — Request Roll
 * ------------------------------------------------------------------
 * The GM asks one or more players for a Skill or Attribute test. The players
 * roll it themselves from a button in chat; the test is computed exactly like a
 * roll from the character sheet:
 *   Skill      — 1d100 vs ESL + modifier
 *   Attribute  — 1d100 vs attribute × multiplier (default 5) + modifier
 * The target is capped at 95. Multiples of 5 are critical.
 *
 * Visibility
 *   Public   — the request and the result are visible to everyone.
 *   Private  — the request and the result are visible only to the GM and the
 *              player who rolls.
 *
 * SETUP (once)
 *   1. Create a new Macro, type "Script", name it e.g. "Request Roll", paste this
 *      whole file into it and save. Keep it as a WORLD macro (not in a compendium).
 *   2. Drag it to the GM hotbar.
 *   The first time the GM runs it, the macro gives players "Limited" permission
 *   on itself. That is all a player needs to click the roll button in chat.
 *
 * HOW TO USE (GM)
 *   Run the macro, tick the players, choose Public / Private, Skill / Attribute,
 *   the skill or attribute, and a modifier. Each chosen player gets a button in
 *   the chat card ("Roll: <character>") and clicks it to roll. The GM can click
 *   any player's button to roll on their behalf (e.g. for an offline player).
 *
 * Each player rolls with their assigned character (User Configuration); without
 * one, their first owned Character actor is used. A player can roll each request
 * only once; the GM can always roll again.
 *
 * This one macro handles both sides: run from the hotbar it opens the request
 * dialog; clicked from a request card it performs the roll.
 */
(async () => {
  // Pasted into a world: when the installed system is older than the keys this macro uses, game.i18n would hand back the key itself and the user would read "SCARMARK.something". This one sentence is the only text in the file that cannot come from lang/en.json, because it is what says the lang file is too old (docs/archive/LOCALIZATION-AUDIT.md F-X1).
  const NEEDS = "1.1.14-beta";
  if (!game.i18n.has("SCARMARK.RequestRoll.title")) return ui.notifications.error(`This macro needs Scarmark ${NEEDS} or later. Update the system and reload the world (F5).`);

  const FLAG_SCOPE = "world";
  const REQ_FLAG = "scarmarkRollRequest";
  const RES_FLAG = "scarmarkRollResult";
  const macro = this;
  const esc = (s) => Handlebars.escapeExpression(String(s ?? ""));
  const T = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
  const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `&minus;${Math.abs(n)}` : "&plusmn;0");
  const ESL_CAP = CONFIG.SCARMARK?.ESL_CAP ?? 95;
  const ATTRS = CONFIG.SCARMARK?.attributes ?? {};
  const attrLabel = (key) => (ATTRS[key]?.label ? T(ATTRS[key].label) : key.toUpperCase());
  // An actor's skills: the skills of the list it stores (system.skillList, since 1.2.0) and its old skill items. A skill of the list is asked for by its key (the same in every language), an old item by its name.
  const skillsOf = (actor) => [...(actor?.system?.skillList ?? []), ...(actor?.items.filter(i => i.type === "skill") ?? [])];
  const skillRef = (skill) => skill.key ?? skill.name.trim();
  const findSkill = (actor, ref) => {
    const wanted = String(ref).trim().toLowerCase();
    return skillsOf(actor).find(s => skillRef(s).toLowerCase() === wanted || s.name.trim().toLowerCase() === wanted);
  };

  // ------------------------------------------------------------------
  // PLAYER SIDE: the macro was run by clicking a roll button in a request card
  // ------------------------------------------------------------------
  const link = scope.event?.target?.closest?.("a[data-request-user]");
  if ( link ) {
    const messageId = link.closest("[data-message-id]")?.dataset.messageId;
    const request = game.messages.get(messageId);
    const req = request?.getFlag(FLAG_SCOPE, REQ_FLAG);
    if ( !req ) return ui.notifications.warn(T("SCARMARK.RequestRoll.noRequest"));

    const userId = link.dataset.requestUser;
    if ( !game.user.isGM && (game.user.id !== userId) ) {
      return ui.notifications.warn(T("SCARMARK.RequestRoll.otherPlayer"));
    }
    const actorUuid = req.actors?.[userId];
    const actor = actorUuid ? fromUuidSync(actorUuid) : null;
    if ( !actor ) return ui.notifications.warn(T("SCARMARK.RequestRoll.noCharacter"));
    if ( !actor.isOwner ) return ui.notifications.warn(T("SCARMARK.RequestRoll.notOwner"));

    const already = game.messages.contents.some(m => {
      const r = m.getFlag(FLAG_SCOPE, RES_FLAG);
      return (r?.requestId === request.id) && (r?.userId === userId);
    });
    if ( already && !game.user.isGM ) return ui.notifications.warn(T("SCARMARK.RequestRoll.alreadyRolled"));

    let title, base;
    if ( req.kind === "skill" ) {
      const skill = findSkill(actor, req.key);
      if ( !skill ) return ui.notifications.warn(T("SCARMARK.RequestRoll.noSkill", { name: actor.name, skill: req.key }));
      title = skill.name;
      base = Number(skill.system.esl) || 0;
    } else {
      const attr = actor.system.attributes?.[req.key];
      if ( !attr ) return ui.notifications.warn(T("SCARMARK.RequestRoll.noAttribute", { name: actor.name, attribute: attrLabel(req.key) }));
      title = attrLabel(req.key);
      base = (Number(attr.effective) || 0) * req.multiplier;
    }

    const target = Math.min(ESL_CAP, base + req.modifier);
    const roll = await new Roll("1d100").evaluate();
    const crit = roll.total % 5 === 0;
    const level = roll.total <= target ? (crit ? "cs" : "ms") : (crit ? "cf" : "mf");
    const outcome = T(`SCARMARK.CombatAuto.level.${level}`);
    const requested = req.kind === "attribute"
      ? T("SCARMARK.RequestRoll.requestedLineMultiplied", { multiplier: req.multiplier, modifier: signed(req.modifier) })
      : T("SCARMARK.RequestRoll.requestedLine", { modifier: signed(req.modifier) });

    const content = `
      <div class="scarmark-card test-card">
        <div class="test-block">
          <div class="card-title">${T("SCARMARK.RequestRoll.resultTitle", { label: esc(title), test: T("SCARMARK.Test") })}</div>
          <div class="card-line">${requested}</div>
          <div class="card-line">${T("SCARMARK.Target")}: ${target}</div>
          <div class="card-line">${T("SCARMARK.Roll")}: ${roll.total}</div>
          <hr class="card-sep">
          <div class="test-outcome outcome-${level}">${outcome}</div>
        </div>
      </div>`;

    const data = {
      speaker: ChatMessage.getSpeaker({ actor }),
      content,
      rolls: [roll],
      flags: { [FLAG_SCOPE]: { [RES_FLAG]: { requestId: request.id, userId } } }
    };
    // Private: GM(s) + the requested player, even when the GM rolls on their behalf.
    if ( req.mode === "gm" ) data.whisper = [...new Set([...game.users.filter(u => u.isGM).map(u => u.id), userId])];
    return ChatMessage.create(data, { messageMode: req.mode });
  }

  // ------------------------------------------------------------------
  // GM SIDE: build a request
  // ------------------------------------------------------------------
  if ( !game.user.isGM ) return ui.notifications.warn(T("SCARMARK.RequestRoll.gmOnly"));
  if ( !(macro instanceof Macro) || macro.pack ) {
    return ui.notifications.warn(T("SCARMARK.RequestRoll.worldMacro"));
  }

  // Players need Limited permission on this macro to click its roll buttons.
  const LIMITED = CONST.DOCUMENT_OWNERSHIP_LEVELS.LIMITED;
  if ( (macro.ownership.default ?? 0) < LIMITED ) {
    await macro.update({ "ownership.default": LIMITED });
    ui.notifications.info(T("SCARMARK.RequestRoll.playersAllowed"));
  }

  // Players and the character each one rolls with.
  const players = game.users.filter(u => !u.isGM).map(u => {
    const actor = u.character ?? game.actors.find(a => (a.type === "character") && a.testUserPermission(u, "OWNER"));
    return { user: u, actor };
  }).sort((a, b) => (b.user.active - a.user.active) || a.user.name.localeCompare(b.user.name));
  if ( !players.some(p => p.actor) ) return ui.notifications.warn(T("SCARMARK.RequestRoll.noPlayerCharacter"));

  const skillOptions = [...new Map(players.flatMap(p => skillsOf(p.actor))
    .map(s => [skillRef(s).toLowerCase(), { ref: skillRef(s), name: s.name.trim() }])).values()].sort((a, b) => a.name.localeCompare(b.name));
  const attrKeys = Object.keys(ATTRS);

  const playerRows = players.map(({ user, actor }) => `
    <label style="display:flex;align-items:center;gap:.4rem;margin:.1rem 0;${actor ? "" : "opacity:.5"}">
      <input type="checkbox" name="user" value="${user.id}" ${actor ? "" : "disabled"} ${actor && user.active ? "checked" : ""}>
      <span>${user.active ? "&#9679;" : "&#9675;"} <strong>${esc(user.name)}</strong>
        &mdash; ${actor ? esc(actor.name) : `<em>${T("SCARMARK.RequestRoll.noCharacterNote")}</em>`}</span>
    </label>`).join("");

  const res = await foundry.applications.api.DialogV2.prompt({
    window: { title: T("SCARMARK.RequestRoll.title") },
    position: { width: 420 },
    content: `
      <fieldset>
        <legend>${T("SCARMARK.RequestRoll.players")}</legend>
        ${playerRows}
      </fieldset>
      <div class="form-group">
        <label>${T("SCARMARK.RequestRoll.visibility")}</label>
        <div class="form-fields">
          <label><input type="radio" name="mode" value="public" checked> ${T("SCARMARK.RequestRoll.visibilityPublic")}</label>
          <label><input type="radio" name="mode" value="gm"> ${T("SCARMARK.RequestRoll.visibilityPrivate")}</label>
        </div>
      </div>
      <div class="form-group">
        <label>${T("SCARMARK.RequestRoll.rollType")}</label>
        <div class="form-fields">
          <label><input type="radio" name="kind" value="skill" ${skillOptions.length ? "checked" : "disabled"}> ${T("SCARMARK.RollTest.skill")}</label>
          <label><input type="radio" name="kind" value="attribute" ${skillOptions.length ? "" : "checked"}> ${T("SCARMARK.RollTest.attribute")}</label>
        </div>
      </div>
      <div class="form-group" data-kind="skill">
        <label>${T("SCARMARK.RollTest.skill")}</label>
        <select name="skill">${skillOptions.map(o => `<option value="${esc(o.ref)}">${esc(o.name)}</option>`).join("")}</select>
      </div>
      <div class="form-group" data-kind="attribute">
        <label>${T("SCARMARK.RollTest.attribute")}</label>
        <select name="attr">${attrKeys.map(k => `<option value="${k}">${esc(attrLabel(k))}</option>`).join("")}</select>
      </div>
      <div class="form-group" data-kind="attribute">
        <label>${T("SCARMARK.TestMultiplier")}</label>
        <input type="number" name="multiplier" value="5" min="1" step="1">
      </div>
      <div class="form-group">
        <label>${T("SCARMARK.TestModifier")}</label>
        <input type="number" name="modifier" value="0" step="5" autofocus>
      </div>`,
    render: (event, dialog) => {
      const form = dialog.element.querySelector("form");
      const sync = () => {
        const kind = form.elements.kind.value;
        for ( const el of form.querySelectorAll("[data-kind]") ) el.hidden = el.dataset.kind !== kind;
      };
      for ( const r of form.querySelectorAll('input[name="kind"]') ) r.addEventListener("change", sync);
      sync();
    },
    ok: {
      label: T("SCARMARK.RequestRoll.request"),
      icon: "fa-solid fa-dice-d20",
      callback: (event, button) => {
        const f = button.form.elements;
        return {
          userIds: [...button.form.querySelectorAll('input[name="user"]:checked')].map(i => i.value),
          mode: f.mode.value,
          kind: f.kind.value,
          key: f.kind.value === "skill" ? f.skill.value : f.attr.value,
          multiplier: Math.max(1, Number(f.multiplier.value) || 5),
          modifier: Number(f.modifier.value) || 0
        };
      }
    },
    rejectClose: false
  });
  if ( !res ) return;
  if ( !res.userIds.length ) return ui.notifications.warn(T("SCARMARK.RequestRoll.choosePlayer"));
  if ( !res.key ) return ui.notifications.warn(T("SCARMARK.RequestRoll.chooseTest"));

  // One roll button per chosen player; a player without the skill gets a note instead.
  const chosen = players.filter(p => res.userIds.includes(p.user.id) && p.actor);
  const actors = {};
  const rows = chosen.map(({ user, actor }) => {
    if ( (res.kind === "skill") && !findSkill(actor, res.key) ) {
      return `<div class="card-line">${T("SCARMARK.RequestRoll.lacksSkill", { name: esc(actor.name), user: esc(user.name) })}</div>`;
    }
    actors[user.id] = actor.uuid;
    return `<a class="content-link" data-link data-uuid="${macro.uuid}" data-request-user="${user.id}">`
      + `<i class="fa-solid fa-dice-d20"></i> ${T("SCARMARK.RequestRoll.rollButton", { name: esc(actor.name), user: esc(user.name) })}</a>`;
  });

  const label = res.kind === "skill" ? (skillOptions.find(o => o.ref === res.key)?.name ?? res.key) : attrLabel(res.key);
  const mode = T(res.mode === "gm" ? "SCARMARK.RequestRoll.modePrivate" : "SCARMARK.RequestRoll.modePublic");
  const modeLine = res.kind === "attribute"
    ? T("SCARMARK.RequestRoll.modeLineMultiplied", { mode, multiplier: res.multiplier, modifier: signed(res.modifier) })
    : T("SCARMARK.RequestRoll.modeLine", { mode, modifier: signed(res.modifier) });
  const content = `
    <div class="scarmark-card test-card">
      <div class="card-title">${T("SCARMARK.RequestRoll.cardTitle", { label: esc(label), test: T("SCARMARK.Test") })}</div>
      <div class="card-line">${modeLine}</div>
      <hr class="card-sep">
      <div class="card-buttons" style="flex-direction:column;align-items:flex-start">${rows.join("")}</div>
    </div>`;

  const data = {
    speaker: { alias: game.user.name },
    content,
    flags: { [FLAG_SCOPE]: { [REQ_FLAG]: {
      kind: res.kind, key: res.key, multiplier: res.multiplier, modifier: res.modifier, mode: res.mode, actors
    } } }
  };
  if ( res.mode === "gm" ) data.whisper = [...new Set([...game.users.filter(u => u.isGM).map(u => u.id), ...chosen.map(p => p.user.id)])];
  await ChatMessage.create(data);
})();
