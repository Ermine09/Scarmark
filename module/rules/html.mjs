/** The text of an HTML snippet (a rich-text description, a chat card). Pure: no Foundry globals, no DOM. */

/** The entities the editors and the chat cards write; `&amp;` goes last so that "&amp;lt;" stays "&lt;". */
const decodeEntities = (text) => text.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&amp;/g, "&");

/**
 * The text of an HTML snippet: tags removed, the common entities decoded.
 *
 * Two shapes: with `blocks` the line breaks stay (a `br` and the end of a paragraph, division, list item or heading each make a line, three or more in a row make a blank line, a tag leaves nothing behind); without it the text is one line (a tag leaves a space, runs of white space become one).
 *
 * @param {string} [html]
 * @param {{blocks?: boolean}} [options]
 * @returns {string}
 */
export function stripHtml(html, { blocks = false } = {}) {
  const source = String(html ?? "");
  if (!blocks) return decodeEntities(source.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
  return decodeEntities(source.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|h[1-6])>/gi, "\n").replace(/<[^>]*>/g, "")).replace(/\n{3,}/g, "\n\n").trim();
}
