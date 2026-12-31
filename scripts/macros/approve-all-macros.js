/**
 * Approve every unapproved script macro of the world (Foundry 14.371+). Run as a Gamemaster.
 * The list with authors is shown first: an approved macro can be run by other users, the GM included, with their rights.
 */
const NEEDS = "1.6.3";
// The one literal text: with a system older than these keys the user would read the key itself.
if (!game.i18n.has("SCARMARK.ApproveMacros.title")) return ui.notifications.error(`This macro needs Scarmark ${NEEDS} or later. Update the system and reload the world (F5).`);
const T = (key, data) => (data ? game.i18n.format(`SCARMARK.ApproveMacros.${key}`, data) : game.i18n.localize(`SCARMARK.ApproveMacros.${key}`));
if (!game.user.isGM) return ui.notifications.warn(T("gmOnly"));

const waiting = game.macros.filter(m => m.type === "script" && !m.isApproved);
if (!waiting.length) return ui.notifications.info(T("none"));

const escape = foundry.utils.escapeHTML;
const rows = waiting
  .map(m => `<li>${escape(m.name)} <em>(${escape(game.users.get(m._source.author)?.name ?? T("unknown"))})</em></li>`)
  .join("");

const confirmed = await foundry.applications.api.DialogV2.confirm({
  window: { title: T("title", { count: waiting.length }) },
  position: { width: 480 },
  content: `<p>${T("warning")}</p><ul style="max-height:400px;overflow:auto">${rows}</ul>`
});
if (!confirmed) return;

let done = 0;
for (const macro of waiting) {
  try {
    await macro.update({ approver: game.user.id });
    done++;
  } catch (error) {
    console.error(macro.name, error);
  }
}
ui.notifications.info(T("done", { done, count: waiting.length }));
