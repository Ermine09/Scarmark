/**
 * Kolo Štěstěny - hra pro výzvu ke hře (složka "Hospodské hry"). Jen pravidla hry: výzvu, pozvánky, sázku a hráče zajišťuje Scarmark (docs/CHALLENGES.md).
 *
 * Hraje se kolo za kolem. Všichni naráz vsadí na výplatu, o které si myslí, že na ni kolo ukáže; pak se jednou pro všechny vylosuje dílek (bez kostek; dílek kola po směru hodinových ručiček od ukazatele). Kdo trefil výplatu, dostane sázku krát výplata: mince mu zůstanou a zbytek se přidá, vsazený předmět odevzdá a dostane za něj jeho cenu krát výplata v mincích. Ostatní sázky propadají. Po reloadu vyzyvatele hra pokračuje tam, kde přestala (scope.resumed).
 */
const api = game.scarmark.challenges;
const session = api.getSession(scope.sessionId);
if (!session) return ui.notifications.error("Tuto hru spusť výzvou ke hře.");

const TITLE = "Kolo Štěstěny";
const HEADING = "Kolo štěstěny";
const IDLE_LIMIT = 5;
const SECONDS = 400;
const SPIN_MS = 7000; // o chvíli déle, než se kolo točí (module/helpers/wheel.mjs)
const say = (who, html) => ChatMessage.create({ speaker: { alias: who }, content: html });

// Dílky kola po směru hodinových ručiček, první hned za ukazatelem. 0 = nikdo nevyhrává.
const WHEEL = [2.5, 2.5, 5.4, 0, 3.6, 2.5, 3.6, 5.4, 0, 10, 2.5, 3.6];
const label = mult => `${String(mult).replace(".", ",")}x`;
const ICONS = { 0: "fa-solid fa-skull", 2.5: "fa-solid fa-coin", 3.6: "fa-solid fa-sack", 5.4: "fa-solid fa-treasure-chest", 10: "fa-solid fa-crown" };
const FIELDS = [...new Set(WHEEL.filter(mult => mult > 0))].sort((a, b) => a - b).map(mult => ({
  mult,
  title: label(mult),
  icon: ICONS[mult],
  note: `${WHEEL.filter(field => field === mult).length} z ${WHEEL.length} dílků.`
}));

const money = n => (n < 0 ? `-${api.moneyText(-n)}` : api.moneyText(n));
const save = () => api.saveState(session.id, state);

const state = session.state ?? {
  round: 0,
  cast: null,
  seats: session.participants.map(player => ({ tokenUuid: player.tokenUuid, who: player.actorName, total: 0, idle: 0, left: false, rounds: 0, stakes: null }))
};
const seats = state.seats;
const bySeat = tokenUuid => seats.find(seat => seat.tokenUuid === tokenUuid);
if (scope.resumed) await say(TITLE, `${TITLE} pokračuje.`);

/** Všichni naráz vsadí. Kdo zavře stůl, odchází; kdo dvakrát mlčí, také. False, když se stůl nepodařilo ukázat. */
async function placeBets() {
  const per = Object.fromEntries(seats.filter(seat => !seat.left).map(seat => [seat.tokenUuid, { prompt: seat.last === undefined ? HEADING : seat.last ? "Vítězství!" : "Zkus to znovu!", tokenUuid: seat.tokenUuid }]));
  const table = await api.round(session.id, {
    prompt: HEADING,
    stakes: FIELDS.map(({ title, note, mult, icon }) => ({ title, note, icon, odds: mult })),
    wheel: true,
    seconds: SECONDS,
    per,
    skip: seats.filter(seat => seat.left).map(seat => seat.tokenUuid)
  });
  if (!table.ok) return false;
  for (const answer of table.results) {
    const seat = bySeat(answer.tokenUuid);
    if (!seat) continue;
    seat.stakes = null;
    if (answer.status === "withdrawn") seat.left = true;
    else if (answer.status === "answered" && answer.stakes?.some(tile => tile.value > 0)) { seat.stakes = answer.stakes; seat.idle = 0; }
    else if (++seat.idle >= IDLE_LIMIT) seat.left = true;
  }
  return true;
}

/** Vyhodnocení sázky jednoho hráče. Řádky karty kola jdou do `cast.rows`. */
async function settleSeat(seat, cast) {
  const result = WHEEL[cast.die - 1];
  let give = 0;
  let take = 0;
  let net = 0;
  const handedIn = [];
  seat.stakes.forEach((tile, index) => {
    if (!tile.value) return;
    const { mult, icon } = FIELDS[index];
    handedIn.push(...tile.items);
    const won = mult === result;
    // Mince zůstaly hráči, takže se k nim jen doplácí; předmět se odevzdává, takže se platí celý násobek.
    const payout = Math.round(tile.value * mult);
    if (won) {
      give += payout - tile.coins;
      net += payout - tile.value;
    } else {
      take += tile.coins;
      net -= tile.value;
    }
    seat.last = won;
    cast.rows.push({ who: seat.who, icon, won, amount: won ? payout : tile.value });
  });
  const done = await api.settle(session.id, seat.tokenUuid, { take, items: handedIn.map(item => item.id), give });
  if (done.iou) cast.debtors.push(seat.who);
  seat.total += net;
  seat.rounds++;
  seat.stakes = null;
}

const icon = classes => `<i class="${classes}"></i>`;

/** Karta kola: co padlo a u každého hráče, na co vsadil a kolik vyhrál nebo prohrál. */
const roundCard = cast => {
  const players = cast.rows.map(row => `<p>${foundry.utils.escapeHTML(row.who)} vsadil na: ${icon(row.icon)}<br>${row.won ? "Výhra" : "Prohra"}: ${money(row.amount)}</p>`).join("<hr>");
  const debts = cast.debtors.map(who => `<p><em>${foundry.utils.escapeHTML(who)} se zadlužuje</em></p>`).join("");
  return `<div class="scarmark-card"><div class="card-title">${HEADING}: ${icon(ICONS[WHEEL[cast.die - 1]])}</div>${players}${debts}</div>`;
};

while (seats.some(seat => !seat.left)) {
  if (!state.cast) {
    state.round++;
    if (!(await placeBets())) break;
    if (!seats.some(seat => seat.stakes && !seat.left)) {
      await save();
      continue;
    }
    state.cast = { die: 1 + Math.floor(Math.random() * WHEEL.length), rows: [], debtors: [] };
    await save();
  }
  const cast = state.cast;
  // Roztočí kolo všem; výplaty a karta kola přijdou, až se zastaví.
  await ChatMessage.create({ speaker: { alias: TITLE }, content: "Kolo se točí…", flags: { scarmark: { wheel: { index: cast.die - 1, offset: Math.random() * 20 - 10, users: session.participants.map(player => player.userId) } } } });
  await new Promise(resolve => setTimeout(resolve, SPIN_MS));
  for (const seat of seats.filter(entry => entry.stakes && !entry.left)) {
    await settleSeat(seat, cast);
    await save();
  }
  await say(TITLE, roundCard(cast));
  state.cast = null;
  await save();
}

const ranking = seats.map(seat => ({ tokenUuid: seat.tokenUuid, score: seat.total, detail: `${money(seat.total)} za ${seat.rounds} kol` }));
await api.finishSession(session.id, { ranking });
