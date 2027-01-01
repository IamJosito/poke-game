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
| `POST /shop/checkout` · `GET /shop/effects`                    | Buy a cart, and the throw effects on sale |
| `GET /inventory` · `/held-items`                               | What the player has                       |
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
