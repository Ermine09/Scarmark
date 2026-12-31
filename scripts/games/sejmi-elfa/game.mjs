/**
 * Sejmi elfa: the game played alone, from a macro (macro.js): the window of window.mjs with a shot that rolls the skill of the actor (shot.mjs). The challenge version is scripts/games/sejmi-elfa.js.
 *
 * Needs Foundry (not tested outside it). Open it with `openSejmiElfa()`.
 */
import { TEXTS } from "./config.mjs";
import { ShotWindow } from "./window.mjs";
import { takeShot, postShots, skillsOf, fill } from "./shot.mjs";
import { controlledActor } from "../../../module/helpers/dice/shared.mjs";

/**
 * Open the game for an actor (the controlled token's, else the user's character).
 * @param {Actor} [actor]
 */
export function openSejmiElfa(actor) {
  actor ??= controlledActor();
  if (!actor) return ui.notifications.warn(TEXTS.noActor);
  const skills = skillsOf(actor);
  if (!skills.length) return ui.notifications.warn(fill(TEXTS.noSkill, { name: actor.name }));
  let number = 0;
  // Every shot goes to the chat as it is taken (a card of its own, here there are no three of them to gather).
  const shoot = async ({ key, aim }) => {
    const shot = await takeShot({ actor, key, aim });
    if (shot) await postShots({ actor, who: actor.name }, [{ number: ++number, shot }]);
    return shot;
  };
  return new ShotWindow({ who: actor.name, skills, shoot }).render({ force: true });
}
