/**
 * Panna a orel - hra pro výzvu ke hře (složka "Hospodské hry"). Jen pravidla hry: výzvu, pozvánky, sázku, čas na odpověď, hráče, výplatu sázky a výslednou listinu zajišťuje Scarmark (docs/CHALLENGES.md).
 *
 * Dva hráči, výzva a sázka (jako u ostatních her). Jeden se druhého ptá: "Panna, nebo orel?"; ten druhý dostane tři tlačítka: Panna, Orel, Ukončit hru. Po tipu padne mince. Trefil se: hádající vyhrál kolo a v dalším kole se ptá on. Netrefil se: prohrál kolo a ptající se ptá znovu. Hraje se, dokud hádající nepovolí "Ukončit hru" (nebo neodpoví): pak hra končí.
 * Vyhrává ten, kdo prohrál méně kol, a bere sázku. Stejně kol znamená remízu.
 *
 * Po reloadu vyzyvatele hra pokračuje (scope.resumed): vše, co hra potřebuje, je v `state` (api.saveState). Hod mincí se uloží dřív, než se ukáže, takže reload nic nepřehodí.
 */
const api = game.scarmark.challenges;
const session = api.getSession(scope.sessionId);
if (!session) return ui.notifications.error("Tuto hru spusť výzvou ke hře (kostka mezi nástroji tokenů).");

const TITLE = "Panna a orel";
const say = (who, html) => ChatMessage.create({ speaker: { alias: who }, content: html });
const save = () => api.saveState(session.id, state);

// stake: vklady do hry (null = ještě nevsazeno); asker: kdo se ptá (začíná vyzyvatel); toss: tip a hod mince kola, které se ještě neukázalo
const state = session.state ?? {
  stake: null,
  asker: 0,
  rounds: 0,
  toss: null,
  players: session.participants.slice(0, 2).map(player => ({ tokenUuid: player.tokenUuid, actorName: player.actorName, lost: 0, won: 0 }))
};
const players = state.players;
if (scope.resumed) await say(TITLE, `${TITLE} pokračuje.`);

// Sázka do hry: oba naráz, stejným dialogem jako u ostatních her. Kdo řekne "Přestat hrát", hru ruší.
if (!state.stake) {
  const pot = await api.stake(session.id, { prompt: `${TITLE}: kolik vložíš do hry?`, seconds: 300 });
  const entries = pot.ok ? pot.entries : [];
  const refused = entries.find(entry => entry.status === "withdrawn");
  if (refused) {
    const who = players.find(p => p.tokenUuid === refused.tokenUuid)?.actorName ?? "Někdo";
    await say(who, `${who} nechce hrát, hra končí.`);
    api.finishSession(session.id, {});
    return;
  }
  state.stake = entries;
  await save();
}

while (true) {
  const ask = players[state.asker];
  const guess = players[1 - state.asker];
  const askName = ask.actorName;
  const guessName = guess.actorName;

  if (!state.toss) {
    // Ptá se jen jeden, takže odpovídá jen druhý: Panna, Orel, Ukončit hru.
    const round = await api.round(session.id, {
      prompt: `${askName} se ptá: panna, nebo orel?`,
      choices: ["Panna", "Orel"],
      withdrawLabel: "Ukončit hru",
      seconds: 60,
      skip: [ask.tokenUuid]
    });
    const answer = round.ok ? round.results.find(entry => entry.tokenUuid === guess.tokenUuid) : null;
    if (answer?.status === "withdrawn") { await say(guessName, `${guessName} ukončuje hru.`); break; }
    if (answer?.status !== "answered") { await say(guessName, `${guessName} neodpovídá, hra končí.`); break; }
    state.toss = { tip: answer.value, result: CONFIG.Dice.randomUniform() < 0.5 ? "Panna" : "Orel" };
    await save();
  }

  const { tip, result } = state.toss;
  await say(askName, `Panna, nebo orel? ${guessName} tipuje: ${tip}.`);
  state.rounds++;
  if (result === tip) {
    guess.won++;
    await say(askName, `Mince ukazuje: ${result}. ${guessName} se trefil(a) a ptá se příště sám(a).`);
    state.asker = 1 - state.asker;
  } else {
    guess.lost++;
    await say(askName, `Mince ukazuje: ${result}. ${guessName} se netrefil(a). ${askName} se ptá znovu. (Prohrál(a) už ${guess.lost}x.)`);
  }
  state.toss = null;
  await save();
}

const ranking = players.map(({ tokenUuid, lost, won }) => ({ tokenUuid, score: [-lost], detail: `prohrál(a) ${lost}x, trefil(a) ${won}x z ${state.rounds} kol` }));
// Nejdřív seznam výsledků, až po něm karta, kdo co vyhrál a prohrál: ta je to poslední, co hra pošle do chatu.
await api.showResults(session.id, ranking);
await api.payPot(session.id, state.stake, ranking);
api.finishSession(session.id, { rounds: state.rounds });
