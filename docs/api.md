
# API

[← Back to the README](../README.md)

The endpoints the game uses, under `/api`. Bodies are JSON, and requests that need an account send its session as `Authorization: Bearer <token>`. Each player only sees and changes their own data.

The details of each request are in the `*Routes.kt` files of `backend/src/main/kotlin/dev/pokegame/`.

## Account and trainer

| Endpoint                                      | Description                                           |
| --------------------------------------------- | ----------------------------------------------------- |
| `POST /auth/register` · `/verify` · `/resend` | Sign up with a code sent by email                     |
| `POST /auth/login` · `/auth/logout`           | Start and end a session                               |
| `GET /auth/me`                                | The logged in player                                  |
| `POST /auth/password/…` · `/auth/email/…`     | Recover or change the password, change the email      |
| `PATCH /trainer`                              | Change the character, card, theme, sounds or language |
| `GET` · `POST /starter`                       | See the starter Pokémon and choose one                |

## Pokémon

| Endpoint                                                                         | Description                                  |
| -------------------------------------------------------------------------------- | -------------------------------------------- |
| `POST /encounters`                                                               | Meet a wild Pokémon, also without an account |
| `PUT /captures/encounter/{id}`                                                   | Catch it                                     |
| `GET /captures`                                                                  | How many of each species the player has      |
| `GET /captures/copies`                                                           | Every Pokémon with its stats, Box and slot   |
| `POST /captures/copies/sort` · `/move` · `/release`                              | Sort the Boxes, or move or release several   |
| `PUT /captures/copies/{id}/nickname` · `/position` · `/protected` · `/held-item` | Change one Pokémon                           |
| `POST /captures/copies/{id}/training`                                            | Train it                                     |
| `DELETE /captures/copies/{id}`                                                   | Release it                                   |
| `PUT /captures/team`                                                             | Choose the team                              |
| `GET /captures/saved-teams`                                                      | The saved teams, with their upgrade          |
| `PUT` · `PATCH` · `DELETE /captures/saved-teams/{slot}`                          | Save, rename or delete one                   |
| `POST /captures/saved-teams/{slot}/use`                                          | Make it the team                             |
| `GET` · `POST /captures/copies/{id}/link-evolution`                              | Evolve without a trade (Link Cable)          |

The saved teams and the Link Cable are upgrades of the shiny token shop: without them they answer 403 `NOT_OWNED`
(asking what a copy can evolve into answers an empty list). Using a saved team leaves out the Pokémon that are gone
or busy and answers 409 `NONE_AVAILABLE`, `BOXES_FULL` or `ITEM_REPEATED` without changing anything. Evolving with
the Link Cable answers 409 `CANNOT_EVOLVE` or `BUSY`.

## Battles

| Endpoint                                          | Description                               |
| ------------------------------------------------- | ----------------------------------------- |
| `POST /battles`                                   | Start a battle, in any mode               |
| `GET /battles/current`                            | Go on with the one left halfway           |
| `POST /battles/{id}/turn`                         | Play a turn                               |
| `DELETE /battles/{id}`                            | Leave it                                  |
| `GET /battles/rare` · `POST /battles/rare/choice` | Choose a rare item won in battle          |
| `GET /battles/zones` · `POST /battles/zones/seen` | The battle zones and which are open       |
| `PUT /battles/zones/{id}/lure`                    | Put a lure in a zone                      |
| `PUT /battles/gentle-hit`                         | Turn the «gentle hit» switch on or off    |
| `GET /battles/zones/{id}/whistle`                 | The species the whistle can call there    |
| `GET /gyms`                                       | Gym leaders, badges and rewards           |
| `POST` · `DELETE /gyms/league`                    | Enter or leave the Elite Four             |
| `GET` · `POST` · `DELETE /tournament`             | See, start or leave the random tournament |

With the weekly challenge upgrade of the shiny token shop, `GET /gyms` also answers `weekly`: a gym leader of an
open badge with a new team of their type, drawn once a week (Monday 00:00 in Spain) at the level of the best Pokémon of
the account. It is fought with `POST /battles` and `{"mode": "weekly", "team": [...]}` (409 `CHALLENGE_LOCKED` or
`CHALLENGE_WON`); winning it gives one shiny token, once a week, and what repeating that leader gives.

The upgrades of the shiny shop for the wild Pokémon are applied by the server. With the lure, `GET /battles/zones`
also answers `lures` (the type of each zone that has one) and, with the old whistle, `whistlesLeft` (it is blown once a
day, which changes at midnight in Spain). `PUT /battles/zones/{id}/lure` takes `type`; `POST /battles` takes
`species`, with `mode: "wild"` and a `zone`, to blow the whistle. Without the upgrade they answer 409 `NOT_OWNED`; a
type the zone cannot take is `BAD_TYPE`, a species it cannot call `BAD_SPECIES`, and a second use in a day
`WHISTLE_USED`. With the shiny chain, a wild battle answers `chain` (`pokemonId`, `length`, `percent`, `full`).

