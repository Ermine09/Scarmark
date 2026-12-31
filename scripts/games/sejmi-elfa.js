/**
 * Sejmi elfa - hra pro výzvu ke hře (složka "Hospodské hry"). Jen pravidla hry: výzvu, pozvánku, sázku, hráče a výslednou listinu zajišťuje Scarmark (docs/CHALLENGES.md). Obrázek, masky, body a rozptyl střel jsou ve složce sejmi-elfa/ vedle této hry (README.md; body a rozptyl se mění v sejmi-elfa/config.mjs).
 *
 * Každý hráč střílí na elfa několik střel (CHALLENGE.shots), všichni naráz a každý svým tempem (na ostatní se čeká až na výsledky): ve svém okně (stejném pro všechny střely) si vybere dovednost (boj na dálku, nebo boj zblízka), klikne na obrázek, kam míří, a vystřelí. Hod dovednosti i dopad střely počítá tato hra u vyzyvatele (hráč nic nehlásí), kosočtverec na obrázku ukáže hráči, kam střela dopadla. Kdo zavře okno křížkem, ze hry odchází hned (a je poslední); kdo je ve hry sám, hra tím končí. Do chatu jde po poslední střele jedna karta za hráče se všemi jeho střelami a pak karta s výsledky. Vyhrává nejvíc bodů za všechny střely.
 *
 * Po hře: výsledky, výplata sázky a otázka "hrát znovu?". Peníze a čest zůstávají, dokud někdo nedá "Změnit nastavení"; o předměty se sází pokaždé nanovo. Po reloadu vyzyvatele hra pokračuje tam, kde přestala (scope.resumed).
 */
const api = game.scarmark.challenges;
const session = api.getSession(scope.sessionId);
if (!session) return ui.notifications.error("Tuto hru spusť výzvou ke hře (kostka mezi nástroji tokenů).");

const TITLE = "Sejmi elfa";
const CHANGE = "Změnit nastavení";
const BASE = `/systems/${game.system.id}/scripts/games/sejmi-elfa/`;
const say = (who, html) => ChatMessage.create({ speaker: { alias: who }, content: html });
let elf;
try {
  elf = { ...(await import(`${BASE}config.mjs`)), ...(await import(`${BASE}shot.mjs`)) };
} catch (error) {
  console.error(`${TITLE} | the folder scripts/games/sejmi-elfa is missing`, error);
  return ui.notifications.error(`${TITLE}: chybí složka scripts/games/sejmi-elfa.`);
}
const { CHALLENGE, IMAGE, skillsOf, takeShot, postShots } = elf;

const save = () => api.saveState(session.id, state);
const playerOf = (tokenUuid) => session.participants.find(player => player.tokenUuid === tokenUuid);

// Vše, co hra potřebuje pro pokračování po reloadu (api.saveState): kdo ještě hraje, jestli se čeká na otázku "znovu?", a rozehraná hra (vklady, místa u stolu se střelami a dopad střely, který hráč ještě neviděl). Hod a dopad každé střely se uloží dřív, než je hráč uvidí, takže reload nic nepřehodí. Hod (Roll) se ukládá jako data (toJSON) a do karty se vrací přes Roll.fromData.
const state = session.state ?? { players: session.participants.map(player => player.tokenUuid), again: false, hand: null };
let players = state.players.map(playerOf).filter(Boolean);
const MIN_PLAYERS = Math.min(2, session.participants.length);
const keepPlayers = () => { state.players = players.map(player => player.tokenUuid); };
if (scope.resumed) await say(TITLE, `${TITLE} pokračuje.`);

/** Vklad do hry: všichni naráz, stejným dialogem jako sázky u Poháru (mince a předměty); vítěz bere, co vsadili ostatní. Kdo dá "Přestat hrát", ze hry odchází. Sám hráč nemá s kým sázet, a hra o čest nic nevkládá. */
async function askStake(repeat = false) {
  if (players.length < 2) return [];
  const pot = await api.stake(session.id, { prompt: `${TITLE}: kolik vložíš do hry?`, seconds: 300, repeat });
  const entries = pot.ok ? pot.entries : [];
  players = players.filter(player => entries.find(entry => entry.tokenUuid === player.tokenUuid)?.status !== "withdrawn");
  keepPlayers();
  return entries;
}

/** Otázka, kdo hraje znovu. Kdo neodpoví nebo řekne "Přestat hrát", dál nehraje. Se zůstávající sázkou (`keeps`) jde dát i "Změnit nastavení"; vrací, jestli to někdo dal. */
async function playAgainRound(keeps = false) {
  const terms = api.getSession(session.id);
  const note = terms?.play === "money" ? ` Sázka zůstává: ${api.moneyText(terms.ante)}.` : "";
  const per = Object.fromEntries(keeps ? players.map(player => [player.tokenUuid, { choices: ["Hrát znovu", CHANGE] }]) : []);
  const again = await api.round(session.id, { prompt: `${TITLE}: hrát znovu?${note}`, choices: ["Hrát znovu"], seconds: 30, per });
  const answered = again.ok ? again.results.filter(entry => entry.status === "answered") : [];
  players = players.filter(player => answered.some(entry => entry.tokenUuid === player.tokenUuid));
  keepPlayers();
  return answered.some(entry => entry.value === CHANGE);
}

/**
 * Vklad do další hry. Peníze a čest zůstávají, dokud někdo nedá "Změnit nastavení"; pak vyzyvatel znovu volí, o co se hraje (zavře-li dialog křížkem, hra končí). O předměty se vyzyvatel i hráči ptají pokaždé. Null, když se už nehraje.
 */
