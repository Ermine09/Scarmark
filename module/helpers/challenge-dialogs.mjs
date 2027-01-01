/** Challenges to a game, what the invited player sees: the invitation and the questions a game asks, both with a countdown, and the handlers of the two user queries that bring them (helpers/challenges.mjs sends them). */
import { CHALLENGE_ACCEPTED_MS, CHALLENGE_ASK, CHALLENGE_RESPONSE } from "../config/index.mjs";
import { aimRequest, aimShotOf, askRequest, hasItemNamed, purseTotal, resultSecondsOf, wagerOf } from "../rules/index.mjs";
import { SYSTEM_ID, TEMPLATE_DIR } from "../constants.mjs";
import { esc, escAttr } from "./escape.mjs";
import { fieldValue, fieldValues } from "./form-fields.mjs";
import { COIN_KINDS, moneyWords, stakeItemsOf, setPledge, settleFor, ownedTokenActor } from "./challenge-purse.mjs";
import { coinsOf } from "./shop-gm.mjs";
import { startCounts, coinsOfTile, valueOfTile } from "./stake-math.mjs";
import { bettingContext, bettingColumns } from "./betting-view.mjs";
import { wheelImages } from "./wheel.mjs";
import { loadStored, saveStored, storePart } from "./challenge-store.mjs";
import { localizer } from "./i18n.mjs";

const { DialogV2 } = foundry.applications.api;
const T = localizer("SCARMARK.Challenge");

/** What an unanswered, refused or doubtful invitation is answered with. */
const DECLINE = { accept: false };

/** The invitations this client has been shown (an invitation is shown once), and the challenges it accepted: id -> { userId of the challenger, until }. */
const shown = new Set();
const accepted = new Map();
storePart("accepted", () => Object.fromEntries([...accepted].filter(([, entry]) => entry.until > Date.now())));

/** After a reload: the challenges this client accepted, as stored. */
export function restoreAccepted() {
  for (const [id, entry] of Object.entries(loadStored("accepted"))) if (entry?.until > Date.now() && isText(entry.userId)) accepted.set(id, entry);
}

/** The fixed bets this client's players confirmed: "challengeId:tokenUuid" -> the ante. A game played again may put the same one in without asking (`repeat`); a reload forgets them, so the dialog is shown again. */
const agreedBets = new Map();

/** The small dialogs opened on top of a question (the item picker): they close with it when the time is up. */
const children = new Set();

/** Show a dialog with the time left under it and close it when the time is up. Resolves with what the clicked button returned; null when closed or timed out, except a question (`quitOnClose`) closed with the x, which is { quit: true }. */
async function waitWithCountdown({ title, content, buttons, end, onRender, classes = [], width, quitOnClose = false }) {
  let timer = null;
  let closingPromise = null;
  try {
    const answer = await DialogV2.wait({
      window: { title },
      classes: ["scarmark", "sm-challenge-dialog", ...classes],
      ...(width ? { position: { width } } : {}),
      content: `${content}<p data-challenge-left></p>`,
      buttons,
      rejectClose: false,
      render: (event, dialog) => {
        onRender?.(dialog);
        const left = dialog.element.querySelector("[data-challenge-left]");
        const tick = () => {
          const ms = end - Date.now();
          if (ms <= 0) {
            closingPromise = dialog.close({ animate: false }).catch(() => {});
            return;
          }
          left.textContent = T("left", { seconds: Math.ceil(ms / 1000) });
        };
        tick();
        timer = globalThis.setInterval(tick, 1000);
      }
    });
    // Closed with the x before the time was up: leaving the game, at once. Only the time running out is no answer.
    return answer === null && quitOnClose && Date.now() < end ? { quit: true } : answer;
  } finally {
    globalThis.clearInterval(timer);
    // Wait for the dialog to finish closing before returning (prevents the race where a new dialog opens before the old one closes).
    if (closingPromise) await closingPromise;
    for (const child of children) child.close({ animate: false });
    children.clear();
  }
}

