/**
 * Traps and the guards on patrol (docs/PATROLS.md "Traps"): which traps are in the way of a guard.
 */
import { trapBlocksGuard } from "../rules/patrol-walk.mjs";
import { knowsTrap } from "./trap-knowledge.mjs";

/**
 * Whether the trap of an actor is in the way of a guard on patrol: one it knows that cannot be passed. Any other trap is no obstacle (an unknown one goes off by its own rules, a known one that can be passed does not go off).
 *
 * @param {Actor|null|undefined} trapActor the trap actor
 * @param {Actor|null|undefined} guardActor the actor of the guard
 * @returns {boolean}
 */
export const trapStopsGuard = (trapActor, guardActor) => trapBlocksGuard(trapActor?.system, knowsTrap(trapActor, guardActor));
