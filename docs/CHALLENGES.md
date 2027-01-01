# Challenges to a game

Scarmark is the multiplayer game platform; a game macro is only the rules of one game. Scarmark finds the games, sends the invitations, collects the answers, builds the list of players, starts the macro and keeps the session. A game macro never invites anybody, counts time or opens a channel of its own.

Where it lives:

- rules/challenges.mjs: pure rules
- config/challenges.mjs: values, `CHALLENGE_GAME_FILES`
- helpers/challenges.mjs: the challenge, the session, the API
- helpers/challenge-dialogs.mjs: what the invited player sees, the user query handlers
- helpers/challenge-purse.mjs, helpers/stake-math.mjs: stakes
- helpers/challenge-store.mjs: what survives a reload
- templates/dialogs/betting.hbs: the betting dialog (context: helpers/betting-view.mjs)
- foundry/challenges.mjs: the dice button
- foundry/game-macros.mjs: the shipped games

Tests: tests/challenges.test.mjs, tests/challenge-settle.test.mjs, tests/sejmi-elfa*.test.mjs. Checks that need two connected clients: [SMOKE_TEST.md](SMOKE_TEST.md), "Challenges to a game". Writing a game: [GAME_MACROS.md](GAME_MACROS.md).

## What a player does

1. Select the token or tokens that play for you (a GM selects the NPCs; a player with nothing selected plays their own character), then press the dice button among the token controls on the left, next to the paw of the climbing. Without a challenger the button says so.
2. Pick a game (every game of the folder is listed). With nobody to challenge on the scene the game starts at once, for you alone.
3. Pick the tokens to challenge and what to play for: the dialog lists the tokens of the scene that can be invited, by name with their owner, and you tick the ones you want. Under them (not for Poháry Štěstěny, where everybody bets what they like) are three radio buttons, honor (the default), money and items, and the Pfennig, Griwna and Gulden counters of the fixed bet for money; see `wager` in [GAME_MACROS.md](GAME_MACROS.md). Your own tokens are not listed. A token no player owns (an NPC) belongs to the GM, so the GM is invited for it like a player. Characters, creatures, NPCs and animals can play; containers and traps cannot. A game that needs more players than you ticked is refused at once.
4. Each owner gets one invitation with a countdown. It names who challenges to what, which other characters are challenged and what the game is played for ("Played for: 5x Pfennig. Do you accept?"). An owner of several of the ticked characters gets one invitation with a box for each (all ticked at first) and plays with every one they leave ticked; none ticked is a decline. Accept, Decline or closing the dialog (a decline).
5. When all answered, or when the time is up, the roster is built, checked again and the game macro starts. The challenger is told with a toast at each step.
6. When the game ends, Scarmark posts the list of the results to the chat: every player from the winner to the last, what was played for above it. See [GAME_MACROS.md](GAME_MACROS.md), "The results".

## Games

A game is a Script macro in the world macro folder named in the setting "Challenge games folder" (default `Hospodské hry`), or in any folder below it. Chat macros, macros elsewhere and macros the user cannot run are not games. The list is read again at every challenge, so adding or removing a macro is enough.

There is no number of players to set: a game is played by the challenger alone (a solo game: nobody on the scene to challenge, or nobody ticked) or with as many opponents as accepted. A game that needs several players looks at `session.participants` itself and ends the session when there are too few.

## Response time

World setting "Challenge response time": 10 to 300 seconds, default 60, real time. All invitations of a challenge share one absolute deadline (`expiresAt`). The challenge ends as soon as everyone answered, or at the deadline. A timer is not the only guard: every answer is judged against the deadline when it arrives, and a late answer is expired.

## The games of the system

- The games ship in `scripts/games/` (pohar-stestene, oko-bere, kostkovy-poker, pet-prstu, panna-a-orel, sejmi-elfa, kolo-stesteny; the list is CHALLENGE_GAME_FILES in config/challenges.mjs).
- The system makes them as Script macros of the games folder when the active GM starts the world (foundry/game-macros.mjs). The macros get the flag `gameFile`, are brought up to date when the system changes and are observable by all; players need the permission to run script macros.
- A macro of the same name that somebody else made, or edited by hand, is never overwritten: it is moved to the folder "<games folder> (zálohy)" as "<name> (stará)" and a new one is made.
- A game that is not in the list is a macro of the world.

