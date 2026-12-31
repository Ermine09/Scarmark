/** A button among the token controls of the scene (getSceneControlButtons). */
import { stateIconClasses } from "../rules/state-icon.mjs";

/** Add a button to the token tools; without an order it goes last. */
export function addTokenTool(controls, { name, title, icon, onChange, order }) {
  const tools = controls.tokens?.tools;
  if (!tools) return;
  tools[name] = { name, title, icon: `fa-solid ${icon}`, order: order ?? Object.keys(tools).length, button: true, visible: true, onChange };
}

/**
 * Show the state of a two-state button among the token controls: its one icon is plain, or crossed out when the state is on and a click switches it off (docs/VISUAL-STANDARDS.md). Call it when the controls are drawn and whenever the state may have changed.
 *
 * @param {string} name the name of the tool
 * @param {{icon: string, crossed: boolean, title?: string}} state `icon` is the plain Font Awesome class, `title` the tooltip of the state
 * @returns {HTMLElement|null} the button, or null when the controls do not show it
 */
export function paintToolIcon(name, { icon, crossed, title }) {
  const button = globalThis.ui?.controls?.element?.querySelector?.(`[data-tool="${name}"]`);
  if (!button) return null;
  for (const cls of [...button.classList]) if (cls.startsWith("fa-") && cls !== "fa-solid") button.classList.remove(cls);
  button.classList.remove("sm-crossed");
  button.classList.add(...stateIconClasses(icon, crossed === true).split(" "));
  if (title) {
    button.dataset.tooltip = title;
    button.setAttribute("aria-label", title);
  }
  return button;
}
