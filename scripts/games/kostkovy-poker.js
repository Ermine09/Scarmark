/**
 * Kostkový poker - hra pro výzvu ke hře (složka "Hospodské hry"). Jen pravidla hry: výzvu, pozvánky, sázku, hráče a výslednou listinu zajišťuje Scarmark (docs/CHALLENGES.md).
 *
 * Začátek: kdo má v inventáři "Cinknuté kostky", se naráz rozhodne, jestli je použije. Kolo 1: všichni naráz hodí pěti kostkami. Kolo 2: všichni naráz řeknou, které kostky přehodí. Vyhrává nejlepší kombinace. Kdo v kole 1 neodpoví nebo řekne "Přestat hrát", nehraje (kdo se vzdá, skončí i u dalších her). Po hře se hráči rozhodnou, jestli hrají znovu. Po reloadu vyzyvatele hra pokračuje tam, kde přestala (scope.resumed).
 */

const api = game.scarmark.challenges;
const session = api.getSession(scope.sessionId);
if (!session) return ui.notifications.error("Spusť hru výzvou ke hře.");

const TITLE = "Kostkový poker";
const ITEM = "Cinknuté kostky";
const WEIGHTS = [12, 13.5, 13.5, 19, 19, 23];
const COMBINATIONS = [
  "bez kombinace", "dvojice", "dvě dvojice", "tři stejné",
  "postupka", "full house", "čtyři stejné", "pět stejných"
];

const esc = foundry.utils.escapeHTML;
const say = (who, content) =>
  ChatMessage.create({ speaker: { alias: who }, content });

// Hází vždy Roll. U cinknutých kostek se výsledky kostek přepíšou váženými hodnotami. Hod se jen hodí, do chatu ho pošle až `flush`.
async function rollDice(count, loaded) {
  const roll = await new Roll(`${count}d6`).evaluate();
  if (loaded) {
    for (const r of roll.dice[0].results) {
      const n = CONFIG.Dice.randomUniform() * 100;
      let face = 6;
      for (let i = 0, sum = 0; i < 6; i++) {
        sum += WEIGHTS[i];
        if (n < sum) { face = i + 1; break; }
      }
      r.result = face;
    }
    roll._total = roll._evaluateTotal();
  }
  return roll;
}
const facesOf = (roll) => roll.dice[0].results.map(r => r.result);

function evaluate(dice) {
  const counts = {};
  for (const d of dice) counts[d] = (counts[d] ?? 0) + 1;

  const values = Object.keys(counts).map(Number)
    .sort((a, b) => counts[b] - counts[a] || b - a);
  const groups = values.map(v => counts[v]);
  const sequence = [...new Set(dice)].sort().join("");

  let kind = 0;
  if (groups[0] === 5) kind = 7;
  else if (groups[0] === 4) kind = 6;
  else if (groups[0] === 3 && groups[1] === 2) kind = 5;
  else if (sequence === "12345" || sequence === "23456") kind = 4;
  else if (groups[0] === 3) kind = 3;
  else if (groups[0] === 2 && groups[1] === 2) kind = 2;
  else if (groups[0] === 2) kind = 1;

  return {
    name: COMBINATIONS[kind],
    score: [kind, ...(kind === 4 ? [Math.max(...dice)] : values)]
  };
}

const save = () => api.saveState(session.id, state);
const CHANGE = "Změnit nastavení";
const playerOf = (tokenUuid) => session.participants.find(player => player.tokenUuid === tokenUuid);

// Vše, co hra potřebuje pro pokračování po reloadu (api.saveState): kdo ještě hraje a rozehraná hra (vklady, místa u stolu, krok hry, co ještě čeká na poslání do chatu). Každý hod se uloží dřív, než se ukáže, takže reload nic nepřehodí.
const state = session.state ?? { players: session.participants.map(player => player.tokenUuid), hand: null };
let players = state.players.map(playerOf).filter(Boolean);
const MIN_PLAYERS = Math.min(2, session.participants.length);
// Kdo se rozhodl pro cinknuté kostky nebo proti nim: platí pro všechny další hry, dokud se hra neukončí. Kdo neodpověděl, bude dotázán znovu.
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

/** Nová hra: vklad do hry (všichni naráz, stejným dialogem jako sázky u Poháru; vítěz bere, co vsadili ostatní; sám hráč nemá s kým sázet) a místa u stolu. Null, když zbude málo hráčů. */
async function newHand() {
  let stake = [];
  if (players.length > 1) {
    const pot = await api.stake(session.id, { prompt: `${TITLE}: kolik vložíš do hry?`, seconds: 300, repeat: state.repeat === true });
    stake = pot.ok ? pot.entries : [];
    players = players.filter(player => stake.find(entry => entry.tokenUuid === player.tokenUuid)?.status !== "withdrawn");
    state.players = players.map(player => player.tokenUuid);
    if (players.length < MIN_PLAYERS) return null;
  }
  return { stake, seats: players.map(player => ({ tokenUuid: player.tokenUuid, who: player.actorName, loaded: false, out: false, conceded: false, dice: [] })), step: "loaded", posts: [], paid: false };
}

