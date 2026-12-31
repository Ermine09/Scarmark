import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import ScarmarkCreatureData from "../module/data/actor-creature.mjs";
import ScarmarkNpcData from "../module/data/actor-npc.mjs";
import ScarmarkAnimalData from "../module/data/actor-animal.mjs";
import { AWARENESS_LEVELS, PATROL_PROFILES } from "../module/config/index.mjs";

test("creature actor has optional patrol field", () => {
  const schema = ScarmarkCreatureData.defineSchema();
  assert.ok(schema.patrol);
  assert.equal(schema.patrol.options.required, false);
});

test("npc actor has optional patrol field", () => {
  const schema = ScarmarkNpcData.defineSchema();
  assert.ok(schema.patrol);
  assert.equal(schema.patrol.options.required, false);
});

test("animal actor has optional patrol field", () => {
  const schema = ScarmarkAnimalData.defineSchema();
  assert.ok(schema.patrol);
  assert.equal(schema.patrol.options.required, false);
});

test("patrol field has correct structure", () => {
  const schema = ScarmarkCreatureData.defineSchema();
  const fields = schema.patrol.args[0];
  assert.ok(fields.movement);
  assert.ok(fields.gaze);
  assert.ok(fields.stops);
  assert.ok(fields.awareness);
  assert.ok(fields.profiles);
});

test("patrol field: awareness defaults to diligent with correct choices", () => {
  const schema = ScarmarkCreatureData.defineSchema();
  const awareness = schema.patrol.args[0].awareness;
  assert.equal(awareness.options.initial, "diligent");
  assert.deepEqual(awareness.options.choices, AWARENESS_LEVELS);
});

test("patrol field: movement has all required subfields", () => {
  const schema = ScarmarkCreatureData.defineSchema();
  const movement = schema.patrol.args[0].movement.args[0];
  assert.ok(movement.speed);
  assert.ok(movement.opensDoors);
  assert.ok(movement.intangible);
  assert.ok(movement.leash);
  assert.ok(movement.leash.args[0].enabled);
  assert.ok(movement.leash.args[0].radius);
});

test("patrol field: gaze has all required subfields", () => {
  const schema = ScarmarkCreatureData.defineSchema();
  const gaze = schema.patrol.args[0].gaze.args[0];
  assert.ok(gaze.mode);
  assert.ok(gaze.sweep);
  assert.ok(gaze.sweepDegrees);
  assert.ok(gaze.turnSpeed);
});

test("patrol field: stops has all required subfields", () => {
  const schema = ScarmarkCreatureData.defineSchema();
  const stops = schema.patrol.args[0].stops.args[0];
  assert.ok(stops.minSec);
  assert.ok(stops.maxSec);
  assert.ok(stops.lookAround);
});

test("patrol field: profiles for all awareness levels", () => {
  const schema = ScarmarkCreatureData.defineSchema();
  const profiles = schema.patrol.args[0].profiles.args[0];
  for (const level of AWARENESS_LEVELS) {
    assert.ok(profiles[level]);
    assert.ok(profiles[level].args[0].active);
    assert.ok(profiles[level].args[0].passive);
    assert.ok(profiles[level].args[0].stopChance);
    assert.ok(profiles[level].args[0].reactions);
  }
});

test("patrol field: profile defaults match config", () => {
  const schema = ScarmarkCreatureData.defineSchema();
  const profiles = schema.patrol.args[0].profiles.args[0];
  for (const level of AWARENESS_LEVELS) {
    const profileField = profiles[level].args[0];
    const configProfile = PATROL_PROFILES[level];
    assert.equal(profileField.active.args[0].angle.options.initial, configProfile.active.angle);
    assert.equal(profileField.active.args[0].range.options.initial, configProfile.active.range);
    assert.equal(profileField.passive.args[0].angle.options.initial, configProfile.passive.angle);
    assert.equal(profileField.passive.args[0].range.options.initial, configProfile.passive.range);
    assert.equal(profileField.stopChance.options.initial, configProfile.stopChance);
  }
});

test("patrol field: reactions are arrays with correct structure", () => {
  const schema = ScarmarkCreatureData.defineSchema();
  const lazy = schema.patrol.args[0].profiles.args[0].lazy;
  const reactions = lazy.args[0].reactions.args[0];
  assert.ok(reactions.active);
  assert.ok(reactions.passive);
  assert.ok(reactions.active.args[0]);
  assert.ok(reactions.active.args[0].args[0].id);
  assert.ok(reactions.active.args[0].args[0].params);
});
