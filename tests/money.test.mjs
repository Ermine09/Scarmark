// Paying with coins (rules/money.mjs).
import { test } from "node:test";
import assert from "node:assert";
import { wholeCount, defaultPayment, paymentWith, changeCoins, priceInPfennigs, purseTotal, coinPiles, spreadCoins } from "../module/rules/index.mjs";

const purse = (...pairs) => pairs.map(([id, value, count]) => ({ id, value, count }));
const CHANGE = [100, 10, 1];

test("money: the price is rounded up to a whole pfennig, never below 0", () => {
  assert.deepStrictEqual([priceInPfennigs(93), priceInPfennigs(0.2), priceInPfennigs(-4), priceInPfennigs("x")], [93, 1, 0, 0]);
});

test("money: the smallest coins go first: 93 pfennigs from 131 pfennigs, groschen and a gulden are paid in pfennigs", () => {
  const pay = defaultPayment(93, purse(["pf", 1, 131], ["gr", 10, 9], ["gu", 100, 1]), CHANGE);
  assert.deepStrictEqual([pay.ok, pay.paid, pay.used, pay.change], [true, 93, { pf: 93 }, []]);
});

test("money: when the pfennigs run out the next coins follow, and what was not needed is put back (23 pfennigs and 7 groschen)", () => {
  const pay = defaultPayment(93, purse(["pf", 1, 30], ["gr", 10, 9]), CHANGE);
  assert.deepStrictEqual([pay.paid, pay.used, pay.change], [93, { pf: 23, gr: 7 }, []]);
});

test("money: a few pfennigs and a gulden: the gulden is paid alone and the change comes back", () => {
  const pay = defaultPayment(93, purse(["gu", 100, 1], ["pf", 1, 50]), CHANGE);
  assert.deepStrictEqual([pay.paid, pay.used], [100, { gu: 1 }]);
  assert.deepStrictEqual(pay.change, [{ value: 1, count: 7 }]);
  assert.strictEqual(pay.changeTotal, 7);
});

test("money: of the sums above the price the smallest wins, not the one with the biggest coin", () => {
  const pay = defaultPayment(93, purse(["gu", 100, 2]), CHANGE);
  assert.deepStrictEqual([pay.paid, pay.used], [100, { gu: 1 }]);
});

test("money: a purse that is too poor is not ok and says how much is missing", () => {
  const pay = defaultPayment(500, purse(["gu", 100, 2]), CHANGE);
  assert.deepStrictEqual([pay.ok, pay.missing], [false, 300]);
});

test("money: a price of 0 costs no coin", () => {
  const pay = defaultPayment(0, purse(["gu", 100, 1]), CHANGE);
  assert.deepStrictEqual([pay.ok, pay.paid, pay.used], [true, 0, {}]);
});

test("money: coins of no value or no count are left out; the total counts the rest", () => {
  assert.strictEqual(purseTotal(purse(["a", 0, 5], ["b", 10, 0], ["c", 5, 3])), 15);
});

test("money: the change is given back in the largest coins first", () => {
  assert.deepStrictEqual(changeCoins(137, CHANGE), [{ value: 100, count: 1 }, { value: 10, count: 3 }, { value: 1, count: 7 }]);
  assert.deepStrictEqual(changeCoins(0, CHANGE), []);
});

test("money: the coins the payer chose: enough gives change, too few says what is missing, too many are cut to what the payer has", () => {
  const have = purse(["pf", 1, 131], ["gu", 100, 1]);
  const gulden = paymentWith(93, have, { gu: 1 }, CHANGE);
  assert.deepStrictEqual([gulden.ok, gulden.paid, gulden.change], [true, 100, [{ value: 1, count: 7 }]]);
  const few = paymentWith(93, have, { pf: 50 }, CHANGE);
  assert.deepStrictEqual([few.ok, few.missing], [false, 43]);
  const many = paymentWith(93, have, { pf: 9999 }, CHANGE);
  assert.deepStrictEqual([many.used, many.paid], [{ pf: 131 }, 131]);
});

test("money: the stacks of one coin are one pile, the cheapest coin first", () => {
  const piles = coinPiles([
    { id: "a", value: 1, count: 1, depth: 0, name: "Pfennig" },
    { id: "b", value: 1, count: 12, depth: 1, name: "Pfennig" },
    { id: "c", value: 1, count: 10, depth: 2, name: "Pfennig" },
    { id: "d", value: 10, count: 3, depth: 0, name: "Groschen" },
    { id: "e", value: 100, count: 0, depth: 0, name: "Gulden" }
  ]);
  assert.deepStrictEqual(piles.map(pile => [pile.id, pile.value, pile.count]), [["1", 1, 23], ["10", 10, 3]]);
  assert.deepStrictEqual(piles[0].stacks.map(stack => stack.id), ["a", "b", "c"]);
});

test("money: coins are taken from the person first, then the container, then the nested one", () => {
  const [pile] = coinPiles([
    { id: "deep", value: 1, count: 10, depth: 2 },
    { id: "purse", value: 1, count: 12, depth: 1 },
    { id: "pocket", value: 1, count: 1, depth: 0 }
  ]);
  assert.deepStrictEqual(spreadCoins(pile, 1), [{ id: "pocket", count: 1 }]);
  assert.deepStrictEqual(spreadCoins(pile, 5), [{ id: "pocket", count: 1 }, { id: "purse", count: 4 }]);
  assert.deepStrictEqual(spreadCoins(pile, 23), [{ id: "pocket", count: 1 }, { id: "purse", count: 12 }, { id: "deep", count: 10 }]);
  assert.deepStrictEqual(spreadCoins(pile, 99), spreadCoins(pile, 23));
  assert.deepStrictEqual(spreadCoins(pile, 0), []);
});

test("money: a pile pays like a coin kind (its id is its value)", () => {
  const piles = coinPiles([{ id: "a", value: 1, count: 5, depth: 1 }, { id: "b", value: 1, count: 5, depth: 0 }, { id: "c", value: 10, count: 1, depth: 0 }]);
  const payment = defaultPayment(12, piles, [100, 10, 1]);
  assert.strictEqual(payment.ok, true);
  assert.deepStrictEqual(payment.used, { 1: 2, 10: 1 });
});

test("wholeCount: a non-negative whole number; anything else is 0", () => {
  assert.strictEqual(wholeCount(3.9), 3);
  assert.strictEqual(wholeCount("4"), 4);
  assert.strictEqual(wholeCount(-2), 0);
  assert.strictEqual(wholeCount("x"), 0);
  assert.strictEqual(wholeCount(undefined), 0);
  assert.strictEqual(wholeCount(null), 0);
});
