/**
 * Pět prstů - hra pro výzvu ke hře (složka "Hospodské hry"). Jen pravidla hry: výzvu, pozvánku, sázku, hráče a výslednou listinu zajišťuje Scarmark (docs/CHALLENGES.md).
 *
 * Hra se hraje v kolech a v každém kole všichni naráz: nejdřív si hráči naráz zvolí ruku a chování při neúspěchu, pak v každém kole naráz potvrdí hod. Hráči si ve stejném kole házejí k100 na obratnost. Cíl je OBR x 5 + 15, v každém dalším kole o 5 méně, po kritickém úspěchu v předchozím kole o 5 více. Kdo v kole neuspěje, vypadává; hraje se, dokud nezůstane jediný. Neuspějí-li všichni zbývající ve stejném kole, dělí se o vítězství. Sám hráč hraje, dokud neuspěje; skóre je počet kol, která vydržel. Po hře se hráči rozhodnou, jestli hrají znovu; "Přestat hrát" je vzdání se. Sázku a výslednou listinu zajišťuje Scarmark.
 * Po reloadu vyzyvatele hra pokračuje tam, kde přestala (scope.resumed).
 * Každý hráč si na začátku zvolí ruku, kterou riskuje, a co udělá při běžném neúspěchu (pohne se, nebo se říznou). Kritický neúspěch je zranění (lehké bodnutí) té ruky.
 */
const api = game.scarmark.challenges;
const session = api.getSession(scope.sessionId);
if (!session) return ui.notifications.error("Tuto hru spusť výzvou ke hře.");

const TITLE = "Pět prstů";
const SCOPE = game.system.id;
const START_BONUS = 15;
const MAX_ROUNDS = 40;
const LEVELS = { cs: "Kritický úspěch", ms: "Úspěch", mf: "Neúspěch", cf: "Kritický neúspěch" };
const HANDS = { "Levá ruka": "left", "Pravá ruka": "right" };
const HAND_TEXT = { left: "levou", right: "pravou" };
const CHOICES = { "Pohnu se - pokus je zkažený": "move", "Říznu se - čepel zasáhne prst": "nick" };

const esc = foundry.utils.escapeHTML;
const failed = level => level === "mf" || level === "cf";
const say = (who, html) => ChatMessage.create({ speaker: { alias: who }, content: html });
const card = (title, body) => `<div class="scarmark-card"><div class="card-title">${title}</div>${body}</div>`;
const line = text => `<div class="card-line">${text}</div>`;
const outcome = (level, text) => `<div class="test-outcome outcome-${level}">${text}</div>`;

const { capTarget, outcomeLevel } = await import(`/systems/${SCOPE}/module/rules/d100.mjs`);

const save = () => api.saveState(session.id, state);
const CHANGE = "Změnit nastavení";
const playerOf = (tokenUuid) => session.participants.find(player => player.tokenUuid === tokenUuid);

// Vše, co hra potřebuje pro pokračování po reloadu (api.saveState): kdo ještě hraje a rozehraná hra (vklady, místa u stolu, kolo, kdo je ještě ve hře, co ještě čeká na poslání do chatu). Každý hod se uloží dřív, než se ukáže, takže reload nic nepřehodí.
const state = session.state ?? { players: session.participants.map(player => player.tokenUuid), hand: null };
let players = state.players.map(playerOf).filter(Boolean);
const MIN_PLAYERS = Math.min(2, session.participants.length);
// Kdo kterou ruku riskuje a co dělá při běžném neúspěchu: platí pro všechny další hry, dokud se hra neukončí. Kdo neodpověděl, bude dotázán znovu.
state.choices ??= {};
if (scope.resumed) await say(TITLE, `${TITLE} pokračuje.`);

