// The buttons of the chat cards of a shop (helpers/shop-cards.mjs): who sees them, one wiring per card, the click that answers, and the line of a card that is done.
import "./support/foundry-stub.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert";
import { shopButtons, wireShopCard } from "../module/helpers/shop-cards.mjs";

globalThis.HTMLElement = class HTMLElement {};
let gm;
beforeEach(() => { gm = true; globalThis.game.user = { get isGM() { return gm; } }; });

function element() {
  const node = Object.assign(new globalThis.HTMLElement(), { dataset: {}, removed: 0, inserted: [], listeners: 0, listener: null });
  node.querySelector = (selector) => (selector === ".card-buttons" ? { remove: () => { node.removed += 1; } } : { insertAdjacentHTML: (where, html) => node.inserted.push([where, html]) });
  node.addEventListener = (type, listener) => { node.listeners += 1; node.listener = listener; };
  node.press = (action, attribute = "data-sm-shop") => {
    const event = { prevented: false, target: { closest: (selector) => (action && selector === `[${attribute}]` ? { getAttribute: () => action } : null) }, preventDefault() { this.prevented = true; } };
    node.listener(event);
    return event;
  };
  return node;
}
/** A message whose flag is `holder.current`, read each time. */
const card = (holder) => ({ getFlag: () => holder.current });

test("shopButtons: one button per action, its label escaped", () => {
  const html = shopButtons({ accept: "Accept", refuse: "<b>No</b> & \"never\"" });
  assert.match(html, /<button type="button" data-sm-shop="accept">Accept<\/button>/);
  assert.match(html, /data-sm-shop="refuse">&lt;b&gt;No&lt;\/b&gt; &amp; &quot;never&quot;<\/button>/);
  assert.strictEqual(shopButtons({}), "");
});

test("wireShopCard: a click on a button answers with the action and the flag as it is now", () => {
  const holder = { current: { n: 1 } };
  const calls = [];
  const node = element();
  const msg = card(holder);
  wireShopCard(msg, node, { flagKey: "kind", answer: (...args) => calls.push(args) });
  holder.current = { n: 2 };
  const event = node.press("trade");
  assert.strictEqual(event.prevented, true);
  assert.deepStrictEqual(calls, [[msg, { n: 2 }, "trade"]]);
  const other = node.press(null);
  assert.strictEqual(other.prevented, false);
  assert.strictEqual(calls.length, 1, "a click that is not on a button does nothing");
});

test("wireShopCard: the data attribute of the buttons can be another one", () => {
  const calls = [];
  const node = element();
  wireShopCard(card({ current: {} }), node, { flagKey: "kind", answer: (...args) => calls.push(args[2]), attribute: "data-other" });
  node.press("x");
  assert.deepStrictEqual(calls, []);
  node.press("x", "data-other");
  assert.deepStrictEqual(calls, ["x"]);
});

test("wireShopCard: a card is wired once, and not without a flag or a real element", () => {
  const node = element();
  const msg = card({ current: {} });
  wireShopCard(msg, node, { flagKey: "kind", answer() {} });
  wireShopCard(msg, node, { flagKey: "kind", answer() {} });
  assert.strictEqual(node.listeners, 1);
  const bare = element();
  wireShopCard(card({ current: undefined }), bare, { flagKey: "kind", answer() {} });
  assert.strictEqual(bare.listeners, 0);
  assert.deepStrictEqual(bare.dataset, {});
  const notElement = { dataset: {}, addEventListener() { throw new Error("wired"); } };
  wireShopCard(msg, notElement, { flagKey: "kind", answer() {} });
});

test("wireShopCard: somebody who may not answer sees no buttons and cannot press any", () => {
  gm = false;
  const node = element();
  wireShopCard(card({ current: {} }), node, { flagKey: "kind", answer() { throw new Error("answered"); } });
  assert.strictEqual(node.removed, 1);
  assert.strictEqual(node.listeners, 0);
  const own = element();
  wireShopCard(card({ current: { me: true } }), own, { flagKey: "kind", answer() {}, mayAnswer: (flag) => flag.me });
  assert.strictEqual(own.removed, 0);
  assert.strictEqual(own.listeners, 1);
});

test("wireShopCard: a card that is done loses its buttons and shows the line, in italics unless told otherwise, escaped", () => {
  const done = card({ current: { done: "accept" } });
  const node = element();
  wireShopCard(done, node, { flagKey: "kind", answer() {}, doneLine: () => "Done <1>" });
  assert.strictEqual(node.removed, 1);
  assert.strictEqual(node.listeners, 0);
  assert.match(node.inserted[0][0], /beforeend/);
  assert.match(node.inserted[0][1], /<em>Done &lt;1&gt;<\/em>/);
  const plain = element();
  wireShopCard(done, plain, { flagKey: "kind", answer() {}, doneLine: () => "Done", emphasize: false });
  assert.doesNotMatch(plain.inserted[0][1], /<em>/);
  const open = element();
  wireShopCard(card({ current: {} }), open, { flagKey: "kind", answer() {}, doneLine: () => "never" });
  assert.deepStrictEqual(open.inserted, []);
  assert.strictEqual(open.listeners, 1);
});

test("wireShopCard: a done card without a line of its own is wired like an open one", () => {
  const node = element();
  wireShopCard(card({ current: { done: "refuse" } }), node, { flagKey: "kind", answer() {} });
  assert.strictEqual(node.listeners, 1);
});
