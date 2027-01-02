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

| Endpoint                                                       | Description                    |
| -------------------------------------------------------------- | ------------------------------ |
| `POST /arcade/games` · `/captures` · `/escapes` · `/finish`    | Play an arcade game            |
| `GET /arcade/ranking`                                          | The best players of a minigame |
| `GET /idle/farm` · `POST /idle/farm/collect`                   | The apricorn farm              |
| `POST /idle/farm/trees/{slot}/collect`                         | Collect one tree               |
| `POST /idle/farm/workers` · `DELETE /idle/farm/workers/{id}`   | Which Pokémon work in the farm |
| `GET /idle/mine`                                               | The mine                       |
| `POST` · `DELETE /idle/mine/expedition` · `POST …/hits`        | Dig in the mine                |
| `PUT /idle/mine/pickaxe` · `POST /idle/mine/pickaxes/{id}/buy` | Choose or buy a pickaxe        |

## Money, items and rewards

| Endpoint                                                       | Description                               |
| -------------------------------------------------------------- | ----------------------------------------- |
| `GET /wallet` · `/prices`                                      | The player's money and the shop's prices  |
| `GET /daily-gift` · `POST /daily-gift/claim`                   | The free item of each day, in Spain time  |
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