/** Po hře: otázka, kdo hraje znovu, a o co. Kdo neodpoví nebo řekne "Přestat hrát", dál nehraje. */
async function playAgain() {
  // Peníze a čest zůstávají, dokud někdo nedá "Změnit nastavení"; o předměty se hraje pokaždé nanovo.
  const terms = api.getSession(session.id);
  const keeps = terms?.play === "money" || terms?.play === "honor";
  const note = terms?.play === "money" ? ` Sázka zůstává: ${api.moneyText(terms.ante)}.` : "";
  // Kdo má něco nastaveného (nebo zůstává sázka), může hrát dál a nastavit to znovu.
  const per = Object.fromEntries(players.filter(player => keeps || state.choices[player.tokenUuid] !== undefined).map(player => [player.tokenUuid, { choices: ["Hrát znovu", CHANGE] }]));
  const again = await api.round(session.id, { prompt: `${TITLE}: hrát znovu?${note}`, choices: ["Hrát znovu"], seconds: 30, per });
  const changing = (again.ok ? again.results : []).filter(entry => entry.value === CHANGE);
  for (const entry of changing) delete state.choices[entry.tokenUuid];
  state.repeat = keeps && !changing.length;
  const staying = again.ok ? again.results.filter(entry => entry.status === "answered").map(entry => entry.tokenUuid) : [];
  players = players.filter(player => staying.includes(player.tokenUuid));
  // Hraje se znovu: vyzyvatel znovu volí, o co (čest, peníze, předměty), stejným dialogem jako na začátku. Zavře-li ho křížkem, hra končí.
  if (players.length >= MIN_PLAYERS && !state.repeat && !(await api.playForAgain(session.id)).ok) players = [];
  state.players = players.map(player => player.tokenUuid);
  await save();
}

/** Nová hra: vklad do hry (všichni naráz, stejným dialogem jako sázky u Poháru; vítěz bere, co vsadili ostatní; sám hráč nemá s kým sázet) a místa u stolu s cílem každého. Null, když zbude málo hráčů nebo někdo nemá použitelnou obratnost. */
async function newHand() {
  let stake = [];
  if (players.length > 1) {
    const pot = await api.stake(session.id, { prompt: `${TITLE}: kolik vložíš do hry?`, seconds: 300, repeat: state.repeat === true });
    stake = pot.ok ? pot.entries : [];
    players = players.filter(player => stake.find(entry => entry.tokenUuid === player.tokenUuid)?.status !== "withdrawn");
    state.players = players.map(player => player.tokenUuid);
    if (players.length < MIN_PLAYERS) return null;
  }
  const seats = [];
  for (const player of players) {
    const actor = await fromUuid(player.actorUuid);
    const dex = actor?.system?.attributes?.dex?.effective;
    if (!Number.isFinite(dex)) {
      ui.notifications.error(`${TITLE}: ${player.actorName} nemá použitelnou obratnost.`);
      return null;
    }
    seats.push({ tokenUuid: player.tokenUuid, actorUuid: player.actorUuid, who: player.actorName, base: dex * 5 + START_BONUS, bonus: 0, hand: "right", choice: "move" });
  }
  return { stake, seats, active: seats.map(seat => seat.tokenUuid), round: 0, step: "picks", asking: false, posts: [], paid: false };
}

function consequence(seat, level) {
  if (level === "cs") return "Dokonalý pohyb - +5 v dalším kole.";
  if (level === "ms") return "Čistý pohyb.";
  if (level === "mf") return seat.choice === "move" ? "Pohnul(a) se - ucuknutí zkazilo pokus." : "Říznutí - čepel zasáhla prst.";
  return `Bodnutí do ${HAND_TEXT[seat.hand]} ruky - zranění 1, lehké bodnutí.`;
}

/** Kritický neúspěch je skutečné zranění přes addWound systému (i následky stavu). */
async function stab(seat) {
  const { addWound } = await import(`/systems/${SCOPE}/module/helpers/combat/wounds.mjs`);
  const actor = await fromUuid(seat.actorUuid);
  const location = actor.items.find(item => item.type === "armorLocation" && item.system?.locationType === "hand" && item.system?.side === seat.hand);
  await addWound({
    target: seat.actorUuid,
    name: `${location?.name || `${seat.hand === "left" ? "Left" : "Right"} Hand`} Light Stab`,
    woundLevel: 1,
    heavyBleeding: false,
    vital: "",
    notes: TITLE
  });
}

