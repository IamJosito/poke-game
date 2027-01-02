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

## Battles

| Endpoint                                          | Description                               |
| ------------------------------------------------- | ----------------------------------------- |
| `POST /battles`                                   | Start a battle, in any mode               |
| `GET /battles/current`                            | Go on with the one left halfway           |
| `POST /battles/{id}/turn`                         | Play a turn                               |
| `DELETE /battles/{id}`                            | Leave it                                  |
| `GET /battles/rare` · `POST /battles/rare/choice` | Choose a rare item won in battle          |
| `GET /battles/zones` · `POST /battles/zones/seen` | The battle zones and which are open       |
| `GET /gyms`                                       | Gym leaders, badges and rewards           |
| `POST` · `DELETE /gyms/league`                    | Enter or leave the Elite Four             |
| `GET` · `POST` · `DELETE /tournament`             | See, start or leave the random tournament |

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
| `GET /workshop` · `POST /workshop/craft`                       | The workshop and its recipes              |
| `POST /workshop/recipes/{id}/unlock`                           | Unlock a recipe                           |
| `GET` · `PUT /workshop/throws`                                 | The throw effect of each Poké Ball        |
| `GET` · `POST /effects`                                        | The throw effects already seen            |
| `GET /reputation` · `/reputation/rewards`                      | The level and its rewards                 |
| `POST /reputation/rewards/{level}/claim` · `/choice`           | Claim a reward                            |

`GET /shiny-shop` answers `upgrades` (`id`, `group`, `price`, `available`), `owned` and `shinyTokens`. Buying
answers `owned` and `wallet`, 404 when there is no such upgrade, and 409 with the code `ALREADY_OWNED`, `NOT_AVAILABLE`
or `NOT_ENOUGH_TOKENS`.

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