/** The invitation: who challenges to what (and who else is challenged, and the bet when there is one), which of the user's characters take part (any number of the offered ones), Accept and Decline. Resolves with { accept, tokenUuid } (one offered) or { accept, tokenUuids } or null. */
async function showInvitation({ invite, options, end }) {
  const several = options.length > 1;
  const boxes = options.map(option => `<label><input type="checkbox" name="token" value="${escAttr(option.tokenUuid)}" checked> ${esc(option.actorName)}</label>`).join("<br>");
  const picker = several ? `<div class="form-group"><label>${T("pickCharacter")}</label><div>${boxes}</div></div>` : "";
  const text = T("invite", { player: esc(invite.initiator.userName), character: esc(invite.initiator.actorName), game: esc(invite.game.name) });
  const others = invite.others.length ? `<p>${T("inviteOthers", { names: invite.others.map(esc).join(", ") })}</p>` : "";
  const wager = invite.wager ? `<p>${T("inviteWager", { wager: `<strong>${esc(invite.wager)}</strong>` })}</p>` : "";
  return waitWithCountdown({
    title: T("inviteTitle"),
    content: `<p>${text}</p>${others}${wager}${picker}`,
    end,
    buttons: [
      { action: "accept", label: T("accept"), default: true, callback: (event, button) => {
        if (!several) return { accept: true, tokenUuid: options[0].tokenUuid };
        const tokenUuids = fieldValues(button.form, "token");
        return tokenUuids.length ? { accept: true, tokenUuids } : DECLINE;
      } },
      { action: "decline", label: T("decline"), callback: () => DECLINE }
    ]
  });
}

/** The ticking of a multiple question: the OK button waits for the least ticked boxes and the boxes stop at the most. */
function limitTicks(dialog, { min, max }) {
  const boxes = [...dialog.element.querySelectorAll('input[name="choice"]')];
  const ok = dialog.element.querySelector('button[data-action="ok"]');
  const update = () => {
    const count = boxes.filter(box => box.checked).length;
    for (const box of boxes) box.disabled = !box.checked && count >= max;
    if (ok) ok.disabled = count < min;
  };
  for (const box of boxes) box.addEventListener("change", update);
  update();
}

/** A choice of a board as a tile: dice faces at its start ("⚁⚁ Twins (30:1)") are drawn large, a closing "(note)" is the small line under the name. */
function boardCell(choice, index) {
  const [, dice = "", main, note = ""] = /^([\u2680-\u2685]*)\s*(.*?)\s*(?:\(([^()]+)\))?$/.exec(choice);
  return `<button type="button" class="sm-board-cell" data-board="${index}">${dice ? `<span class="sm-board-dice">${esc(dice)}</span>` : ""}<span class="sm-board-main">${esc(main || choice)}</span>${note ? `<small class="sm-board-note">${esc(note)}</small>` : ""}</button>`;
}

/** A board question (a request with groups, for example the bets of a dice table): the choices as tiles in titled groups; a click on a tile answers. The buttons of the dialog stay (hidden) so the answer is the one of any single question. */
function showBoard({ gameName, request, end }) {
  let from = 0;
  const sections = request.groups.map(({ title, size }) => {
    const cells = request.choices.slice(from, from + size).map((choice, offset) => boardCell(choice, from + offset)).join("");
    from += size;
    return `<section class="sm-board-group">${title ? `<h4 class="sm-group-title">${esc(title)}</h4>` : ""}<div class="sm-board-cells">${cells}</div></section>`;
  }).join("");
  return waitWithCountdown({
    title: gameName,
    classes: ["sm-board-dialog"],
    quitOnClose: true,
    content: `<p>${esc(request.prompt)}</p><div class="sm-board">${sections}</div>`,
    end,
    onRender: (dialog) => {
      for (const cell of dialog.element.querySelectorAll("[data-board]")) cell.addEventListener("click", () => dialog.element.querySelector(`button[data-action="${cell.dataset.board}"]`)?.click());
    },
    buttons: request.choices.map((choice, index) => ({ action: String(index), label: esc(choice), callback: () => ({ choice: index }) }))
  });
}

/** The small dialog that picks one of the items still free to stake; resolves with the item or null. */
async function pickStakeItem(free) {
  const options = free.map(item => `<option value="${escAttr(item.id)}">${esc(item.name)} (${esc(moneyWords(item.value))})</option>`).join("");
  const id = await DialogV2.wait({
    window: { title: T("stakeItemTitle") },
    content: `<div class="form-group"><select name="stakeItem">${options}</select></div>`,
    buttons: [{ action: "ok", label: T("stakeItemOk"), default: true, callback: (event, button) => fieldValue(button.form, "stakeItem", "") }],
    render: (event, dialog) => children.add(dialog),
    rejectClose: false
  });
  return free.find(item => item.id === id) ?? null;
}

