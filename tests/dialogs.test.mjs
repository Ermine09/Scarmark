// The dialog and chat card templates (templates/dialogs): what they show and that names are escaped.
import { test } from "node:test";
import assert from "node:assert";
import { createRenderer } from "./support/render.mjs";

const { render } = createRenderer();
const PATH = (name) => `systems/scarmark/templates/dialogs/${name}.hbs`;

test("artifact-use dialog: lists the options, preselects one, escapes the actor name", () => {
  const html = render(PATH("artifact-use"), {
    actor: "Aldric <b>",
    summary: "Will Capacity: 7; Spirit Capacity: 3",
    options: [{ id: "a1", label: "Torc - Class 2", selected: false }, { id: "a2", label: "Rune <x>", selected: true }]
  });
  assert.ok(html.includes("<strong>Aldric &lt;b&gt;</strong>"));
  assert.ok(html.includes("Will Capacity: 7; Spirit Capacity: 3"));
  assert.ok(html.includes('<option value="a1">Torc - Class 2</option>'));
  assert.ok(html.includes('<option value="a2" selected>Rune &lt;x&gt;</option>'));
  assert.ok(html.includes('name="itemId"'));
});

test("recharge dialog: the actor name and what is restored, nothing to choose", () => {
  const html = render(PATH("recharge"), { actor: "Mira" });
  assert.ok(html.includes("<strong>Mira</strong>"));
  assert.ok(!html.includes("<select"));
});

test("capacity card: the card title and one card line per line, escaped", () => {
  const html = render(PATH("capacity-card"), { title: "Recharge <i>", lines: ["Will Capacity: 3 → 9", "Spirit & more"] });
  assert.ok(html.includes('<div class="card-title">Recharge &lt;i&gt;</div>'));
  assert.strictEqual([...html.matchAll(/class="card-line"/g)].length, 2);
  assert.ok(html.includes("Spirit &amp; more"));
});

test("betting dialog: a tile per thing to stake on with a counter per coin kind; the winnings only outside a pot; names escaped", async () => {
  await import("./support/foundry-stub.mjs");
  const { bettingContext } = await import("../module/helpers/betting-view.mjs");
  const request = { prompt: "Stake <b>", stakes: [{ title: "Red", note: "pays 2x" }, { title: "Black", note: "" }], pot: false };
  const html = render(PATH("betting"), bettingContext(request, 150));
  assert.ok(html.includes("<p>Stake &lt;b&gt;</p>"));
  assert.strictEqual([...html.matchAll(/class="sm-stake"/g)].length, 2);
  assert.strictEqual([...html.matchAll(/data-coin="1"/g)].length, 6);
  assert.ok(html.includes("data-count=\"1-2\""));
  assert.ok(html.includes("repeat(2,minmax(0,1fr))"));
  assert.ok(html.includes("data-win=\"0\"") && html.includes("data-profit"));
  assert.ok(html.includes("sm-stake-purse"));
  const pot = render(PATH("betting"), bettingContext({ prompt: "Pot", stakes: [{ title: "Pot", note: "" }], pot: true, mode: "items" }, null));
  assert.ok(!pot.includes("data-win") && !pot.includes("data-profit") && !pot.includes("sm-stake-purse"));
  assert.ok(pot.includes("SCARMARK.Challenge.betPickOne"));
});
