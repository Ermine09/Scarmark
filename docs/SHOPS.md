# Shops

Files: `module/config/shop.mjs` (numbers), `module/data/actor-shop.mjs` (data model), `module/sheets/actor-shop-sheet.mjs` (GM sheet), `module/sheets/shop-window.mjs` (customer window), `module/rules/shop.mjs` and `module/rules/money.mjs` (pure rules), `module/helpers/shop*.mjs` (`shop-gm` the GM side, `shop-cards`, `shop-bargain`, `shop-barter`, `shop-deals`, `shop-convert`), `module/foundry/coin-tags.mjs`. Tests: `tests/shop-rules.test.mjs`, `shop-trade.test.mjs`, `shop-convert.test.mjs`, `money.test.mjs`. Checks in Foundry: docs/SMOKE_TEST.md.

A shop is an actor of the type `shop` (a stall with a shopkeeper). Its goods are real items on the actor, so stocking it is dragging items onto its sheet. A shop is open by its hours (the header of the sheet: from and to, in the world time of the Scarmark clock, empty: always open; a closing time before the opening one stays open past midnight); outside them it shows nothing and refuses every trade. Customers trade through a window (double click the token of the shop, or the "Open the shop" button on the sheet); the GM's client does every change (`helpers/shop-gm.mjs`), works the prices out again and never believes the prices the customer's client shows.

## The sheet (GM)

- Goods: the items of the shop with their marks: hidden, endless stock and an own price (final, no percentage changes it); the + at the end of the table is the next free row (add from the library). A "not for sale" mark shows the item locked; the sheet no longer sets it, it is only read.
- The explanation of a tab shows when the pointer rests on the name of the tab. The sheet opens for the GM only; a player shops through the window.
- Sells: a rule (names, tags, item types, a bottom and a top value) that picks what the shop offers; no rule offers everything.
- Buys: the same rule for what the shop takes from customers; a shop takes nothing without a rule unless "takes anything" is ticked.
- Shopkeeper: how easily they give way to a bargain (told to the GM), a greeting (shown under the name of the shop), a description, "Barter" (the shop allows trading items for items), the percentages the shop asks and pays (on one row), and percentages per item type and per species of the customer (the race of a character, the species of a creature; they multiply). Percentages per single character are shown only while a shop has some.
- Services: name, description, price and quantity (-1 never runs out); paid like goods, nothing goes into the inventory.

## Paying

- Money is counted in pfennigs. A coin is a gear item with the `coin` tag whose value is what it is worth in pfennigs (the nine coins of the currencies compendium; `foundry/coin-tags.mjs` tags them, and the copies on world actors at ready).
- The window shows the coins as piles by value: the stacks of one coin in pockets, purses and bags are one number (1 + 12 + 10 pfennigs: 23). The coins are the columns; the rows are how many you have and how many you pay with (`rules/money.mjs` coinPiles, spreadCoins).
- What is paid is taken from the person first, then from the container, then from the nested one. The system picks the coins smallest first (all the pfennigs, then the groschen, then the gulden), puts back the coins it did not need and gives the change in gulden, groschen and pfennigs. The customer can pick the coins themselves; the window shows what they pay and the change.
- A tip is paid on top. The bargain button whispers the basket and the shopkeeper's susceptibility to the GM and changes nothing. Every trade ends in one chat card.

## The window and bargaining

- Every line of goods, buyable items and services shows the name (hover: the details of the item, built by the GM's client), what the shop has or the customer owns, the price of one, a quantity with + and -, what it comes to, a field for the proposed price (in pfennigs) and a Bargain button that sends that line with the proposed price to the GM. The Bargain button at the bottom sends the whole basket.
- The GM's client writes a card, whispered to the GMs and the customer, with the list price and the proposed price of every line. Whoever's turn it is can Accept, Refuse or Alter the price (a field for every line) and send the card back, until one side accepts or refuses (a player's answer goes through the GM's client).
- An accepted card fixes its prices for the customer's next trade in this shop, for exactly the quantity it was about: the window shows them, the trade names the card, and the GM's client reads the card again and uses it up (`helpers/shop-deals.mjs`). The prices of the shop itself never change.

## Barter

With "Barter" ticked on the shop, the window has a Barter tab (`helpers/shop-barter.mjs`).

- The customer picks items of their character to offer and items of the shop they would like.
- The GM's client values the offered items at what the shop would pay (the buy percentages) and the wanted ones at what it asks, and whispers a card to the GMs and the customer: "X wants to trade: ... for ...", with both values.
- Buttons: Trade (both sides move, checked again, told in public), Refuse, Alter the trade (the GM changes the quantities, the card is written again). The values are for the GM's judgement: a trade is made whatever they are.

## Not supported

A macro that runs on a purchase, a log of the shop (the chat is the log), stock refills.

## Shops from Item Piles merchants

A GM runs `game.scarmark.convertMerchants()` (from a macro) and picks the Actor compendium with the merchants (the one called like "kupci" or "merchants" is preselected).

- Every actor Item Piles marks as a merchant becomes a shop in the folder "Obchody"; the compendium is not touched.
- Converted: name, picture and token; the goods with their marks (hidden, not for sale, endless); the percentages (an override becomes the percentage that gives the same price); the modifiers per buyer; the services (an Item Piles item flagged as a service). Goods in a container of the merchant are copied as loose goods.
- Not converted, listed in the report: opening hours, prices in items, modifiers for custom categories, items of types the shop does not trade.
- A shop of the same name already in the folder is not made again: it gets the goods it does not hold yet (by name) and nothing else changes, so the macro can be run again to fill a shop.
- The report counts what each shop got, and says when none of a merchant's items could become goods.