/** Sázky: ruka a chování při běžném neúspěchu platí celou hru. Bez odpovědi platí pravá ruka a pohyb. */
async function askPicks(hand) {
  await Promise.all(hand.seats.map(async seat => {
    const { userId } = playerOf(seat.tokenUuid);
    const kept = state.choices[seat.tokenUuid] ??= {};
    if (!kept.hand) {
      const picked = await api.ask(session.id, userId, { prompt: `${seat.who}: kterou ruku riskuješ?`, choices: Object.keys(HANDS), seconds: 45 });
      if (picked.ok) kept.hand = HANDS[picked.value];
    }
    if (!kept.choice) {
      const choice = await api.ask(session.id, userId, { prompt: `${seat.who}: co uděláš při běžném neúspěchu?`, choices: Object.keys(CHOICES), seconds: 45 });
      if (choice.ok) kept.choice = CHOICES[choice.value];
    }
    seat.hand = kept.hand ?? seat.hand;
    seat.choice = kept.choice ?? seat.choice;
  }));
  for (const seat of hand.seats) hand.posts.push({ who: seat.who, text: card(TITLE, line(`Riskuje ${HAND_TEXT[seat.hand]} ruku; při běžném neúspěchu: ${seat.choice === "move" ? "pohyb" : "říznutí"}.`)) });
}

const activeSeats = (hand) => hand.seats.filter(seat => hand.active.includes(seat.tokenUuid));

/** Začátek kola: cíl každého (o 5 méně v každém dalším kole, +5 po kritickém úspěchu) a karta kola. */
function startRound(hand) {
  hand.round++;
  const penalty = (hand.round - 1) * 5;
  const active = activeSeats(hand);
  for (const seat of active) seat.target = capTarget(seat.base - penalty + seat.bonus);
  hand.posts.push({ who: TITLE, text: card(`${TITLE} - kolo ${hand.round}`, line(`Ve hře: ${active.map(seat => esc(seat.who)).join(", ")}`) + line(penalty ? `Postih kola: -${penalty}` : "Bez postihu.")) });
  hand.asking = true;
}

/** Kolo: všichni, kdo ještě hrají, naráz potvrdí hod (každý vidí svůj cíl); hody se hodí hned a s následky půjdou do chatu. */
async function playRound(hand, solo) {
  const active = activeSeats(hand);
  const round = hand.round;
  const per = Object.fromEntries(active.map(seat => [seat.tokenUuid, { prompt: `${seat.who}: cíl ${seat.target}. Hodíš na obratnost?` }]));
  const turn = await api.round(session.id, { prompt: "Hodíš na obratnost?", choices: ["Hodit"], seconds: 60, per });
  for (const seat of active) {
    const answer = turn.ok ? turn.results.find(entry => entry.tokenUuid === seat.tokenUuid) : null;
    if (answer?.status === "withdrawn") seat.conceded = true;
    if (answer?.status !== "answered" || answer.value !== "Hodit") {
      // Kdo nehodí nebo se vzdá, v kole neuspěl.
      seat.level = "mf";
      seat.margin = 1000;
      hand.posts.push({ who: seat.who, text: card(TITLE, line("Nehází - kolo propadává.") + outcome("mf", LEVELS.mf)) });
      continue;
    }
    const roll = await new Roll("1d100").evaluate();
    hand.posts.push({ who: seat.who, roll: roll.toJSON(), flavor: `${TITLE}, kolo ${round}: cíl ${seat.target}` });
    seat.level = outcomeLevel(roll.total, seat.target);
    seat.margin = roll.total - seat.target;
    hand.posts.push({ who: seat.who, text: card(TITLE, outcome(seat.level, LEVELS[seat.level]) + line(esc(consequence(seat, seat.level)))) });
    if (seat.level === "cf") hand.posts.push({ stab: seat.tokenUuid });
  }

  for (const seat of active) {
    seat.bonus = seat.level === "cs" ? 5 : 0;
    if (failed(seat.level)) seat.out = round;
  }
  const survivors = active.filter(seat => !seat.out);
  if (survivors.length) {
    const fallen = active.filter(seat => seat.out);
    if (fallen.length) hand.posts.push({ who: TITLE, text: card(`${TITLE} - kolo ${round}`, line(`Vypadává: ${fallen.map(seat => esc(seat.who)).join(", ")}`)) });
    hand.active = survivors.map(seat => seat.tokenUuid);
  } else if (solo) {
    hand.posts.push({ who: TITLE, text: card(`${TITLE} - kolo ${round}`, line(`Konec hry: ${esc(active[0].who)} vydržel(a) ${round - 1} kol.`)) });
    hand.active = [];
  } else {
    // Všichni zbývající neuspěli naráz: vyhrává ten, komu hod nejméně utekl nad cíl; při shodě se dělí o vítězství.
    const best = Math.min(...active.map(seat => seat.margin));
    const winners = active.filter(seat => seat.margin === best);
    for (const seat of winners) { seat.out = 0; if (winners.length > 1) seat.joint = true; else seat.closest = true; }
    hand.posts.push({ who: TITLE, text: card(`${TITLE} - kolo ${round}`, line("Všichni zbývající neuspěli. Vyhrává nejbližší hod k cíli.")) });
    hand.active = [];
  }
  hand.asking = false;
}

