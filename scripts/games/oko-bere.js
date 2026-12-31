/**
 * Oko bere - hra pro výzvu ke hře (složka "Hospodské hry"). Jen pravidla hry: výzvu, pozvánky, sázku, čas na odpověď, hráče a výslednou listinu zajišťuje Scarmark (docs/CHALLENGES.md).
 *
 * Hra se hraje v kolech a všichni jdou naráz. Na začátku si hráči s cinknutými kartami označí hodnoty, pak každý dostane dvě karty z jednoho balíčku o 32 kartách (vidí je jen on). V každém kole všichni naráz řeknou "Další kartu", nebo "Dost"; kdo řekne "Dost", neodpoví nebo má 21 a víc, už nehraje. Hra končí, když nikdo nebere; pak se hráči rozhodnou, jestli hrají znovu. "Přestat hrát" znamená vzdát se a odejít od stolu. Vyhrává nejvyšší součet do 21, kdo má přes, je poslední. Banka není, hráči hrají proti sobě.
 * Po reloadu vyzyvatele hra pokračuje tam, kde přestala (scope.resumed).
 * Kdo má v inventáři "Cinknuté karty", může je použít: vybere až tři hodnoty, které má označené, a před každým braním se dozví, jestli je další karta z nich.
 */
const api = game.scarmark.challenges;
const session = api.getSession(scope.sessionId);
if (!session) return ui.notifications.error("Tuto hru spusť výzvou ke hře (kostka mezi nástroji tokenů).");

const TITLE = "Oko bere";
const MARKED_ITEM = "Cinknuté karty";
const TAKE = "Další kartu";
const STAND = "Dost";
const VALUES = { "7": 7, "8": 8, "9": 9, "10": 10, "J": 1, "Q": 1, "K": 2, "A": 11 };
const SUITS = ["♠", "♥", "♦", "♣"];
const say = (who, html) => ChatMessage.create({ speaker: { alias: who }, content: html });