/** Začátek hry: cinknuté kostky si naráz hlásí všichni, kdo je mají. */
async function askLoaded(hand) {
  await Promise.all(hand.seats.map(async seat => {
    if (!(await api.hasItem(session.id, seat.tokenUuid, ITEM))) return;
    const kept = state.choices[seat.tokenUuid];
    if (kept !== undefined) {
      seat.loaded = kept;
      return;
    }
    const use = await api.ask(session.id, playerOf(seat.tokenUuid).userId, { prompt: `${seat.who}: použiješ své cinknuté kostky?`, choices: ["Ano", "Ne"], seconds: 30 });
    seat.loaded = use.ok && use.value === "Ano";
    if (use.ok) state.choices[seat.tokenUuid] = seat.loaded;
  }));
}

/** Kolo 1: všichni naráz řeknou, jestli hodí; hody se hodí hned a do chatu půjdou jeden po druhém. */
async function firstThrow(hand) {
  const first = await api.round(session.id, { prompt: "Hodíš pěti kostkami?", choices: ["Hodit"], seconds: 45 });
  for (const seat of hand.seats) {
    const answer = first.ok ? first.results.find(entry => entry.tokenUuid === seat.tokenUuid) : null;
    if (answer?.status === "answered" && answer.value === "Hodit") {
      const roll = await rollDice(5, seat.loaded);
      seat.dice = facesOf(roll);
      hand.posts.push({ who: seat.who, roll: roll.toJSON(), flavor: "První hod" });
    } else {
      seat.out = true;
      seat.conceded = answer?.status === "withdrawn";
      hand.posts.push({ who: seat.who, text: seat.conceded ? "Vzdává se." : "Nehází." });
    }
  }
}

/** Kolo 2: všichni naráz určí, které kostky přehodí (každý vidí své); přehozy se hodí hned a s výsledkem každého půjdou do chatu. */
async function reroll(hand) {
  const playing = hand.seats.filter(seat => !seat.out);
  if (!playing.length) return;
  const per = Object.fromEntries(playing.map(seat => [seat.tokenUuid, { prompt: `${seat.who}: které kostky přehodíš?`, choices: seat.dice.map(String) }]));
  const second = await api.round(session.id, { prompt: "Které kostky přehodíš?", multi: { min: 0, max: 5 }, row: true, seconds: 60, per, skip: hand.seats.filter(seat => seat.out).map(seat => seat.tokenUuid) });
  for (const seat of playing) {
    const answer = second.ok ? second.results.find(entry => entry.tokenUuid === seat.tokenUuid) : null;
    const indices = answer?.status === "answered" ? answer.indexes ?? [] : [];
    if (indices.length) {
      hand.posts.push({ who: seat.who, text: `Přehazuji: ${indices.map(i => seat.dice[i]).join(" - ")}.` });
      const roll = await rollDice(indices.length, seat.loaded);
      hand.posts.push({ who: seat.who, roll: roll.toJSON(), flavor: "Přehoz" });
      facesOf(roll).forEach((face, n) => { seat.dice[indices[n]] = face; });
    } else {
      hand.posts.push({ who: seat.who, text: "Nepřehazuji." });
    }
    seat.result = evaluate(seat.dice);
    seat.shown = [...seat.dice].sort(seat.loaded ? (a, b) => b - a : (a, b) => a - b);
    hand.posts.push({ who: seat.who, text: `<strong>Výsledný hod:</strong> ${seat.shown.join(" - ")}<br><strong>Kombinace:</strong> ${esc(seat.result.name)}` });
  }
}

/** Pošle do chatu, co čeká v hand.posts (hody a věty), jedno po druhém, a každé hned smaže: po reloadu se nic nehodí znovu a nejvýš jedna zpráva padne dvakrát. */
async function flush(hand) {
  while (hand.posts.length) {
    const post = hand.posts[0];
    if (post.roll) await Roll.fromData(post.roll).toMessage({ speaker: { alias: post.who }, flavor: post.flavor });
    else await say(post.who, post.text);
    hand.posts.shift();
    await save();
  }
}

const rankingOf = (hand) => hand.seats.map(seat => seat.out
  ? { tokenUuid: seat.tokenUuid, score: [-1], detail: seat.conceded ? "vzdal(a) se" : "nehrál(a)" }
  : { tokenUuid: seat.tokenUuid, score: seat.result.score, detail: `${seat.result.name}: ${seat.shown.join(" - ")}` });

while (players.length >= MIN_PLAYERS) {
  if (!state.hand) {
    state.hand = await newHand();
    if (!state.hand) break;
    await save();
  }
  const hand = state.hand;
  if (hand.step === "loaded") {
    await askLoaded(hand);
    hand.step = "first";
    await save();
  }
  if (hand.step === "first") {
    await firstThrow(hand);
    hand.step = "second";
    await save();
  }
  await flush(hand);
  if (hand.step === "second") {
    await reroll(hand);
    hand.step = "results";
    await save();
  }
  await flush(hand);
  if (!hand.paid) {
    // Zaplaceno se uloží dřív než výplata: po reloadu uprostřed výplaty se nic nevyplácí podruhé.
    hand.paid = true;
    await save();
    const ranking = rankingOf(hand);
    // První seznam výsledků, až po něm karta, kdo co vyhrál a prohrál: ta je to poslední, co kolo pošle do chatu.
    await api.showResults(session.id, ranking);
    await api.payPot(session.id, hand.stake, ranking);
  }
  await playAgain();
  state.hand = null;
  await save();
}

await api.finishSession(session.id, {});
