/**
 * Five-Finger Filets - hra pro výzvu ke hře (složka "Hospodské hry"). Jen pravidla hry: výzvu, pozvánku, sázku, hráče a výslednou listinu zajišťuje Scarmark (docs/CHALLENGES.md).
 *
 * Hráči si ve stejném kole házejí k100 na obratnost. Cíl je OBR x 5 + 15, v každém dalším kole o 5 méně, po kritickém úspěchu v předchozím kole o 5 více. Kdo v kole neuspěje, vypadává; hraje se, dokud nezůstane jediný. Neuspějí-li všichni zbývající ve stejném kole, dělí se o vítězství. Sázku a výslednou listinu zajišťuje Scarmark.
 * Každý hráč si na začátku zvolí ruku, kterou riskuje, a co udělá při běžném neúspěchu (pohne se, nebo se říznou). Kritický neúspěch je zranění (lehké bodnutí) té ruky.
 */
const api = game.scarmark.challenges;
const session = api.getSession(scope.sessionId);
if (!session) return ui.notifications.error("Tuto hru spusť výzvou ke hře.");

const TITLE = "Five-Finger Filets";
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

const seats = [];
for (const player of session.participants) {
  const actor = await fromUuid(player.actorUuid);
  const dex = actor?.system?.attributes?.dex?.effective;
  if (!Number.isFinite(dex)) return ui.notifications.error(`${TITLE}: ${player.actorName} nemá použitelnou obratnost.`);
  seats.push({ player, actor, who: player.actorName, base: dex * 5 + START_BONUS, bonus: 0, hand: "right", choice: "move" });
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
  const location = seat.actor.items.find(item => item.type === "armorLocation" && item.system?.locationType === "hand" && item.system?.side === seat.hand);
  await addWound({
    target: seat.actor.uuid,
    name: `${location?.name || `${seat.hand === "left" ? "Left" : "Right"} Hand`} Light Stab`,
    woundLevel: 1,
    heavyBleeding: false,
    vital: "",
    notes: TITLE
  });
}

// Sázky: ruka a chování při běžném neúspěchu platí celou hru. Bez odpovědi platí pravá ruka a pohyb.
await Promise.all(seats.map(async seat => {
  const hand = await api.ask(session.id, seat.player.userId, { prompt: `${seat.who}: kterou ruku riskuješ?`, choices: Object.keys(HANDS), seconds: 45 });
  if (hand.ok) seat.hand = HANDS[hand.value];
  const choice = await api.ask(session.id, seat.player.userId, { prompt: `${seat.who}: co uděláš při běžném neúspěchu?`, choices: Object.keys(CHOICES), seconds: 45 });
  if (choice.ok) seat.choice = CHOICES[choice.value];
}));

for (const seat of seats) {
  await say(seat.who, card(TITLE, line(`Riskuje ${HAND_TEXT[seat.hand]} ruku; při běžném neúspěchu: ${seat.choice === "move" ? "pohyb" : "říznutí"}.`)));
}

let round = 0;
let active = [...seats];

while (active.length > 1 && round < MAX_ROUNDS) {
  round++;
  const penalty = (round - 1) * 5;
  for (const seat of active) seat.target = capTarget(seat.base - penalty + seat.bonus);

  await say(TITLE, card(`${TITLE} - kolo ${round}`, line(`Ve hře: ${active.map(seat => esc(seat.who)).join(", ")}`) + line(penalty ? `Postih kola: -${penalty}` : "Bez postihu.")));

  const go = await Promise.all(active.map(seat => api.ask(session.id, seat.player.userId, {
    prompt: `${seat.who}: kolo ${round}, cíl ${seat.target}. Hodíš na obratnost?`,
    choices: ["Hodit"],
    seconds: 60
  })));

  for (const [i, seat] of active.entries()) {
    if (!go[i].ok) {
      // Kdo nehodí, v kole neuspěl.
      seat.level = "mf";
      seat.margin = 1000;
      await say(seat.who, card(TITLE, line("Neodpovídá - kolo propadá.") + outcome("mf", LEVELS.mf)));
      continue;
    }
    const roll = await new Roll("1d100").evaluate();
    await roll.toMessage({ speaker: { alias: seat.who }, flavor: `${TITLE}, kolo ${round}: cíl ${seat.target}` });
    seat.level = outcomeLevel(roll.total, seat.target);
    seat.margin = roll.total - seat.target;
    await say(seat.who, card(TITLE, outcome(seat.level, LEVELS[seat.level]) + line(esc(consequence(seat, seat.level)))));
    if (seat.level === "cf") {
      try {
        await stab(seat);
      } catch (error) {
        console.error(`${TITLE} | could not add the wound`, error);
        ui.notifications.error(`${TITLE}: zranění pro ${seat.who} se nepodařilo přidat, přidej ho ručně.`);
      }
    }
  }

  for (const seat of active) {
    seat.bonus = seat.level === "cs" ? 5 : 0;
    if (failed(seat.level)) seat.out = round;
  }

  const survivors = active.filter(seat => !seat.out);
  if (survivors.length) {
    const fallen = active.filter(seat => seat.out);
    if (fallen.length) await say(TITLE, card(`${TITLE} - kolo ${round}`, line(`Vypadává: ${fallen.map(seat => esc(seat.who)).join(", ")}`)));
    active = survivors;
  } else {
    // Všichni zbývající neuspěli naráz: vyhrává ten, komu hod nejméně utekl nad cíl; při shodě se dělí o vítězství.
    const best = Math.min(...active.map(seat => seat.margin));
    const winners = active.filter(seat => seat.margin === best);
    for (const seat of winners) { seat.out = 0; if (winners.length > 1) seat.joint = true; else seat.closest = true; }
    await say(TITLE, card(`${TITLE} - kolo ${round}`, line("Všichni zbývající neuspěli. Vyhrává nejbližší hod k cíli.")));
    active = [];
  }
}

// Vítěz (nebo vítězové) má nejvyšší skóre; ostatní se řadí podle kola, ve kterém vypadli, a při shodě podle toho, zda šlo o kritický neúspěch.
const FINAL = 1000;
const ranking = seats.map(seat => {
  const won = !seat.out;
  const score = won ? [FINAL] : [seat.out, seat.level === "cf" ? 0 : 1, -seat.margin];
  const detail = won ? (seat.closest ? `vyhrál(a) nejbližším hodem po ${round} kolech` : seat.joint || active.length > 1 ? `dělí se o vítězství po ${round} kolech` : `zůstal(a) poslední po ${round} kolech`) : `vypadl(a) v ${seat.out}. kole`;
  return { tokenUuid: seat.player.tokenUuid, score, detail };
});

await api.finishSession(session.id, { ranking });