/** The chip of a staked item: its name and value, and the x that takes it back. */
function stakeChip(tileIndex, item) {
  const chip = document.createElement("span");
  chip.className = "sm-chip";
  chip.textContent = `${item.name} (${moneyWords(item.value)}) `;
  const remove = document.createElement("a");
  remove.dataset.removeItem = String(tileIndex);
  remove.dataset.id = item.id;
  remove.textContent = "x";
  chip.append(remove);
  return chip;
}

/**
 * The betting question of a wheel: the wheel on the left; on the right one bet, on the field picked by its icon, in coins and items. The answer has the shape of showStakes: a stake for each field, empty for all but the picked one.
 */
async function showWheelBet({ gameName, request, end }) {
  const actor = await ownedTokenActor(request.tokenUuid);
  const available = actor ? stakeItemsOf(actor) : [];
  const values = COIN_KINDS.map(kind => kind.value);
  const bet = { counts: values.map(() => 0), items: [] };
  let picked = -1;
  const content = await foundry.applications.handlebars.renderTemplate(`${TEMPLATE_DIR}dialogs/wheel-bet.hbs`, {
    prompt: request.prompt,
    title: gameName,
    purse: actor ? moneyWords(purseTotal(coinsOf(actor))) : "",
    wheel: wheelImages(),
    coinKinds: COIN_KINDS.map(kind => ({ label: T(kind.key) })),
    fields: request.stakes.map((cell, index) => ({ index, title: cell.title, note: cell.note, icon: cell.icon }))
  });
  return waitWithCountdown({
    title: gameName,
    classes: ["sm-stakes-dialog"],
    quitOnClose: true,
    width: 820,
    content,
    end,
    onRender: (dialog) => {
      const root = dialog.element;
      const confirm = root.querySelector('button[data-action="confirm"]');
      const refresh = () => {
        const value = valueOfTile(bet, values);
        bet.counts.forEach((count, kind) => {
          root.querySelector(`[data-count="0-${kind}"]`).textContent = String(count);
          root.querySelector(`[data-coin="-1"][data-kind="${kind}"]`).disabled = count === 0;
        });
        root.querySelector('[data-items="0"]').replaceChildren(...bet.items.map(item => stakeChip(0, item)));
        root.querySelector("[data-total]").textContent = String(value);
        root.querySelector("[data-possible]").textContent = picked < 0 ? "-" : String(Math.round(value * request.stakes[picked].odds));
        if (confirm) confirm.disabled = picked < 0 || value < 1;
      };
      root.addEventListener("change", (event) => {
        if (event.target.name !== "sm-field") return;
        picked = Number(event.target.value);
        refresh();
      });
      root.addEventListener("click", async (event) => {
        const target = event.target.closest("[data-coin], [data-add-item], [data-remove-item]");
        if (!target) return;
        if (target.dataset.coin !== undefined) {
          const kind = Number(target.dataset.kind);
          bet.counts[kind] = Math.max(0, bet.counts[kind] + Number(target.dataset.coin));
        } else if (target.dataset.removeItem !== undefined) {
          bet.items = bet.items.filter(item => item.id !== target.dataset.id);
        } else {
          const taken = new Set(bet.items.map(item => item.id));
          const free = available.filter(item => !taken.has(item.id));
          if (!free.length) return void ui.notifications.info(T("stakeNoItems"));
          const item = await pickStakeItem(free);
          if (item) bet.items.push(item);
        }
        refresh();
      });
      refresh();
    },
    buttons: [
      { action: "confirm", label: T("wheelSpin"), default: true, callback: () => {
        if (picked < 0) return null;
        if (isText(request.tokenUuid)) setPledge(request.tokenUuid, { coins: coinsOfTile(bet, values), items: bet.items.map(item => item.id), value: valueOfTile(bet, values) });
        const items = bet.items.map(({ id, name, value }) => ({ id, name, value }));
        return { stakes: request.stakes.map((cell, index) => (index === picked ? { counts: [...bet.counts], items } : { counts: values.map(() => 0), items: [] })) };
      } },
      { action: "quit", label: T("stakeQuit"), callback: () => ({ quit: true }) }
    ]
  });
}

