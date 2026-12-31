/**
 * Which armor is on (since 1.4.7): a piece protects, wears and lets its effects act only while it is worn. Worn means carried, not packed in a container and put on; natural armor (the Natural armor box, layer 0, or the permanent durability) needs no putting on. Pure.
 */
import { QUALITY_PERMANENT } from "../config/index.mjs";

/** Is the piece a part of the body (a hide, scales): it cannot be taken off. */
export const isNaturalArmor = (system) => Boolean(system?.natural) || system?.layer === 0 || system?.quality === QUALITY_PERMANENT;

/**
 * Does the owner have this armor on?
 *
 * @param {object} system the armor's system data
 * @param {boolean} contained whether it is packed in one of the owner's containers
 */
export const armorIsOn = (system, contained) => Boolean(system?.carried) && !contained && (system.worn !== false || isNaturalArmor(system));

/** Does a new piece on an actor start off? Everything but natural armor does: what is picked up, bought or stolen goes into the inventory. */
export const startsOff = (system) => !isNaturalArmor(system);

/**
 * Must an update take the piece off? It must when it puts the piece away: into a container, or no longer carried. So does bringing it back (carried again, out of a container): it does not put itself on again.
 *
 * @param {{carried?: boolean, container?: string}} before the stored values
 * @param {{carried?: boolean, container?: string}} changes what the update writes to the system data
 */
export const putsAway = (before, changes) => ["carried", "container"].some(key => changes?.[key] !== undefined && changes[key] !== before?.[key]);
