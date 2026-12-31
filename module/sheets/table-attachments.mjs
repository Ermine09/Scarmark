/**
 * The window of a roll table's attachments: every result of the table with the effects and actions attached to it, and a roll-down to attach more (an effect of the effect library, an entry of the action library; as many as wanted, none required). Opened from the header of the table's sheet (foundry/table-hooks.mjs). The list of a result is saved in a flag of the result (helpers/table-attachments.mjs).
 */
import { TEMPLATE_DIR } from "../constants.mjs";
import { ATTACHED_EFFECT, ATTACHED_ACTION } from "../rules/index.mjs";
import { warn } from "../helpers/notify.mjs";
import { listEffectLibrary } from "../helpers/effect-library.mjs";
import { listActionLibrary } from "../helpers/action-library.mjs";
import { attachedOf, attach, detach, resultText } from "../helpers/table-attachments.mjs";
import { makeAccessible } from "./a11y.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** The range of a result as the table shows it: "3" or "4-6". */
const rangeText = (result) => {
  const [low, high] = result.range ?? [];
  return low === high ? `${low}` : `${low}-${high}`;
};

export default class TableAttachmentsWindow extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    classes: ["scarmark", "table-attachments"],
    position: { width: 560, height: "auto" },
    window: { icon: "fa-solid fa-link", resizable: true },
    actions: { detach: TableAttachmentsWindow.#onDetach }
  };

  static PARTS = { body: { template: `${TEMPLATE_DIR}dialogs/table-attachments.hbs` } };

  #table;

  constructor(table, options = {}) {
    super({ id: `scarmark-table-attachments-${table.id}`, ...options });
    this.#table = table;
  }

  /** @override */
  get title() {
    return game.i18n.format("SCARMARK.TableAttach.title", { table: this.#table.name });
  }

  /** The roll-down of what can be attached: the effect library by pack, then the action library. The value says what it is: "effect|<uuid>" or "action|<uuid>". */
  async #choices() {
    const effects = (await listEffectLibrary()).map(group => ({ label: group.label, options: group.entries.map(entry => ({ value: `${ATTACHED_EFFECT}|${entry.uuid}`, label: entry.name })) }));
    const actions = (await listActionLibrary()).map(entry => ({ value: `${ATTACHED_ACTION}|${entry.uuid}`, label: entry.name }));
    return [...effects, { label: game.i18n.localize("SCARMARK.TableAttach.actionsGroup"), options: actions }].filter(group => group.options.length);
  }

  /** @override */
  async _prepareContext() {
    const rows = this.#table.results.contents
      .slice()
      .sort((a, b) => (a.range?.[0] ?? 0) - (b.range?.[0] ?? 0))
      .map(result => ({
        id: result.id,
        range: rangeText(result),
        text: resultText(result) || "-",
        attached: attachedOf(result).map((entry, index) => ({ index, name: entry.name || entry.uuid, isEffect: entry.kind === ATTACHED_EFFECT }))
      }));
    return { rows, groups: await this.#choices(), editable: this.#table.isOwner };
  }

  /** @override A roll-down that is set to something attaches it. */
  _onRender() {
    for (const select of this.element.querySelectorAll("select[data-attach]")) {
      select.addEventListener("change", () => this.#attach(select.dataset.attach, select.value));
    }
    makeAccessible(this.element);
  }

  async #save(change) {
    try {
      await change();
    } catch (error) {
      console.warn("Scarmark | saving what is attached to a table result failed", error);
      warn("SCARMARK.TableAttach.cannotSave");
    }
    this.render();
  }

  #attach(resultId, value) {
    const result = this.#table.results.get(resultId);
    const [kind, uuid] = String(value).split("|");
    if (!result || !uuid) return;
    return this.#save(async () => attach(result, { kind, uuid, name: (await fromUuid(uuid))?.name ?? "" }));
  }

  static #onDetach(event, target) {
    const result = this.#table.results.get(target.dataset.resultId);
    if (result) this.#save(() => detach(result, Number(target.dataset.index)));
  }
}