## Arcade and gathering

| Endpoint                                                       | Description                     |
| -------------------------------------------------------------- | ------------------------------- |
| `POST /arcade/games` · `/captures` · `/escapes` · `/finish`    | Play an arcade game             |
| `GET /arcade/ranking`                                          | The best players of a minigame  |
| `GET /idle/farm` · `POST /idle/farm/collect`                   | The apricorn farm               |
| `POST /idle/farm/trees/{slot}/collect`                         | Collect one tree                |
| `POST /idle/farm/workers` · `DELETE /idle/farm/workers/{id}`   | Which Pokémon work in the farm  |
| `GET /idle/mine`                                               | The mine                        |
| `POST` · `DELETE /idle/mine/expedition` · `POST …/hits`        | Dig in the mine                 |
| `PUT /idle/mine/pickaxe` · `POST /idle/mine/pickaxes/{id}/buy` | Choose or buy a pickaxe         |
| `GET /daycare`                                                 | The daycare: places and couples |
| `POST /daycare/pairs` · `DELETE /daycare/pairs/{id}`           | Leave a couple or take it back  |
| `POST /daycare/pairs/{id}/hatch`                               | Open a ready egg                |
| `POST /daycare/mystery-egg` · `…/mystery-egg/hatch`            | Take the weekly egg, open it    |

The daycare gives `slots` (the couples that fit now), `maxSlots` and `pairs`, each with its `parents`, its `stage`
(`breeding`, `incubating` or `ready`) and `wins` of `needed`; what will hatch is not told. Every battle won, in any mode,
moves every couple on. Taking a couple back loses its egg and
what it had counted: the server does not ask, so the screen confirms first when `stage` is `incubating` or `ready`, and
not while it is `breeding`. `POST /daycare/pairs` takes `{"copyIds": [1, 2]}` and answers
the daycare; it refuses with a `code`: `INVALID_PAIR`, `COPY_NOT_FOUND`, `NO_FREE_SLOT`, `COPY_WORKING`, `COPY_IN_TEAM`,
`COPY_RESERVED`, or why the two cannot breed (`baby`, `cannot-breed`, `two-ditto`, `genderless`, `same-gender`,
`no-common-group`). Hatching answers the new `copy`, `newSpecies`, `natureFrom` and `abilityFrom` (the copy of the parent,
the second one null when the ability did not pass on), `eggMoves` (`move` and `copyId`) and the `daycare`; it refuses with
`PAIR_NOT_FOUND`, `EGG_NOT_READY` or `BOXES_FULL`, and then the egg stays ready.

Four upgrades of the shiny token shop change the daycare. `daycare-slots` raises `slots` to three. `incubator` halves,
rounding up, the `needed` battles of every egg being hatched, also one already on its way. With `twins`, one in five eggs
left by a couple brings two: hatching then answers the second one in `twin` (the same fields as the first) and refuses
with `NO_ROOM_FOR_TWINS`, keeping the egg, until the Boxes have room for both.

With `mystery-egg` the daycare also gives `mysteryEgg`: `stage` (`available`, `incubating`, `ready`, `waiting` for the
next Monday at 00:00 in Spain, or `complete` when no species is missing), `wins` and `needed`. `POST /daycare/mystery-egg`
takes one, of a species the player is missing that is not told, and refuses with `NOT_OWNED`, `NO_MYSTERY_EGG` or
`NOTHING_MISSING`. Its `/hatch` answers as the one of a couple, with `natureFrom` and `abilityFrom` null, and refuses with
`EGG_NOT_READY` or `BOXES_FULL`.

## Money, items and rewards

