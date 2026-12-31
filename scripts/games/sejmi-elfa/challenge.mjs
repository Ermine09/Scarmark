/**
 * Sejmi elfa in the challenges, the part that runs on the client of each player: the window to aim in, and the result in the same window. The system's challenge queries (helpers/challenge-dialogs.mjs) call these after they checked who asks and that the player owns the character; the game itself (scripts/games/sejmi-elfa.js) runs on the challenger's client and rolls every shot there.
 *
 * One window serves all the shots of a game: after the player pressed "Continue" it stays and waits for the next shot (`ready`), and closes after the last one.
 *
 * Needs Foundry (not tested outside it).
 */
import { CHALLENGE } from "./config.mjs";
import { ShotWindow } from "./window.mjs";

/** The windows of this client by token: { window, answer(reply), show(shot), proceed(quit) }. `answer` is waiting for the player to shoot, `show` for the game to say where the shot landed, `proceed` for the player to press "Continue". */
const windows = new Map();

/** The tokens whose player closed the window (the x: leaving the game) when nothing was waiting for an answer, by the time they did: the next question about the token is answered with it. */
const left = new Map();
const LEFT_FOR_MS = 10 * 60 * 1000;
const takeLeft = (tokenUuid) => {
  const when = left.get(tokenUuid);
  left.delete(tokenUuid);
  return when !== undefined && Date.now() - when < LEFT_FOR_MS;
};

/**
 * Open the window to aim one shot, or use the one still open from the shot before. Resolves with { key, x, y } when the player shoots (the window stays, waiting for the result, see `showAimShot`), with { quit: true } when the player closed the window (the x: leaving the game, also when they closed it between two shots) and with {} when the time ran out.
 *
 * @param {{gameName: string, tokenUuid: string, who: string, request: object, end: number}} aim `request` as returned by rules/challenges.mjs aimRequest, `end` the time the player has until (ms)
 */
export function askAim({ gameName, tokenUuid, who, request, end }) {
  return new Promise(resolve => {
    if (takeLeft(tokenUuid)) return resolve({ quit: true });
    const next = { header: request.header, shots: request.tally.shots, total: request.tally.total, end };
    const open = windows.get(tokenUuid);
    if (open?.window.rendered) {
      open.answer = resolve;
      // A shot still waiting for a result that never came would leave the window busy, with Fire off for good.
      open.show?.(null);
      open.show = null;
      open.window.ready(next);
      return;
    }
    const entry = { answer: resolve, show: null, proceed: null };
    entry.window = new ShotWindow({
      title: `${gameName} - ${who}`,
      // The windows of several characters of one user would cover each other exactly.
      offset: windows.size,
      who,
      skills: request.skills,
      again: false,
      ...next,
      // The window does not roll: it hands the skill and the place to the game, and waits for the shot the game rolled.
      shoot: ({ key, aim }) => {
        entry.answer?.({ key, x: aim.x, y: aim.y });
        entry.answer = null;
        // The time to aim is over once the player shot: it must not close the window before the result arrives.
        entry.window.extend(Date.now() + CHALLENGE.idleSeconds * 1000);
        return new Promise(show => { entry.show = show; });
      },
      onContinue: () => entry.proceed?.(false),
      onClose: ({ quit }) => {
        // The x leaves the game: whoever waits for the player is told, and a question that comes later is answered so too.
        // While a result is shown, `proceed` tells the game; remembering it too would throw the player out of the next game.
        if (quit && !entry.answer && !entry.proceed) left.set(tokenUuid, Date.now());
        entry.answer?.(quit ? { quit: true } : {});
        entry.show?.(null);
        entry.proceed?.(quit);
        if (windows.get(tokenUuid) === entry) windows.delete(tokenUuid);
      }
    });
    windows.set(tokenUuid, entry);
    entry.window.render({ force: true });
  });
}

/**
 * Show the shot the game rolled in the window that aimed it, and wait until the player presses "Continue" (or closes the window, or the time `end`, ms, is up). The window then closes after the last shot of the game (`shot.last`) and otherwise waits for the next.
 *
 * @returns {Promise<{shown: boolean, quit: boolean}>} whether there was a window waiting for it, and whether the player left the game (closed the window with the x)
 */
export async function showAimShot({ tokenUuid, shot, end }) {
  const entry = windows.get(tokenUuid);
  if (!entry?.show) return { shown: false, quit: takeLeft(tokenUuid) };
  entry.show(shot);
  entry.window.extend(end);
  const quit = await new Promise(proceed => { entry.proceed = proceed; });
  entry.proceed = null;
  if (quit) return { shown: true, quit: true };
  if (shot.last) await entry.window.finish();
  else if (entry.window.rendered) entry.window.wait(Date.now() + CHALLENGE.idleSeconds * 1000);
  return { shown: true, quit: false };
}
