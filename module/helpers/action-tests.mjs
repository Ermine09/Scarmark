/** The tests the Actions panel offers: every attribute, and every skill of the list (config/skills.mjs; stored by key, the character rolls against its own skill with that key). */
import { ATTRIBUTES } from "../config/index.mjs";
import { listSkills } from "./skills.mjs";

/** The groups of the test roll-down: [{ label, options: [{ value, label }] }]. A value is "attribute:<key>" or "skill:<skill key>" (rules/actions.mjs parseActionTest). */
export async function listActionTests() {
  const attributes = Object.entries(ATTRIBUTES).map(([key, attribute]) => ({ value: `attribute:${key}`, label: game.i18n.localize(attribute.label) }));
  const skills = listSkills().map(skill => ({ value: `skill:${skill.key}`, label: skill.name }));
  return [
    { label: game.i18n.localize("SCARMARK.Action.testAttributes"), options: attributes },
    { label: game.i18n.localize("SCARMARK.Action.testSkills"), options: skills }
  ];
}