/**
 * A betting question, the same input in every game: a tile for each thing to stake on with its grey note, the coins to stake (a counter for each kind: Pfennig, Griwna, Gulden, changed with - and +), the items to stake (the + button picks one from the character's inventory; it counts for its value), what it would win (worked out from the odds the game gave; not for a pot), the totals under the tiles and the buttons Confirm bet and Stop playing. Nothing limits a stake to what the character holds. Resolves with { stakes: [{ counts, items }] } or { quit: true } or null.
 */
async function showStakes({ gameName, request, end, challengeId }) {
  if (request.wheel) return showWheelBet({ gameName, request, end });
  const actor = await ownedTokenActor(request.tokenUuid);
  const available = actor ? stakeItemsOf(actor) : [];
  // A game of money has a fixed bet, put in coins (Gulden first) and not to be changed; a game of items takes one item of the player's choice, whatever its value.
  const ante = request.mode === "money" ? request.ante : 0;
  const values = COIN_KINDS.map(kind => kind.value);
  const state = request.stakes.map(() => ({ counts: ante ? startCounts(ante, values) : values.map(() => 0), items: [] }));
  const bet = `${challengeId}:${request.tokenUuid}`;
  // Only what this player confirmed before, for the same challenge and the same amount.
  if (request.repeat && actor && ante && agreedBets.get(bet) === ante) {
    setPledge(request.tokenUuid, { coins: ante, items: [], value: ante });
    return { stakes: state.map(tile => ({ counts: [...tile.counts], items: [] })) };
  }
  const content = await foundry.applications.handlebars.renderTemplate(`${TEMPLATE_DIR}dialogs/betting.hbs`, bettingContext(request, actor ? purseTotal(coinsOf(actor)) : null));
  return waitWithCountdown({
    title: gameName,
    classes: ["sm-stakes-dialog"],
    quitOnClose: true,
    width: 260 * bettingColumns(request.stakes.length) + 40,
    content,
    end,
    onRender: (dialog) => {
      const root = dialog.element;
      const confirm = root.querySelector('button[data-action="confirm"]');
      const refresh = () => {
        let total = 0;
        let profit = 0;
        request.stakes.forEach((cell, index) => {
          const tile = state[index];
          const value = valueOfTile(tile, values);
          total += value;
          profit += Math.round(value * cell.odds);
          tile.counts.forEach((count, kind) => {
            root.querySelector(`[data-count="${index}-${kind}"]`).textContent = String(count);
            root.querySelector(`[data-coin="-1"][data-tile="${index}"][data-kind="${kind}"]`).disabled = count === 0;
          });
          const win = root.querySelector(`[data-win="${index}"]`);
          if (win) win.textContent = moneyWords(Math.round(value * cell.odds));
          root.querySelector(`[data-items="${index}"]`).replaceChildren(...tile.items.map(item => stakeChip(index, item)));
        });
        root.querySelector("[data-total]").textContent = moneyWords(total);
        const gain = root.querySelector("[data-profit]");
        if (gain) gain.textContent = moneyWords(profit);
        const one = state[0].items.length === 1;
        if (confirm) confirm.disabled = request.mode === "items" ? !one : !request.pot && total < 1;
        // A fixed bet has no counters; a game of items only the one item.
        root.querySelectorAll(".sm-coin-grid, .sm-stake-ask").forEach(node => { node.hidden = Boolean(request.mode); });
        root.querySelectorAll("[data-add-item]").forEach(node => { node.hidden = request.mode === "money" || (request.mode === "items" && one); });
      };
      root.addEventListener("click", async (event) => {
        const target = event.target.closest("[data-coin], [data-add-item], [data-remove-item]");
        if (!target) return;
        if (target.dataset.coin !== undefined) {
          const tile = state[Number(target.dataset.tile)];
          const kind = Number(target.dataset.kind);
          tile.counts[kind] = Math.max(0, tile.counts[kind] + Number(target.dataset.coin));
        } else if (target.dataset.removeItem !== undefined) {
          const tile = state[Number(target.dataset.removeItem)];
          tile.items = tile.items.filter(item => item.id !== target.dataset.id);
        } else {
          const taken = new Set(state.flatMap(tile => tile.items.map(item => item.id)));
          const free = available.filter(item => !taken.has(item.id));
          if (!free.length) return void ui.notifications.info(T("stakeNoItems"));
          const item = await pickStakeItem(free);
          if (item) state[Number(target.dataset.addItem)].items.push(item);
        }
        refresh();
      });
      refresh();
    },
    buttons: [
      { action: "confirm", label: T("stakeConfirm"), default: true, callback: () => {
        const stakes = state.map(tile => ({ counts: [...tile.counts], items: tile.items.map(({ id, name, value }) => ({ id, name, value })) }));
        if (isText(request.tokenUuid)) setPledge(request.tokenUuid, { coins: state.reduce((sum, tile) => sum + coinsOfTile(tile, values), 0), items: state.flatMap(tile => tile.items.map(item => item.id)), value: state.reduce((sum, tile) => sum + valueOfTile(tile, values), 0) });
        if (ante) agreedBets.set(bet, ante);
        return { stakes };
      } },
      { action: "quit", label: T("stakeQuit"), callback: () => ({ quit: true }) }
    ]
  });
}