/** Pošle do chatu, co čeká v hand.posts (hody, karty, zranění), jedno po druhém: zpráva se smaže až po odeslání (po reloadu padne nejvýš jedna dvakrát), zranění před přidáním (po reloadu se nikdy nepřidá dvakrát). */
async function flush(hand) {
  while (hand.posts.length) {
    const post = hand.posts[0];
    if (post.stab) {
      hand.posts.shift();
      await save();
      const seat = hand.seats.find(entry => entry.tokenUuid === post.stab);
      try {
        await stab(seat);
      } catch (error) {
        console.error(`${TITLE} | could not add the wound`, error);
        ui.notifications.error(`${TITLE}: zranění pro ${seat.who} se nepodařilo přidat, přidej ho ručně.`);
      }
      continue;
    }
    if (post.roll) await Roll.fromData(post.roll).toMessage({ speaker: { alias: post.who }, flavor: post.flavor });
    else await say(post.who, post.text);
    hand.posts.shift();
    await save();
  }
}

/** Vítěz (nebo vítězové) má nejvyšší skóre; ostatní se řadí podle kola, ve kterém vypadli, a při shodě podle toho, zda šlo o kritický neúspěch. */
function rankingOf(hand, solo) {
  const FINAL = 1000;
  const { round } = hand;
  const left = hand.active.length;
  return hand.seats.map(seat => {
    const won = !seat.out;
    const score = solo ? [seat.out ? seat.out - 1 : round] : won ? [FINAL] : [seat.out, seat.level === "cf" ? 0 : 1, -seat.margin];
    const detail = seat.conceded ? "vzdal(a) se" : solo ? `vydržel(a) ${seat.out ? seat.out - 1 : round} kol` : won ? (seat.closest ? `vyhrál(a) nejbližším hodem po ${round} kolech` : seat.joint || left > 1 ? `dělí se o vítězství po ${round} kolech` : `zůstal(a) poslední po ${round} kolech`) : `vypadl(a) v ${seat.out}. kole`;
    return { tokenUuid: seat.tokenUuid, score, detail };
  });
}

while (players.length >= MIN_PLAYERS) {
  if (!state.hand) {
    state.hand = await newHand();
    if (!state.hand) break;
    await save();
  }
  const hand = state.hand;
  // Sám hráč hraje, dokud neuspěje (nebo nedojde ke MAX_ROUNDS); ve více hráčích, dokud nezůstane jediný.
  const solo = hand.seats.length === 1;
  if (hand.step === "picks") {
    await askPicks(hand);
    hand.step = "rounds";
    await save();
  }
  await flush(hand);
  while (hand.asking || (hand.active.length > (solo ? 0 : 1) && hand.round < MAX_ROUNDS)) {
    if (!hand.asking) {
      startRound(hand);
      await save();
    }
    await flush(hand);
    await playRound(hand, solo);
    await save();
    await flush(hand);
  }
  if (!hand.paid) {
    // Zaplaceno se uloží dřív než výplata: po reloadu uprostřed výplaty se nic nevyplácí podruhé.
    hand.paid = true;
    await save();
    const ranking = rankingOf(hand, solo);
    // První seznam výsledků, až po něm karta, kdo co vyhrál a prohrál: ta je to poslední, co kolo pošle do chatu.
    await api.showResults(session.id, ranking);
    await api.payPot(session.id, hand.stake, ranking);
  }
  await playAgain();
  state.hand = null;
  await save();
}

await api.finishSession(session.id, {});