Kolo Štěstěny is a free bet against the table on the payout a 12-field wheel will show (drawn at random, no dice). A win pays the stake times the payout in all: staked coins stay and the rest is added; a staked item is handed in for its value times the payout in coins.

Kostkový poker and Oko bere are played by the players against each other, with no bank. Both offer "Cinknuté kostky" / "Cinknuté karty" only to the character that has the item in the inventory (`hasItem`). Liar's dice (Lhářovy kostky) has no multiplayer version.

- Kostkový poker: in turn each player rolls five dice, may reroll any of them once (a multiple question) and is ranked by the combination (five of a kind, four, full house, straight 2-6 over 1-5, three, two pairs, a pair, nothing), ties inside a combination broken as in the macro "Kostkový poker - výsledky". The dice are text in the chat, so loaded dice look like fair ones (loaded dice are listed from the highest, fair ones from the lowest, as before).
- Oko bere: one deck of 32 cards (7 to ace), two cards each that only their owner sees, then each player in turn takes cards or stops (no answer: stops). Two aces are 21. The highest total up to 21 wins, a total over 21 is last and those players tie. With marked cards the player names up to three ranks and before each draw is told whether the next card is one of them.
- A setup is asked once for a session and kept when the game is played again (state `choices`): the marked cards of Oko bere, the loaded dice of Kostkový poker, the hand and the choice on a failure of Pět prstů. Also in Sejmi elfa.
  - A player who did not answer is asked again.
  - The question "hrát znovu?" offers "Změnit nastavení" to a player with a saved setup: they play on and are asked for it anew.
  - A bet of money and a game for honor are kept too: "hrát znovu?" names the bet, `stake` with `repeat: true` puts it in without a dialog on a client that confirmed the same amount in this challenge (else the dialog is shown), and "Změnit nastavení" (offered to everybody then) lets the challenger pick again what is played for. A game of items asks every time.
- Sejmi elfa: every player takes `CHALLENGE.shots` (3) shots at a picture of an elf, all at once and each at their own pace.
  - Each player has their own window, one for all the shots. "Pokračovat" shows the next shot as soon as that player presses it; nobody waits for the others until the results. Přiblížit/Oddálit zoom the picture.
  - A shot: pick Ranged Combat or Close Combat, click where to aim, shoot. The game rolls the skill on the challenger's client (a player never reports a roll), the roll sets how far from the aim the shot lands, the masks of the picture say what it hit, and the player sees a rhombus where it landed. A critical failure scores nothing.
  - After the last shot every player's shots go to the chat in one card (the test of each shot and what it hit), then the card of the results.
  - A player who closes the window leaves the game and ranks last; when all leave, the game ends with no results.
  - The most points win; the stake, the results and "play again" are as in the other games.
  - The window is the question `aim` (and `aimResult`) of the API, answered by `scripts/games/sejmi-elfa/challenge.mjs`; the picture, the points and the spread are in the folder scripts/games/sejmi-elfa/ (its README.md).

### What a game is played for

- Every game has a bet kind: `free` (Poháry Štěstěny: every player bets what they like against the table) or `ante` (all others: the challenger picks honor, money or items with a radio button).
- A shipped game takes its bet kind from `CHALLENGE_GAME_FILES` (config/challenges.mjs) through `betKindOf` (helpers/challenges.mjs), whatever flag its macro carries; any other macro uses its own flag `betKind`, else `ante`. At world start the GM start (foundry/game-macros.mjs) rewrites a stale `betKind` flag of a shipped game even when the macro text is unchanged.
- Consequence for the dialogs: every `ante` game shows the "Play for" choice, the stake dialog and the bet card; the tiles of the betting dialog have a border and the coin boxes of the opponents dialog are a grid (css/dialogs/challenge-board.css).

## How a game is played

Every game is played the same way:

- A start: everybody at once says what they bring (marked cards, loaded dice).
- Rounds: everybody decides at once (`api.round`), the game resolves the round, then the next round.
- A game that goes in turns (one player waits for another) is not written. Where a rule has two roles (a questioner and a guesser, Panna a orel) the game still uses one round: the questioner is left out (`skip`) and the guesser gets Panna, Orel and "Ukončit hru" (`withdrawLabel`); the winner of a round asks next. Panna a orel has the stake and the pot like the other games.

A game is played again and again without a new challenge:

- When it is over the macro posts the results (`api.showResults`), then the card of who won and lost what (`api.payPot`, so that card is the last thing of the game in the chat), and asks everybody at once whether to play again (a round with "Hrát znovu").
- When somebody does, the challenger gets the "Play for" dialog again (honor, money with the coins of the bet, items; `api.playForAgain`, the x ends the game) and the next stake follows the new answer.
- Who answers or picks "Přestat hrát" is out of the next games; the others go on while enough of them remain. A player who gives up in the middle of a game ranks last ("vzdal(a) se").

Stakes:

- Every game but Poháry Štěstěny starts with the stake (`api.stake`: money, items or nothing, as the challenger picked) and ends by paying it (`api.payPot`, or the tally for honor).
- A loser who has less coins than the stake loses all of them and owes the rest: the winners are paid only what was taken, each gets an item "Dlužní úpis - věřitel" for their share of the rest and the loser an item "Dlužní úpis - dlužník" for each winner, all with the note "<dlužník> jest povinen(povinna) níže zmíněné osobě částkou <sum>: <věřitel>".
- A debt to the table in Poháry Štěstěny has one note of the debtor with no creditor.
- Poháry Štěstěny bets against the table instead, with the betting table and `api.settle`. A betting game that has no end of its own (Poháry Štěstěny) just goes on round after round until nobody is left at the table.

## Guarantees and security

- A reload does not end a game.
  - Each client keeps on its own User document (one JSON string flag, helpers/challenge-store.mjs) what it needs: the challenger the running sessions it leads (with the state the game saved, `saveState`), every client the challenges it accepted and the pledges of its players (what they confirmed in the stake dialog, for six hours at most, used up by one settling).
  - Every game saves its state at every step, each random result before it is shown, and marks the pot paid before paying it, so a reload never rolls or pays twice.
  - At the next start the challenger is asked Continue or End for each interrupted game. Continue runs the macro again with `scope.resumed` (a player who is no longer valid - offline, token or ownership gone - drops out and is named in a toast). End, or the x, closes the session with a chat card and nothing is paid.
  - `getSession` on another client gives `null`: the session runs only on the challenger's client.
- Invitations and questions are user queries to one user: only that user's client can answer, and only the user named as the challenger in the payload (Foundry's own sender, not a field of the payload) is believed. An invitation is shown once per client. A question is accepted only from the challenger of a challenge this client accepted, for six hours at most.
- The invited client offers only characters it owns. The challenger's client checks the answer again: the chosen token must be one of the offered ones.
- Just before the game starts every player is checked against the documents: the user is still connected, the token and its character still exist and the user still owns the character. The same user or the same token never appears twice. A session starts at most once (its status changes before anything is awaited); a failed macro leaves a `failed` session.
- A question about an item (`hasItem`) is a user query to the owner of the character: it is answered only for the challenger of a challenge this client accepted and only about a character this user owns.
- A disconnected user is never asked (listed in a toast) and a user that drops while asked counts as declined.
- A user may play several characters (the challenger with several selected tokens, an invited user with several ticked boxes). The session then lists several participants with the same `userId`, each with its own token. A token still plays once. A game that asks such a user something with `ask(id, userId, ...)` should name the character in the prompt.
- A GM can be an invited player too: their client answers the same query. With no GM connected the invitation is not sent and the GM is listed as not connected.

## Decisions

- A GM (the active one only) is invited for tokens no player owns and for challenges with NPCs selected; any user may play several characters.
- A draw with staked items moves no item: the items stay with their owners, the players who staked are shown what was staked and confirm, then hand the items over among themselves (`payPot`).

`scripts/games/five-finger-filets.js` and `scripts/games/rybareni.js` are not in `CHALLENGE_GAME_FILES`, so the system does not install them; each is pasted into a world macro by hand.