| Endpoint                                                       | Description                               |
| -------------------------------------------------------------- | ----------------------------------------- |
| `GET /wallet` · `/prices`                                      | The player's money and the shop's prices  |
| `GET /daily-gift` · `POST /daily-gift/claim`                   | The free item of each day, in Spain time  |
| `GET /candies` · `POST /candies/use`                           | The Rare Candies, and using them          |
| `POST /shop/checkout` · `GET /shop/effects`                    | Buy a cart, and the throw effects on sale |
| `GET /inventory` · `/held-items`                               | What the player has                       |
| `GET /global-items` · `PUT /global-items/{id}`                 | The team-wide items, on or off            |
| `POST /inventory/throws` · `/berries` · `/rescue` · `/discard` | Use or throw away an item                 |
| `GET /shiny-shop`                                              | Every upgrade, those owned and the tokens |
| `POST /shiny-shop/{id}/buy`                                    | Buy an upgrade with shiny tokens          |
| `GET /shiny-tokens`                                            | The missions of the week                  |
| `GET /workshop` · `POST /workshop/craft`                       | The workshop and its recipes              |
| `POST /workshop/recipes/{id}/unlock`                           | Unlock a recipe                           |
| `GET` · `PUT /workshop/throws`                                 | The throw effect of each Poké Ball        |
| `GET` · `POST /effects`                                        | The throw effects already seen            |
| `GET /reputation` · `/reputation/rewards`                      | The level and its rewards                 |
| `POST /reputation/rewards/{level}/claim` · `/choice`           | Claim a reward                            |

`GET /shiny-shop` answers `upgrades` (`id`, `group`, `price`, `available`), `owned` and `shinyTokens`. Buying
answers `owned` and `wallet`, 404 when there is no such upgrade, and 409 with the code `ALREADY_OWNED`, `NOT_AVAILABLE`
or `NOT_ENOUGH_TOKENS`.

Two upgrades only change how things look. `iridescent-style` lets `PATCH /trainer` take `theme: "iridescent"` and
`cardStyle: "iridescent"` (403 without it), and `sparkle-throw` lets `PUT /workshop/throws` take the effect
`sparkle-throw` (409 without it), which pays no bonus. Neither is sold in the shop.

Besides catching shinies and the reputation, shiny tokens come from these, which the server pays by itself:

- Once: each medal (1, or 2 in hard), being Champion (5 in each difficulty) and every 100 species in the Pokédex (3,
  up to 600). What an account had already earned is paid the next time its wallet or the shop is read.
- Every week, from Monday 00:00 in Spain: the first Random Tournament won (1) and three missions (1 each): catching
  30 wild Pokémon, winning 20 battles against trainers and hatching 3 eggs.

`GET /shiny-tokens` answers `missions` (`id`: `catch-wild`, `beat-trainers` or `hatch-eggs`; `progress`, `goal` and
`tokens`).

The upgrades bought change these answers (their extra fields are only there with the upgrade):

- **Farm:** `maxWorkers` grows, and `fasterPercent` and `autoHarvest` are told. With the automatic harvest the ready
  trees are collected whenever the farm, the Workshop or the bag are read or spent; there are no background jobs.
- **Mine:** `maxEnergy`, `refillSeconds` and the margin of hits of a new expedition change, and `expedition.detected`
  is a cell with a mineral under it.
- **Workshop:** `POST /workshop/craft` answers `free`, the crafts that spent nothing.
- **Releasing** (`DELETE /captures/copies/{id}`, `POST /captures/copies/release`) answers `recycled`: `materials`
  given and how many were `lost` for lack of room.
- **Prices:** `GET /prices` with a session answers `shopPercent` and `trainingPercent`, what the account pays of each
  price. Each unit is rounded once, halves up; the shop, the pickaxes and the training charge the same.

### Reputation multiplier

The reputation earned is multiplied by a streak: ×1.5 from 0, ×2 from 3, ×2.5 from 6, ×3 from 10 and ×4 from 20. It is
multiplied at the end and rounded up once, and what is answered is what is saved.

- Trainers of the zones use the battles won in a row against them, counting the one just won. Gym leaders, the league,
  the Torneo Random, friends and wild Pokémon that are knocked out use that streak without adding to it or ending it.
- A battle against a friend that the rival gives up, or does not come back to, is not multiplied.
- Captures use their own streak and the Arcade that of the game (an Arcade battle, the wins of its series). There the
  greater of the tier and of their own multiplier applies, never one times the other, up to ×5.
- What gives reputation answers `reputationBoost: {"multiplier": 20, "streak": 3, "tierUp": true}`, `multiplier` in
  tenths and `tierUp` only for the win or capture that reaches a tier: in the turn that ends a battle (inside `caught`
  for a capture), in the `gains` of a friend battle, in `POST /arcade/captures` and in
  `PUT /captures/encounter/{id}`. It is not there when nothing was multiplied.
- `GET /battles/zones` adds `reputationMultiplier` (that of the current streak), `reputationTiers`
  (`[{"from": 0, "multiplier": 15}, …]`) and `maxReputationMultiplier`.
- The reputation of the rewards in `GET /gyms` and `GET /tournament` is what a win would give now, already multiplied.

