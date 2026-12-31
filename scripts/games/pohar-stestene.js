/**
 * Poháry Štěstěny - hra pro výzvu ke hře (složka "Hospodské hry"). Jen pravidla hry: výzvu, pozvánky, sázku, hráče a výslednou listinu zajišťuje Scarmark (docs/CHALLENGES.md).
 *
 * Hraje se kolo za kolem. V každém kole všichni naráz vidí stůl se šesti sázkami (Pohár štěstí, Malý pohár, Velký pohár, Dva stejné, Hadí oči, Královský hod), na kolik chtějí vsadí a potvrdí. Až potvrdí všichni, dvě kostky se hodí jednou pro všechny a do chatu přijde jedna karta kola: co kdo vsadil, co hodil pohár a kolik kdo vyhrál nebo prohrál. Prohra vezme sázku, výhra ji vynásobí poměrem sázky (4:1, 1:1, 30:1). Hraje se, dokud nikdo nezavře stůl tlačítkem "Přestat hrát"; kdo odejde, ostatní hrají dál. Kdo dvakrát po sobě neodpoví, od stolu odchází také. Po reloadu vyzyvatele hra pokračuje tam, kde přestala (scope.resumed).
 * Sázky jsou skutečné peníze a předměty postavy: v dialogu se sází Pfennigy, Griwnami a Guldeny (na hodnotě záleží, ne na tom, které mince postava má) a předměty z batohu; nic nehlídá, že sázíš víc, než máš (co postava nemá, dluží). Výhra se vyplácí v mincích, prohra bere mince podle hodnoty a předmět.
 */
const api = game.scarmark.challenges;
const session = api.getSession(scope.sessionId);
if (!session) return ui.notifications.error("Tuto hru spusť výzvou ke hře.");

const TITLE = "Poháry Štěstěny";
const IDLE_LIMIT = 2;
const SECONDS = 300;
const say = (who, html) => ChatMessage.create({ speaker: { alias: who }, content: html });

// Poměry sázek vidí jen hra; hráč v dialogu vidí jen to, kolik by vyhrál. Každá sázka se vyhodnocuje sama: hod 1+1 vyhrává Hadí oči, Dva stejné i Malý pohár, kdo na ně vsadil.
const CUPS = [
  { title: "Pohár štěstí", note: "Na kostkách padne součet 7.", odds: 4, wins: (a, b) => a + b === 7 },
  { title: "Malý pohár", note: "Součet kostek je od 2 do 6.", odds: 1, wins: (a, b) => a + b <= 6 },
  { title: "Velký pohár", note: "Součet kostek je od 8 do 12.", odds: 1, wins: (a, b) => a + b >= 8 },
  { title: "Dva stejné", note: "Obě kostky ukážou stejné číslo.", odds: 4, wins: (a, b) => a === b },
  { title: "Hadí oči", note: "Obě kostky ukážou jedničku.", odds: 30, wins: (a, b) => a === 1 && b === 1 },
  { title: "Královský hod", note: "Obě kostky ukážou šestku.", odds: 30, wins: (a, b) => a === 6 && b === 6 }
];

const money = n => (n < 0 ? `-${api.moneyText(-n)}` : api.moneyText(n));
const save = () => api.saveState(session.id, state);
const names = tile => tile.items.map(item => item.name);

// Vše, co hra potřebuje pro pokračování po reloadu (api.saveState): místa u stolu (sázky kola, součty) a hod kola, který se ještě nevyplatil. Hod se uloží dřív, než se ukáže, takže reload nic nepřehodí; kdo už je vyplacený, má sázku smazanou, a jeho slib sázky (pledge) je spotřebovaný, takže se nevyplácí dvakrát.
const state = session.state ?? {
  round: 0,
  cast: null,
  seats: session.participants.map(player => ({ tokenUuid: player.tokenUuid, who: player.actorName, total: 0, idle: 0, left: false, rounds: 0, stakes: null }))
};
const seats = state.seats;
const bySeat = tokenUuid => seats.find(seat => seat.tokenUuid === tokenUuid);
if (scope.resumed) await say(TITLE, `${TITLE} pokračuje.`);

/** Kolo: všichni naráz vidí stůl a vsadí. Kdo zavře stůl, odchází; kdo vsadil, hraje; kdo mlčí, nesází (a po dvou kolech odchází). False, když se stůl nepodařilo ukázat. */
async function placeBets() {
  const per = Object.fromEntries(seats.filter(seat => !seat.left).map(seat => [seat.tokenUuid, { prompt: `${seat.who}: kolo ${state.round}. Celkem ${money(seat.total)}.`, tokenUuid: seat.tokenUuid }]));
  const table = await api.round(session.id, {
    prompt: `Kolo ${state.round}: vsaď na pohár.`,
    stakes: CUPS.map(({ title, note, odds }) => ({ title, note, odds })),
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

/**
 * Každá sázka hráče se vyhodnotí sama: výhra platí v mincích (sázka zůstává postavě, výhra se přidá navíc), prohra bere mince podle hodnoty a předmět (peníze a předměty mizí do "banku", nikdo jiný je nedostane; výhra se bere z banku, ostatní hráči zůstávají beze změny). Co postava po výhrách nemá, dluží (dlužní úpis, jen za chybějící částku). Řádky karty kola jdou do `cast.rows`.
 */
async function settleSeat(seat, cast) {
  const [a, b] = cast.dice;
  cast.rows.push({ tokenUuid: seat.tokenUuid, verb: "sází", parts: seat.stakes.map((tile, index) => (tile.value ? { heading: CUPS[index].title, counts: tile.counts, items: names(tile) } : null)).filter(Boolean) });
  let gain = 0;
  let loss = 0;
  let lossCoins = 0;
  const lostItems = [];
  const lost = [];
  const won = [];
  seat.stakes.forEach((tile, index) => {
    if (!tile.value) return;
    if (CUPS[index].wins(a, b)) {
      gain += tile.value * CUPS[index].odds;
      won.push({ heading: CUPS[index].title, amount: tile.value * CUPS[index].odds, items: names(tile) });
    } else {
      loss += tile.value;
      lossCoins += tile.coins;
      lostItems.push(...tile.items);
      lost.push({ heading: CUPS[index].title, counts: tile.counts, items: names(tile) });
    }
  });
  const done = await api.settle(session.id, seat.tokenUuid, { take: lossCoins, items: lostItems.map(item => item.id), give: gain });
  seat.total += gain - loss;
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
    // Až vsadili všichni, pohár se zatřese jednou pro všechny.
    const roll = await new Roll("2d6").evaluate();
    state.cast = { dice: roll.dice[0].results.map(r => r.result), roll: roll.toJSON(), rows: [] };
    await save();
  }
  const cast = state.cast;
  for (const seat of seats.filter(entry => entry.stakes && !entry.left)) {
    await settleSeat(seat, cast);
    await save();
  }
  // Celé kolo je jedna karta: u každého hráče co vsadil, a pak co vyhrál a prohrál; dvě kostky jsou k ní přiložené.
  await api.betCard(session.id, { title: `kolo ${state.round}: hod ${cast.dice[0]} + ${cast.dice[1]}`, rows: cast.rows, rolls: [Roll.fromData(cast.roll)] });
  state.cast = null;
  await save();
}

const ranking = seats.map(seat => ({ tokenUuid: seat.tokenUuid, score: seat.total, detail: `${money(seat.total)} za ${seat.rounds} kol` }));
await api.finishSession(session.id, { ranking });