/** A question of a game: its prompt and a button for each choice, or (a multiple question) a box for each choice and an OK button. Resolves with { choice: index } or { choices: [index] } or null. Also used on the challenger's own client. */
export async function showQuestion({ gameName, request, end, challengeId }) {
  if (request.groups) return showBoard({ gameName, request, end });
  if (request.stakes) return showStakes({ gameName, request, end, challengeId });
  if (request.multi) {
    const box = (choice, index) => request.row
      ? `<label style="display:flex;flex-direction:column;align-items:center;gap:4px;min-width:2.5em"><strong>${esc(choice)}</strong><input type="checkbox" name="choice" value="${index}"></label>`
      : `<label><input type="checkbox" name="choice" value="${index}"> ${esc(choice)}</label>`;
    const boxes = request.choices.map(box).join(request.row ? "" : "<br>");
    const wrap = request.row ? `<div style="display:flex;justify-content:center;gap:12px">${boxes}</div>` : `<div>${boxes}</div>`;
    return waitWithCountdown({
      title: gameName,
      quitOnClose: true,
      content: `<p>${esc(request.prompt)}</p><p><small>${T("multiHint", request.multi)}</small></p><div class="form-group">${wrap}</div>`,
      end,
      onRender: (dialog) => limitTicks(dialog, request.multi),
      buttons: [{ action: "ok", label: T("multiOk"), default: true, callback: (event, button) => ({ choices: fieldValues(button.form, "choice").map(Number) }) }]
    });
  }
  return waitWithCountdown({
    title: gameName,
    quitOnClose: true,
    content: `<p>${esc(request.prompt)}</p>`,
    end,
    // The button that leaves the game keeps the action "leave", so that the stylesheet can put it at the far left.
    buttons: request.choices.map((choice, index) => ({ action: choice === request.leave ? "leave" : String(index), label: esc(choice), callback: () => ({ choice: index }) }))
  });
}

const isText = (value) => typeof value === "string" && value !== "";

/** The invitation as it arrived, when it is whole; else null. Nothing else of the payload is read. */
function readInvite(payload) {
  const { id, game: gameData, initiator, options, remainingMs, wager, others } = payload ?? {};
  const optionsOk = Array.isArray(options) && options.length > 0 && options.length <= 50 && options.every(option => isText(option?.tokenUuid) && isText(option?.actorName));
  const ok = isText(id) && isText(gameData?.name) && isText(initiator?.userId) && isText(initiator?.userName) && isText(initiator?.actorName) && optionsOk && Number.isFinite(remainingMs) && remainingMs > 0;
  return ok ? { id, game: { name: gameData.name }, initiator: { userId: initiator.userId, userName: initiator.userName, actorName: initiator.actorName }, options: options.map(({ tokenUuid, actorName }) => ({ tokenUuid, actorName })), remainingMs, wager: wagerOf(wager), others: (Array.isArray(others) ? others : []).filter(isText).slice(0, 20) } : null;
}

/**
 * The user query that brings an invitation (the invited user's client answers it). Only the user that is named as the challenger can send it, it is shown once, and only characters this user owns are offered. The answer is the return value: { accept, tokenUuid }.
 */
export async function handleInvite(payload, options) {
  const end = Date.now() + Math.min(Number(payload?.remainingMs), CHALLENGE_RESPONSE.max * 1000);
  const invite = readInvite(payload);
  const sender = options?.user;
  if (!invite || !sender || sender.id !== invite.initiator.userId || shown.has(invite.id)) return DECLINE;
  shown.add(invite.id);
  const mine = [];
  for (const option of invite.options) {
    if (await ownedTokenActor(option.tokenUuid)) mine.push(option);
  }
  if (!mine.length) return DECLINE;
  const reply = await showInvitation({ invite, options: mine, end });
  if (!reply?.accept) return DECLINE;
  accepted.set(invite.id, { userId: sender.id, until: Date.now() + CHALLENGE_ACCEPTED_MS });
  void saveStored();
  return reply;
}