With some upgrades other answers say more. `PUT /battles/gentle-hit` takes `{"enabled": true}` and answers the same, or
409 with `NOT_OWNED`; a wild battle then answers `gentleHit`, and its wild Pokémon stays with 1 HP while it is on. A
`ball` event with `returned` says the ball that failed is back. With lasting berries, `GET /inventory` also answers
`activeBerries`, all those working. With eternal berries, a berry in the `berries` of a finished battle has `returned`.

### Global items

Exp. Share (`exp-share`), Lucky Egg (`lucky-egg`) and Amulet Coin (`amulet-coin`) are not held by a Pokémon: once owned
they count for the whole team while they are enabled, which they are from the start.

- `GET /global-items` answers `{"items":[{"id":"exp-share","owned":false,"enabled":false}, …]}` with the three of them.
- `PUT /global-items/{id}` with `{"enabled":false}` answers the same; `404` for any other id and `409` without the item.
- `GET /held-items` still lists Lucky Egg and Amulet Coin when owned, and `PUT /captures/copies/{id}/held-item` refuses
  them as it does an unknown item.
- `POST /workshop/craft` also crafts Exp. Share, once: its `ballId` is `exp-share`, and a second one is a `409`.
- A battle keeps those enabled when it started, in `globalItems` (in the `view` of a battle between friends).
  The experience of the whole team comes as `experience` events, the one out first.

### Camp and battle upgrades

- `GET /camp` answers `{"slots":3,"members":[{"place":1,"copyId":12}]}`; `slots` is 0 until the Camp is bought.
- `PUT /camp/{place}` with `{"copyId":12}` puts a Pokémon of the Boxes in that place and answers the same. `404` for an
  unknown place or copy, and `409` with `CAMP_CLOSED`, `PLACE_TAKEN`, `ALREADY_IN_CAMP`, `IN_TEAM` or
  `COPY_RESERVED`. `DELETE /camp/{place}` empties it. Joining the team, releasing or sending a copy takes it out.
- The turn that ends a battle, and the `gains` of a battle between friends, add `camp`: what those of the Camp got
  (`copyId`, `pokemonId`, `shiny`, `nickname`, `gained`, `fromLevel`, `level` and, if it evolved, `evolvedTo` and
  `shed`). Reserved copies get nothing.
- Exp. Share Plus, Early growth, Golden streak and Fame change the figures the routes already answer. With the
  Protected streak, the turn or `DELETE /battles/{id}` that loses against a trainer answers `streakProtected: true`
  when the streak has been kept.

### Rare Candy

The Rare Candy (`rare-candy`) raises a Pokémon one level. It is bought for 1,000 pokédollars (a cart line of kind
`item`, also in the admin prices), and given by the levels of reputation ending in 5 (1) and in 0 (3), each new medal
(2) and one daily gift in ten (`rarity` `special`).

- `GET /candies` answers
  `{"quantity":8,"battling":[12],"evolutions":[{"copyId":3,"level":16,"from":4,"pokemonId":5}]}`: `battling` are the
  copies in a battle, which take none, and `evolutions` what is still ahead of each copy, the whole chain.
- `POST /candies/use` with `{"copyId":3,"quantity":2}` answers the `pokemonId` it ends as, the `quantity` left and the
  `steps` of the way up, one for each evolution and one more for the levels after the last: `fromLevel`, `level`, `from`,
  `into` (null when it does not evolve), `shed` and the stats `before` and `after`. The new level starts with no
  experience. It evolves at most once at each level, as if the candies were given one by one, unless it holds an
  Everstone.
- `404` for a copy that is not the player's, `400` for a quantity out of 1 to 99 and `409` with a `code`:
  `COPY_WORKING`, `COPY_RESERVED`, `COPY_IN_BATTLE`, `MAX_LEVEL`, `LEVEL_LIMIT` or `NOT_ENOUGH_CANDIES`.

## Friends

| Endpoint                                                       | Description                         |
| -------------------------------------------------------------- | ----------------------------------- |
| `GET /friends` · `/friends/inbox`                              | Friends, and what is waiting        |
| `POST /friends/requests` · `/requests/{id}/accept` · `/reject` | Friend requests                     |
| `GET /friends/{id}/card` · `/friends/{id}/battles`             | A friend's card and past battles    |
| `DELETE /friends/{id}`                                         | Remove a friend                     |
| `/friends/groups` · `/friends/{id}/group`                      | Sort friends into groups            |
| `/friends/teams`                                               | Saved teams for even battles        |
| `POST /friends/{id}/trades` · `/gifts`                         | Offer a trade or send a gift        |
| `POST /friends/{id}/live-trades` · `/challenges`               | Invite to a live trade or battle    |
| `WebSocket /friends/live`                                      | The live trade or battle            |
| `GET /notices` · `/notices/stream`                             | Notices, also as server-sent events |
