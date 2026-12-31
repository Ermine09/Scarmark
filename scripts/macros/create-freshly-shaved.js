/**
 * Scarmark - Create "Freshly shaved" (maintenance macro, 1.1.0-beta or later)
 * HOW TO USE (GM): paste this entire file into a Script macro and Execute. It adds the Active Effect "Freshly shaved" (Presence +1) to the Effects compendium so an item's action can use it ("add Freshly shaved on Selected token when: Used"). Running it again does nothing if the effect is already there.
 * Comeliness is not an attribute any more (it was folded into Presence in 1.0.36), so the effect raises Presence by 1. To raise something else change CHANGE below (key `system.attributes.<attribute>.base`, or a skill: `system.mods.skill.<Skill Name>`).
 * The compendium must be unlocked: right-click it in the Compendiums sidebar and choose Toggle Edit Lock.
 */
(async () => {
  // Pasted into a world: when the installed system is older than the keys this macro uses, game.i18n would hand back the key itself and the user would read "SCARMARK.something". This one sentence is the only text in the file that cannot come from lang/en.json, because it is what says the lang file is too old (docs/archive/LOCALIZATION-AUDIT.md F-X1).
  const NEEDS = "1.1.15-beta";
  if (!game.i18n.has("SCARMARK.FreshlyShaved.title")) return ui.notifications.error(`This macro needs Scarmark ${NEEDS} or later. Update the system and reload the world (F5).`);

  const T = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

  if ( game.system.id !== "scarmark" ) return ui.notifications.error(T("SCARMARK.Migration.wrongSystem", { script: T("SCARMARK.FreshlyShaved.title") }));
  if ( !game.user.isGM ) return ui.notifications.warn(T("SCARMARK.Migration.gmOnly", { script: T("SCARMARK.FreshlyShaved.title") }));

  const PACK = "scarmark.effects";
  const NAME = "Freshly shaved";
  const CHANGE = { key: "system.attributes.pre.base", type: "add", value: 1, priority: 20, phase: "initial" };

  const pack = game.packs.get(PACK);
  if ( !pack ) return ui.notifications.error(T("SCARMARK.FreshlyShaved.compendiumNotFound", { pack: PACK }));
  if ( pack.locked ) return ui.notifications.warn(T("SCARMARK.FreshlyShaved.compendiumLocked"));

  const index = await pack.getIndex();
  if ( index.some(entry => entry.name === NAME) ) return ui.notifications.info(T("SCARMARK.FreshlyShaved.alreadyExists", { name: NAME }));

  await ActiveEffect.implementation.create({
    name: NAME,
    img: "icons/svg/aura.svg",
    disabled: false,
    transfer: false,
    system: { changes: [CHANGE] }
  }, { pack: PACK });
  ui.notifications.info(T("SCARMARK.FreshlyShaved.done", { name: NAME }));
})();
