/** The chat card of an esoteric item's Description (spell, invocation, psionic talent), shared privately from the Esoterics tab. */
import { esc } from "./escape.mjs";
import { speak, cardHtml, cardLine } from "./chat.mjs";

/** Post an esoteric item's Description to chat, whispered to every GM and the actor's owners only. */
export async function postEsotericCard(actor, item) {
  const desc = await foundry.applications.ux.TextEditor.implementation.enrichHTML(
    item.system.description ?? "", { relativeTo: item });
  const whisper = game.users.filter(u => u.isGM || actor.testUserPermission(u, "OWNER")).map(u => u.id);
  await speak(actor, cardHtml({ title: esc(item.name), body: cardLine(desc || "-") }), { whisper });
}