function newDeck() {
  const deck = SUITS.flatMap(suit => Object.entries(VALUES).map(([rank, value]) => ({ rank, suit, value })));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(CONFIG.Dice.randomUniform() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/** Dvě esa jsou 21 (oko), jinak součet hodnot. */
const handValue = (hand) => (hand.length === 2 && hand.every(card => card.rank === "A") ? 21 : hand.reduce((sum, card) => sum + card.value, 0));
const handText = (hand) => hand.map(card => `${card.rank}${card.suit}`).join(" - ");
const save = () => api.saveState(session.id, state);
const CHANGE = "Změnit nastavení";
const playerOf = (tokenUuid) => session.participants.find(player => player.tokenUuid === tokenUuid);

// Vše, co hra potřebuje pro pokračování po reloadu (api.saveState): kdo ještě hraje a rozehraná hra (vklady, balíček, ruce, karty připravené pro toto kolo). Balíček je zamíchaný a karty připravené dřív, než je kdo uvidí, takže reload nic nepřehodí.
const state = session.state ?? { players: session.participants.map(player => player.tokenUuid), hand: null };
let players = state.players.map(playerOf).filter(Boolean);
const MIN_PLAYERS = Math.min(2, session.participants.length);
// Co si kdo o cinknutých kartách nastavil (označené hodnoty, null = nepoužívá je): platí pro všechny další hry, dokud se hra neukončí. Kdo neodpověděl, bude dotázán znovu.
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

/** Nová hra: vklad do hry (všichni naráz, stejným dialogem jako sázky u Poháru; vítěz bere, co vsadili ostatní; sám hráč nemá s kým sázet), zamíchaný balíček a prázdné ruce. Null, když zbude málo hráčů. */
async function newHand() {
  let stake = [];
  if (players.length > 1) {
    const pot = await api.stake(session.id, { prompt: `${TITLE}: kolik vložíš do hry?`, seconds: 300, repeat: state.repeat === true });
    stake = pot.ok ? pot.entries : [];
    players = players.filter(player => stake.find(entry => entry.tokenUuid === player.tokenUuid)?.status !== "withdrawn");
    state.players = players.map(player => player.tokenUuid);
    if (players.length < MIN_PLAYERS) return null;
  }
  return { stake, deck: newDeck(), seats: players.map(player => ({ tokenUuid: player.tokenUuid, hand: [], marked: null, done: false, conceded: false })), dealt: false, next: null, paid: false };
}

/** Začátek hry: označené karty si naráz hlásí všichni, kdo je mají v inventáři; pak každý dostane dvě karty. */
async function deal(hand) {
  await Promise.all(hand.seats.map(async seat => {
    const player = playerOf(seat.tokenUuid);
    const who = player.actorName;
    if (!(await api.hasItem(session.id, seat.tokenUuid, MARKED_ITEM))) return;
    const kept = state.choices[seat.tokenUuid];
    if (kept !== undefined) {
      seat.marked = kept;
      return;
    }
    const use = await api.ask(session.id, player.userId, { prompt: `${who}: použiješ své cinknuté karty?`, choices: ["Ano", "Ne"], seconds: 30 });
    if (!use.ok) return;
    if (use.value !== "Ano") {
      state.choices[seat.tokenUuid] = null;
      return;
    }
    const ranks = await api.ask(session.id, player.userId, { prompt: `${who}: které hodnoty máš označené? (nejvýše tři)`, choices: Object.keys(VALUES), multi: { min: 0, max: 3 }, seconds: 60 });
    seat.marked = ranks.ok ? ranks.values : [];
    if (ranks.ok) state.choices[seat.tokenUuid] = ranks.values;
  }));
  for (const seat of hand.seats) {
    seat.hand.push(hand.deck.pop(), hand.deck.pop());
    seat.done = handValue(seat.hand) >= 21;
  }
  hand.dealt = true;
}

/** Jedno kolo: všichni, kdo ještě hrají, se rozhodují naráz. Každý má pro případ, že vezme, svou kartu připravenou lícem dolů (cinknutá karta o ní řekne). False, když už nikdo nebere. */
async function playRound(hand) {
  if (!hand.next) {
    const live = hand.seats.filter(seat => !seat.done).slice(0, hand.deck.length);
    if (!live.length) return false;
    hand.next = Object.fromEntries(live.map(seat => [seat.tokenUuid, hand.deck.pop()]));
    await save();
  }
  const live = hand.seats.filter(seat => hand.next[seat.tokenUuid]);
  const per = {};
  for (const seat of live) {
    const card = hand.next[seat.tokenUuid];
    const tip = seat.marked === null ? "" : seat.marked.includes(card.rank) ? ` Další karta je označená: ${card.rank}.` : " Další karta není označená.";
    per[seat.tokenUuid] = { prompt: `${playerOf(seat.tokenUuid).actorName}: ${handText(seat.hand)} (součet ${handValue(seat.hand)}).${tip}` };
  }
  const skip = hand.seats.filter(seat => !live.includes(seat)).map(seat => seat.tokenUuid);
  const result = await api.round(session.id, { prompt: "Bereš další kartu?", choices: [TAKE, STAND], seconds: 60, per, skip });
  const answers = result.ok ? result.results : [];
  for (const seat of live) {
    const answer = answers.find(entry => entry.tokenUuid === seat.tokenUuid);
    if (answer?.status === "answered" && answer.value === TAKE) {
      seat.hand.push(hand.next[seat.tokenUuid]);
      delete hand.next[seat.tokenUuid];
      if (handValue(seat.hand) >= 21) seat.done = true;
    } else {
      // "Dost", mlčení a kdo se v kole nikoho nezeptal (odešel dřív): hráč stojí; "Přestat hrát": hráč se vzdal a končí.
      seat.done = true;
      seat.conceded = answer?.status === "withdrawn";
    }
  }
  // Karty, které si nikdo nevzal, se vracejí do balíčku.
  hand.deck.push(...Object.values(hand.next));
  hand.next = null;
  await save();
  return hand.deck.length > 0;
}

/** Skóre pro Scarmark: kdo je do 21, řadí se podle součtu, kdo je přes, je poslední a všichni přes se dělí o místo. */
const rankingOf = (hand) => hand.seats.map(({ tokenUuid, hand: cards, conceded }) => {
  const value = handValue(cards);
  const over = value > 21;
  if (conceded) return { tokenUuid, score: [-1], detail: "vzdal(a) se" };
  return { tokenUuid, score: over ? [0, 0] : [1, value], detail: `${handText(cards)} - ${value}${over ? ", přes" : ""}` };
});

while (players.length >= MIN_PLAYERS) {
  if (!state.hand) {
    state.hand = await newHand();
    if (!state.hand) break;
    await save();
  }
  const hand = state.hand;
  if (!hand.dealt) {
    await deal(hand);
    await save();
  }
  while (await playRound(hand));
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