/** Whether the sender of a query is the challenger of a challenge this client accepted (and the time it lets that challenge ask is not over). */
function mayAsk(challengeId, options) {
  const known = accepted.get(challengeId);
  return Boolean(known) && known.until >= Date.now() && known.userId === options?.user?.id;
}

/** The user query that brings a question of a game: only the challenger of a challenge this client accepted may ask. The answer is { choice: index }. */
export async function handleAsk(payload, options) {
  const end = Date.now() + Math.min(Number(payload?.request?.seconds) * 1000 || 0, CHALLENGE_ASK.max * 1000);
  const request = askRequest(payload?.request);
  if (!request || !isText(payload?.gameName) || !mayAsk(payload?.challengeId, options)) return {};
  return (await showQuestion({ gameName: payload.gameName, request, end, challengeId: payload.challengeId })) ?? {};
}

/** The part of the game Sejmi elfa that runs on the client of the player (the window to aim in); loaded when a shot is asked, so a world that never plays the game never loads it. */
const aimModule = () => import(`/systems/${SYSTEM_ID}/scripts/games/sejmi-elfa/challenge.mjs`);

/** A shot of a game to aim: the window of the character's owner, which resolves with { key, x, y } (the skill and the place), or {} when nothing was aimed. Also used on the challenger's own client. */
export async function showAim({ gameName, tokenUuid, request, end }) {
  const actor = await ownedTokenActor(tokenUuid);
  if (!actor) return {};
  const { askAim } = await aimModule();
  return askAim({ gameName, tokenUuid, who: actor.name, request, end });
}

/** The user query that brings a shot to aim: only the challenger of a challenge this client accepted may ask, and only for a character this user owns. The answer is { key, x, y }. */
export async function handleAim(payload, options) {
  const request = aimRequest(payload?.request);
  if (!request || !isText(payload?.gameName) || !isText(payload?.tokenUuid) || !mayAsk(payload?.challengeId, options)) return {};
  return showAim({ gameName: payload.gameName, tokenUuid: payload.tokenUuid, request, end: Date.now() + request.seconds * 1000 });
}

/** Where the shot landed, shown in the window that aimed it; resolves when the player closed the window or the time is up. Also used on the challenger's own client. */
export async function showAimResult({ tokenUuid, shot, end }) {
  const { showAimShot } = await aimModule();
  return showAimShot({ tokenUuid, shot, end });
}

/** The user query that shows the player where the shot landed: only the challenger of a challenge this client accepted may send it. The answer is { shown }. */
export async function handleAimResult(payload, options) {
  const shot = aimShotOf(payload?.shot);
  if (!shot || !isText(payload?.tokenUuid) || !mayAsk(payload?.challengeId, options)) return {};
  return showAimResult({ tokenUuid: payload.tokenUuid, shot, end: Date.now() + resultSecondsOf(payload.seconds) * 1000 });
}

/** The user query that asks the owner of a character to settle a bet on it (take what was lost, pay what was won): only the challenger of a challenge this client accepted may ask. The answer is { ok, taken, debt, given, lost }. */
export async function handleSettle(payload, options) {
  if (!mayAsk(payload?.challengeId, options)) return { ok: false, reason: "refused" };
  return settleFor(payload);
}

/** Whether the character of this token holds an item of this name (some of it left), judged from the documents of this client. */
export async function holdsItem(tokenUuid, name) {
  const token = await fromUuid(tokenUuid);
  const actor = token?.documentName === "Token" ? token.actor : null;
  return !!actor && hasItemNamed(actor.items.map(item => ({ name: item.name, quantity: item.system?.quantity })), name);
}

/** The user query that asks whether a character of this user holds an item: only the challenger of a challenge this client accepted may ask, and only about a character this user owns. The answer is { has }. */
export async function handleHas(payload, options) {
  if (!mayAsk(payload?.challengeId, options) || !isText(payload?.tokenUuid) || !isText(payload?.name)) return {};
  if (!(await ownedTokenActor(payload.tokenUuid))) return {};
  return { has: await holdsItem(payload.tokenUuid, payload.name) };
}
