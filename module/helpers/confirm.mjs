/** The one yes/no question of the system: a DialogV2.confirm with a plain-text question (escaped here) and optional HTML under it. */
import { esc } from "./escape.mjs";

/** Ask the user yes or no; true only on yes (closing the dialog is no). `text` is plain text, `html` is already safe markup shown under it, `yes`/`no` relabel the buttons. */
export async function askYesNo({ title, text, html = "", yes, no }) {
  const answer = await foundry.applications.api.DialogV2.confirm({
    window: { title },
    content: `${text ? `<p>${esc(text)}</p>` : ""}${html}`,
    ...(yes ? { yes: { label: yes } } : {}),
    ...(no ? { no: { label: no } } : {}),
    rejectClose: false
  });
  return answer === true;
}

/**
 * Ask which of a few ways to go: the `action` of the button pressed, or null when the dialog is closed.
 *
 * @param {{title: string, text: string, choices: {action: string, label: string, icon?: string}[]}} o `text` is plain text (escaped here)
 */
export async function askChoice({ title, text, choices }) {
  const answer = await foundry.applications.api.DialogV2.wait({
    window: { title },
    content: `<p>${esc(text)}</p>`,
    buttons: choices.map(({ action, label, icon }) => ({ action, label, ...(icon ? { icon } : {}) })),
    rejectClose: false
  });
  return choices.some(choice => choice.action === answer) ? answer : null;
}
