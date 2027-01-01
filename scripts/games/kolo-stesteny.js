/**
 * Kolo Štěstěny - hra pro výzvu ke hře (složka "Hospodské hry"). Jen pravidla hry: výzvu, pozvánky, sázku a hráče zajišťuje Scarmark (docs/CHALLENGES.md).
 *
 * Hraje se kolo za kolem. Všichni naráz vsadí na výplatu, o které si myslí, že na ni kolo ukáže; pak se jednou pro všechny vylosuje dílek (bez kostek; dílek kola po směru hodinových ručiček od ukazatele). Kdo trefil výplatu, dostane sázku krát výplata: mince mu zůstanou a zbytek se přidá, vsazený předmět odevzdá a dostane za něj jeho cenu krát výplata v mincích. Ostatní sázky propadají. Po reloadu vyzyvatele hra pokračuje tam, kde přestala (scope.resumed).
 */
const api = game.scarmark.challenges;
const session = api.getSession(scope.sessionId);
if (!session) return ui.notifications.error("Tuto hru spusť výzvou ke hře.");

const TITLE = "Kolo Štěstěny";
const IDLE_LIMIT = 2;
const SECONDS = 300;
const SPIN_MS = 6500; // o chvíli déle, než se kolo točí (module/helpers/wheel.mjs)
const say = (who, html) => ChatMessage.create({ speaker: { alias: who }, content: html });

// Dílky kola po směru hodinových ručiček, první hned za ukazatelem. 0 = nikdo nevyhrává.
const WHEEL = [2.5, 2.5, 5.4, 0, 3.6, 2.5, 3.6, 5.4, 0, 10, 2.5, 3.6];
const label = mult => `${String(mult).replace(".", ",")}x`;
const ICONS = { 0: "fa-solid fa-skull", 2.5: "fa-solid fa-coins", 3.6: "fa-solid fa-gem", 5.4: "fa-solid fa-crown", 10: "fa-solid fa-dragon" };
const FIELDS = [...new Set(WHEEL.filter(mult => mult > 0))].sort((a, b) => a - b).map(mult => ({
  mult,
  title: label(mult),
  icon: ICONS[mult],
  note: `${WHEEL.filter(field => field === mult).length} z ${WHEEL.length} dílků.`
}));

const money = n => (n < 0 ? `-${api.moneyText(-n)}` : api.moneyText(n));
const save = () => api.saveState(session.id, state);
const names = tile => tile.items.map(item => item.name);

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
  const per = Object.fromEntries(seats.filter(seat => !seat.left).map(seat => [seat.tokenUuid, { prompt: `${seat.who}: kolo ${state.round}. Celkem ${money(seat.total)}.`, tokenUuid: seat.tokenUuid }]));
  const table = await api.round(session.id, {
    prompt: `Kolo ${state.round}: vsaď na výplatu.`,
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

/** Vyhodnocení sázek jednoho hráče. Řádky karty kola jdou do `cast.rows`. */
async function settleSeat(seat, cast) {
  const result = WHEEL[cast.die - 1];
  cast.rows.push({ tokenUuid: seat.tokenUuid, verb: "sází", parts: seat.stakes.map((tile, index) => (tile.value ? { icon: FIELDS[index].icon, counts: tile.counts, items: names(tile) } : null)).filter(Boolean) });
  let give = 0;
  let take = 0;
  let net = 0;
  const handedIn = [];
  const lost = [];
  const won = [];
  seat.stakes.forEach((tile, index) => {
    if (!tile.value) return;
    const { mult, icon } = FIELDS[index];
    handedIn.push(...tile.items);
    if (mult === result) {
      // Mince zůstaly hráči, takže se k nim jen doplácí; předmět se odevzdává, takže se platí celý násobek.
      const payout = Math.round(tile.value * mult);
      give += payout - tile.coins;
      net += payout - tile.value;
      won.push({ icon, amount: payout, items: [] });
    } else {
      take += tile.coins;
      net -= tile.value;
      lost.push({ icon, counts: tile.counts, items: names(tile) });
    }
  });
  const done = await api.settle(session.id, seat.tokenUuid, { take, items: handedIn.map(item => item.id), give });
  seat.total += net;
  seat.rounds++;
  if (lost.length) cast.rows.push({ tokenUuid: seat.tokenUuid, verb: "prohrává", parts: lost, debt: done.iou ? done.debt : 0 });
  if (won.length) cast.rows.push({ tokenUuid: seat.tokenUuid, verb: "vyhrává", parts: won });
  seat.stakes = null;
}

while (seats.some(seat => !seat.left)) {
  if (!state.cast) {
    state.round++;
    if (!(await placeBets())) break;
    if (!seats.some(seat => seat.stakes && !seat.left)) {
      await save();
      continue;
    }
    state.cast = { die: 1 + Math.floor(Math.random() * WHEEL.length), rows: [] };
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
  await api.betCard(session.id, { title: `kolo ${state.round}`, result: { icon: ICONS[WHEEL[cast.die - 1]], text: "Padlo:" }, rows: cast.rows });
  state.cast = null;
  await save();
}

const ranking = seats.map(seat => ({ tokenUuid: seat.tokenUuid, score: seat.total, detail: `${money(seat.total)} za ${seat.rounds} kol` }));
await api.finishSession(session.id, { ranking });
