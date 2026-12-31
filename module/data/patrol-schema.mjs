/**
 * Schema field builder for system.patrol: settings for patrolling guards.
 * Used by creature, npc and animal data models only.
 */
import { AWARENESS_LEVELS, PATROL_SPEED_BASES, PATROL_AWARENESS_DEFAULT, PATROL_PROFILES, PATROL_MOVEMENT_DEFAULTS, PATROL_GAZE_DEFAULTS, PATROL_STOPS_DEFAULTS } from "../config/index.mjs";
const fields = foundry.data.fields;

/** A cone of vision: its width (degrees) and length (scene units). */
const coneField = ({ angle, range }) => new fields.SchemaField({
  angle: new fields.NumberField({ required: true, initial: angle, min: 0, max: 360 }),
  range: new fields.NumberField({ required: true, initial: range, min: 0 })
});

/** The reactions of one cone: an id of PATROL_REACTIONS and its parameters. */
const reactionsField = initial => new fields.ArrayField(new fields.SchemaField({
  id: new fields.StringField({ required: true, initial: "", blank: true }),
  params: new fields.ObjectField({ required: true, initial: () => ({}) })
}), { required: true, initial: () => initial.map(r => ({ id: r.id, params: { ...r.params } })) });

/** The stops: whether the guard stops at all, for how long (`maxSec` empty = always `minSec`) and whether it looks around. Required at the top level; a level's own copy has no defaults, so only what it sets overrides. */
const stopsField = ({ required }) => new fields.SchemaField({
  enabled: new fields.BooleanField({ required, initial: required ? PATROL_STOPS_DEFAULTS.enabled : undefined }),
  minSec: new fields.NumberField({ required, initial: required ? PATROL_STOPS_DEFAULTS.minSec : undefined, min: 0 }),
  maxSec: new fields.NumberField({ required, nullable: true, initial: required ? PATROL_STOPS_DEFAULTS.maxSec : undefined, min: 0 }),
  lookAround: new fields.BooleanField({ required, initial: required ? PATROL_STOPS_DEFAULTS.lookAround : undefined })
}, required ? {} : { required: false, initial: undefined });

/** The gaze (same rule as the stops: required at the top level, a level's own copy overrides only what it sets). */
const gazeField = ({ required }) => new fields.SchemaField({
  mode: new fields.StringField({ required, initial: required ? PATROL_GAZE_DEFAULTS.mode : undefined, choices: ["follows", "turns"] }),
  sweep: new fields.StringField({ required, initial: required ? PATROL_GAZE_DEFAULTS.sweep : undefined, choices: ["random", "degrees"] }),
  sweepDegrees: new fields.NumberField({ required, initial: required ? PATROL_GAZE_DEFAULTS.sweepDegrees : undefined, min: 0, max: 180 }),
  turnSpeed: new fields.NumberField({ required, initial: required ? PATROL_GAZE_DEFAULTS.turnSpeed : undefined, min: 0 })
}, required ? {} : { required: false, initial: undefined });

/**
 * Builds the system.patrol SchemaField: an optional nested structure holding patrol settings.
 * - movement: speed basis and multiplier (one slider, PATROL_SPEED_MIN to PATROL_SPEED_MAX), doors, intangible, leash (stored, no longer shown or used)
 * - gaze: follows/turns, sweep mode, turn speed
 * - stops: on/off, min/max seconds, look around (each level may set its own)
 * - awareness: lazy|diligent|zealous
 * - profiles: full settings per level (active/passive cone, stop chance, reactions)
 *
 * Defaults come from config/patrols.mjs.
 *
 * @returns {foundry.data.fields.SchemaField} the patrol field
 */
export function patrolField() {
  return new fields.SchemaField({
    movement: new fields.SchemaField({
      speedBasis: new fields.StringField({ required: true, initial: PATROL_MOVEMENT_DEFAULTS.speedBasis, choices: PATROL_SPEED_BASES }),
      speed: new fields.NumberField({ required: true, initial: PATROL_MOVEMENT_DEFAULTS.speed, min: 0 }),
      speedRandom: new fields.BooleanField({ required: true, initial: PATROL_MOVEMENT_DEFAULTS.speedRandom }),
      speedMin: new fields.NumberField({ required: true, initial: PATROL_MOVEMENT_DEFAULTS.speedMin, min: 0 }),
      speedMax: new fields.NumberField({ required: true, initial: PATROL_MOVEMENT_DEFAULTS.speedMax, min: 0 }),
      opensDoors: new fields.BooleanField({ required: true, initial: PATROL_MOVEMENT_DEFAULTS.opensDoors }),
      intangible: new fields.BooleanField({ required: true, initial: PATROL_MOVEMENT_DEFAULTS.intangible }),
      leash: new fields.SchemaField({
        enabled: new fields.BooleanField({ required: true, initial: PATROL_MOVEMENT_DEFAULTS.leash.enabled }),
        radius: new fields.NumberField({ required: true, initial: PATROL_MOVEMENT_DEFAULTS.leash.radius, min: 0 })
      })
    }),
    gaze: gazeField({ required: true }),
    stops: stopsField({ required: true }),
    awareness: new fields.StringField({ required: true, initial: PATROL_AWARENESS_DEFAULT, choices: AWARENESS_LEVELS }),
    profiles: new fields.SchemaField(
      Object.fromEntries(AWARENESS_LEVELS.map(level => [
        level,
        new fields.SchemaField({
          active: coneField(PATROL_PROFILES[level].active),
          passive: coneField(PATROL_PROFILES[level].passive),
          stopChance: new fields.NumberField({ required: true, initial: PATROL_PROFILES[level].stopChance, min: 0, max: 100 }),
          // What this level does differently from the movement-wide `stops` and `gaze` above: nothing stored means the level follows them (rules/patrol-settings.mjs).
          stops: stopsField({ required: false }),
          gaze: gazeField({ required: false }),
          reactions: new fields.SchemaField({
            active: reactionsField(PATROL_PROFILES[level].reactions.active),
            passive: reactionsField(PATROL_PROFILES[level].reactions.passive)
          })
        })
      ]))
    )
  }, { required: false, initial: undefined });
}
