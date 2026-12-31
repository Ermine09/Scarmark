import { test } from "node:test";
import assert from "node:assert/strict";
import { stateIconClasses, CROSSED_FORMS } from "../module/rules/state-icon.mjs";

test("stateIconClasses: the plain icon while the state is off", () => {
  assert.equal(stateIconClasses("fa-link", false), "fa-link");
  assert.equal(stateIconClasses("fa-paw", false), "fa-paw");
});

test("stateIconClasses: an icon with a crossed-out form of its own uses it, any other is struck through by css", () => {
  assert.equal(stateIconClasses("fa-link", true), "fa-link-slash");
  assert.equal(stateIconClasses("fa-droplet", true), "fa-droplet-slash");
  assert.equal(stateIconClasses("fa-paw", true), "fa-paw sm-crossed");
  assert.equal(stateIconClasses("fa-crown", true), "fa-crown sm-crossed");
  for (const [plain, crossed] of Object.entries(CROSSED_FORMS)) assert.equal(stateIconClasses(plain, true), crossed);
});
