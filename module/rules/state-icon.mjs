/** The icon of a two-state action (climb on / get down, chain / unchain): one icon whose look follows the state. Pure: no Foundry globals. See docs/VISUAL-STANDARDS.md, "Icons of a two-state action". */

/** The icons Font Awesome has a crossed-out form of; any other icon is crossed out with the CSS class `sm-crossed` (css/base/controls.css). */
export const CROSSED_FORMS = { "fa-link": "fa-link-slash", "fa-droplet": "fa-droplet-slash", "fa-eye": "fa-eye-slash" };

/** The classes (after `fa-solid`) of an icon that stands for an action: the plain icon when the click switches the state on, the crossed-out one when the state is on and the click switches it off. */
export function stateIconClasses(icon, crossed) {
  if (!crossed) return icon;
  return CROSSED_FORMS[icon] ?? `${icon} sm-crossed`;
}
