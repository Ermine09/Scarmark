/** The one HTML escape for Scarmark chat cards, dialogs and attributes. Document and user text (actor, item, skill and injury names, notes) goes through esc() before it is placed in a template string that becomes HTML; null and undefined become "". Escape only where it is rendered as HTML, never text that is stored in a document. Handlebars.escapeExpression escapes & < > " ' ` and =, so the result is also safe inside a quoted attribute. */
export const esc = (value) => Handlebars.escapeExpression(value ?? "");

/** Escape for the value of a single-quoted attribute that holds JSON (data-combat='...', data-addwound='...'): only & and ' need escaping there, and the markup stays identical to what older chat messages already contain. */
export const escAttr = (value) => String(value ?? "").replace(/&/g, "&amp;").replace(/'/g, "&#39;");