async function nextStake() {
  if (!state.again) return askStake();
  if (api.getSession(session.id)?.play === "items") {
    if (!(await api.playForAgain(session.id)).ok) return null;
    if (players.length > 1 && api.getSession(session.id)?.play !== "honor") return askStake();
    await playAgainRound();
    return [];
  }
  const change = await playAgainRound(true);
  if (players.length < MIN_PLAYERS) return [];
  if (change && !(await api.playForAgain(session.id)).ok) return null;
  return askStake(!change);
}

/** Místa u stolu: dovednosti každého (kdo žádnou nemá, nestřílí), body, zásahy a střely. */
async function newHand(stake) {
  const seats = [];
  for (const player of players) {
    const actor = await fromUuid(player.actorUuid);
    const skills = actor ? skillsOf(actor) : [];
    if (!skills.length) ui.notifications.warn(`${TITLE}: ${player.actorName} nemá dovednost pro tuto hru (boj na dálku nebo boj zblízka) a nestřílí.`);
    seats.push({ tokenUuid: player.tokenUuid, actorUuid: player.actorUuid, who: player.actorName, skills, total: 0, hits: [], shots: [], landed: null, conceded: false });
  }
  return { stake, seats, posted: false, paid: false };
}

/**
 * Všechny střely jednoho hráče: zamíří, uvidí, kam střela dopadla, a hned střílí dál. Na ostatní se během střelby nečeká, každý jde svým tempem. Hod a dopad se uloží dřív, než je hráč uvidí.
 */
async function playSeat(hand, seat) {
  while (!seat.conceded) {
    if (seat.landed) {
      const reply = await api.aimResult(session.id, seat.tokenUuid, {
        landing: seat.landed.landing,
        ring: seat.landed.ring,
        points: seat.landed.points,
        text: seat.landed.text,
        last: seat.shots.length === CHALLENGE.shots
      }, CHALLENGE.resultSeconds);
      if (reply?.quit) seat.conceded = true;
      seat.landed = null;
      await save();
      continue;
    }
    if (seat.shots.length >= CHALLENGE.shots) break;
    const number = seat.shots.length + 1;
    const answer = seat.skills.length ? await api.aim(session.id, seat.tokenUuid, {
      title: TITLE,
      header: `Střela ${number} z ${CHALLENGE.shots}`,
      skills: seat.skills,
      size: { width: IMAGE.width, height: IMAGE.height },
      tally: { shots: number - 1, total: seat.total },
      seconds: CHALLENGE.seconds
    }) : null;
    if (answer?.reason === "withdrawn") {
      seat.conceded = true;
      break;
    }
    const result = answer?.ok ? await takeShot({ actor: await fromUuid(seat.actorUuid), key: answer.key, aim: answer.aim }) : null;
    const kept = result && { ...result, roll: result.roll.toJSON() };
    seat.shots.push({ number, shot: kept });
    if (!result) {
      seat.hits.push("nestřílel(a)");
    } else {
      seat.total += result.points;
      seat.hits.push(result.label ? `${result.label} ${result.points}` : "bez zásahu");
    }
    seat.landed = kept;
    await save();
  }
  // Kdo se vzdal, má zbylé střely v kartě jako nevystřelené.
  while (seat.shots.length < CHALLENGE.shots) {
    seat.shots.push({ number: seat.shots.length + 1, shot: null });
    seat.hits.push("vzdal(a) se");
  }
  await save();
}

/** Po všech střelách jedna karta za hráče se všemi jeho střelami. */
async function postAllShots(hand) {
  for (const seat of hand.seats) {
    const shots = seat.shots.map(({ number, shot }) => ({ number, shot: shot && { ...shot, roll: Roll.fromData(shot.roll) } }));
    await postShots({ actor: await fromUuid(seat.actorUuid), who: seat.who }, shots);
  }
}

while (players.length >= MIN_PLAYERS) {
  if (!state.hand) {
    const stake = await nextStake();
    if (!stake) break;
    state.again = false;
    if (players.length < MIN_PLAYERS) break;
    state.hand = await newHand(stake);
    await save();
  }
  const hand = state.hand;
  await Promise.all(hand.seats.map(seat => playSeat(hand, seat)));

  // Všichni odešli křížkem: hra končí hned, bez výsledků a sázek.
  if (hand.seats.every(seat => seat.conceded)) break;

  if (!hand.posted) {
    await postAllShots(hand);
    hand.posted = true;
    await save();
  }
  if (!hand.paid) {
    // Zaplaceno se uloží dřív než výplata: po reloadu uprostřed výplaty se nic nevyplácí podruhé.
    hand.paid = true;
    await save();
    // Kdo se vzdal, je poslední; ostatní podle bodů.
    const ranking = hand.seats.map(seat => ({ tokenUuid: seat.tokenUuid, score: seat.conceded ? [-1000] : [seat.total], detail: seat.conceded ? "vzdal(a) se" : `${seat.total} b. (${seat.hits.join(", ")})` }));
    // První seznam výsledků, až po něm karta, kdo co vyhrál a prohrál: ta je to poslední, co hra pošle do chatu.
    await api.showResults(session.id, ranking);
    await api.payPot(session.id, hand.stake, ranking);
  }
  players = players.filter(player => !hand.seats.find(seat => seat.tokenUuid === player.tokenUuid)?.conceded);
  keepPlayers();
  state.again = true;
  state.hand = null;
  await save();
}

await api.finishSession(session.id, {});
