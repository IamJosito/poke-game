package dev.pokegame.gyms

import dev.pokegame.battle.BattleState
import dev.pokegame.battle.CHARMANDER
import dev.pokegame.battle.PIKACHU
import dev.pokegame.battle.RATTATA
import dev.pokegame.battle.Team
import dev.pokegame.battle.combatant
import dev.pokegame.battle.pokemon
import dev.pokegame.battle.withPlayer
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.support.TestClock
import dev.pokegame.support.copies
import dev.pokegame.support.describe
import dev.pokegame.support.giveCopies
import dev.pokegame.support.int
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.string
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject

private const val FIGHT = """{"type":"move","move":"swift"}"""
private const val NO_RUN = """409 {"error":"You are not in the league","code":"NO_RUN"}"""

/** One leader of each medal */
private val ONE_OF_EACH = listOf("brock", "misty", "whitney", "morty", "norman", "winona", "pryce", "clair")

class LeagueRoutesTest {
    private val clock = TestClock()

    @Test
    fun `it opens with the 8 medals, and tells the level and the rewards before that`() = withApi { database ->
        val ash = trainer(database, medals = 7)
        val closed = """409 {"error":"Win the 8 medals first","code":"LEAGUE_CLOSED"}"""

        assertEquals(
            """{"open":false,"requiredLevel":50,"beaten":0,"run":null,""" +
                """"firstReward":{"battles":[1500,2000,2500,3000],"money":15000,"reputation":450,"item":{"id":"choice-band","money":null}},""" +
                """"repeatReward":{"battles":[40,60,80,100],"money":400,"reputation":0,"item":null}}""",
            league(ash).toString(),
        )
        assertEquals(closed, enter(ash, ids(ash)).describe())
        assertEquals(NO_RUN, next(ash).describe())

        database.beat("clair")
        assertEquals("true", league(ash).string("open"))
        assertEquals(NO_RUN, next(ash).describe())
        assertEquals(NO_RUN, leave(ash).describe())
        assertEquals(HttpStatusCode.Created, enter(ash, ids(ash)).status)
        assertEquals(HttpStatusCode.Unauthorized, postJson("/api/gyms/league", """{"team":[1]}""").status)
        assertEquals(HttpStatusCode.Unauthorized, client.delete("/api/gyms/league").status)
    }

    @Test
    fun `the team is chosen by the rules of a leader and kept with the rivals drawn`() = withApi { database ->
        val ash = trainer(database)
        val team = ids(ash)
        val badTeam = """400 {"error":"Choose from 1 to 6 different Pokémon of yours","code":"BAD_TEAM"}"""
        for (wrong in listOf(emptyList(), listOf(team[0], team[0]), listOf(999_999L), (1L..7L).toList())) {
            assertEquals(badTeam, enter(ash, wrong).describe(), "$wrong")
        }
        assertEquals(badTeam, postJson("/api/gyms/league", "{}", ash).describe())
        assertEquals(badTeam, postJson("/api/gyms/league", "no", ash).describe())
        database.run("UPDATE pokemon_copies SET level = 49 WHERE id = ${team[1]}")
        assertEquals(
            """409 {"error":"A Pokémon does not reach the level needed","code":"LEVEL_TOO_LOW"}""",
            enter(ash, team).describe(),
        )
        database.run("UPDATE pokemon_copies SET level = 50, held_item = 'oran-berry'")
        assertEquals(
            """409 {"error":"Two Pokémon of the team cannot hold the same item","code":"ITEM_REPEATED"}""",
            enter(ash, team).describe(),
        )
        database.run("UPDATE pokemon_copies SET held_item = NULL")

        val chosen = listOf(team[2], team[0])
        val answer = enter(ash, chosen)
        assertEquals(HttpStatusCode.Created, answer.status)
        val run = answer.jsonObject()

        assertEquals(chosen, run.list("team").map { it.long("id") })
        assertEquals(listOf(false, false, false, false, true), run.list("rivals").map { it.string("champion").toBoolean() })
        assertEquals(5, run.list("rivals").map { it.string("id") }.toSet().size)
        assertEquals(0, run.int("wins"))
        assertEquals("false", run.string("battle"))
        assertEquals(JsonNull, run["blocked"])
        assertEquals(run, league(ash)["run"])
        assertEquals("""409 {"error":"You are already in the league","code":"LEAGUE_RUNNING"}""", enter(ash, chosen).describe())
        assertEquals(run, league(ash)["run"])
    }

    @Test
    fun `beating the five pays each one, and the team enters the Hall of Fame`() = withApi(clock) { database ->
        val ash = trainer(database)
        val team = ids(ash)
        database.run("UPDATE pokemon_copies SET nickname = 'Chispa', shiny = true WHERE id = ${team[0]}")
        val rivals = enter(ash, team).jsonObject()["rivals"]
        val before = money(database)
        var paid = 0

        for ((index, money) in listOf(1500, 2000, 2500, 3000).withIndex()) {
            val rival = (rivals as JsonArray)[index].jsonObject
            val battle = next(ash).jsonObject()
            assertEquals("league", battle.string("mode"))
            assertEquals("ELITE_FOUR", battle.string("trainer"))
            assertEquals("BOSS", battle.string("difficulty"))
            assertEquals("false", battle.string("canFlee"))
            assertEquals(
                """{"rival":"${rival.string("id")}","region":"${rival.string("region")}","type":${rival["type"]},""" +
                    """"number":${index + 1},"champion":false}""",
                battle["league"].toString(),
            )
            // With all of its HP again
            assertTrue(battle.members("player").all { it.int("hp") == it.int("maxHp") })
            database.almostWon()
            val won = turn(ash, battle).jsonObject()
            assertEquals(
                """{"won":true,"number":${index + 1},"firstWin":true,"reward":{"money":$money,"reputation":0,"item":null},""" +
                    """"champion":false,"hallOfFame":null,"nextRivals":null,"difficulty":"normal"}""",
                won["league"].toString(),
            )
            paid += money
            assertEquals(before + paid, money(database))
            assertEquals(index + 1, run(ash).int("wins"))
            assertEquals(rivals, run(ash)["rivals"])
        }

        val last = next(ash).jsonObject()
        assertEquals("CHAMPION", last.string("trainer"))
        assertEquals("true", last["league"]!!.jsonObject.string("champion"))
        database.almostWon()
        val end = turn(ash, last).jsonObject()
        val won = end["league"]!!.jsonObject

        assertEquals("""{"money":15000,"reputation":450,"item":{"id":"choice-band","money":null}}""", won["reward"].toString())
        assertEquals("true", won.string("champion"))
        assertEquals(before + paid + 15_000, money(database))
        val rewards = end.list("events").single { it.string("type") == "rewards" }
        assertEquals("""{"type":"rewards","reputation":450,"money":15000}""", rewards.toString())
        // 450 at once pass three levels, of 100, 110 and 120 points
        assertEquals("""{"level":4,"points":120,"next":130}""", end["reputation"].toString())
        assertEquals(listOf("choice-band"), database.strings("SELECT item_id FROM held_items"))
        assertFalse("rare" in end)

        val entry = won["hallOfFame"]!!.jsonObject
        val levels = database.strings("SELECT level FROM pokemon_copies ORDER BY id").map(String::toInt)
        assertEquals(clock.instant().toString(), entry.string("enteredAt"))
        assertEquals(rivals, entry["rivals"])
        val hall = entry.list("team")
        assertEquals("Chispa" to "true", hall[0].string("nickname") to hall[0].string("shiny"))
        assertFalse("nickname" in hall[1])
        assertEquals(levels, hall.map { it.int("level") })
        assertEquals(listOf(entry["team"].toString()), database.strings("SELECT team FROM hall_of_fame"))

        // What it was then stays, whatever comes of them
        database.run("DELETE FROM pokemon_copies")
        assertEquals(listOf(entry["team"].toString()), database.strings("SELECT team FROM hall_of_fame"))
        assertEquals(JsonNull, league(ash)["run"])
        assertEquals(1, league(ash).int("beaten"))
        assertEquals(NO_RUN, next(ash).describe())
        val card = client.get("/api/auth/me") { bearerAuth(ash) }.jsonObject()["hallOfFame"]
        assertEquals("""{"firstAt":"${clock.instant()}","times":1}""", card.toString())
    }

    @Test
    fun `the whole league can be repeated for less, with another entry each time`() = withApi { database ->
        val ash = trainer(database)
        val team = ids(ash)
        enter(ash, team)
        repeat(5) { win(ash, database) }
        val before = money(database)

        assertEquals(HttpStatusCode.Created, enter(ash, team).status)
        val paid = List(5) { win(ash, database)["reward"].toString() }

        assertEquals(
            listOf(40, 60, 80, 100, 400).map { """{"money":$it,"reputation":0,"item":null}""" },
            paid,
        )
        assertEquals(before + 680, money(database))
        assertEquals(2, league(ash).int("beaten"))
        assertEquals(2, client.get("/api/auth/me") { bearerAuth(ash) }.jsonObject()["hallOfFame"]!!.jsonObject.int("times"))
    }

    @Test
    fun `losing the third goes back to the first with another draw and the same team, and what was won is not paid again`() =
        withApi { database ->
            val ash = trainer(database, streak = 4)
            val team = ids(ash)
            val first = enter(ash, team).jsonObject()["rivals"]
            repeat(2) { win(ash, database) }
            val before = money(database)
            val battle = next(ash).jsonObject()
            database.almostLost()

            val lost = turn(ash, battle).jsonObject()["league"]!!.jsonObject

            assertEquals("false", lost.string("won"))
            assertEquals(3, lost.int("number"))
            assertEquals(listOf<Any?>(JsonNull, JsonNull), listOf(lost["reward"], lost["hallOfFame"]))
            assertNotEquals(first, lost["nextRivals"])
            val run = run(ash)
            assertEquals(lost["nextRivals"], run["rivals"])
            assertEquals(0, run.int("wins"))
            assertEquals(team, run.list("team").map { it.long("id") })
            assertEquals(before, money(database))
            assertEquals(listOf("4"), database.strings("SELECT battle_streak FROM reputation"))

            assertEquals(1, next(ash).jsonObject()["league"]!!.jsonObject.int("number"))
            database.almostWon()
            val again = turn(ash, current(ash).jsonObject()).jsonObject()["league"]!!.jsonObject
            assertEquals("false", again.string("firstWin"))
            assertEquals(before + 40, money(database))
        }

    @Test
    fun `giving up a battle is losing it, and leaving keeps nothing`() = withApi { database ->
        val ash = trainer(database)
        val rivals = enter(ash, ids(ash)).jsonObject()["rivals"]
        win(ash, database)
        val battle = next(ash).jsonObject()

        val given = client.delete("/api/battles/${battle.long("id")}") { bearerAuth(ash) }.jsonObject()["league"]!!.jsonObject

        assertEquals(2, given.int("number"))
        assertNotEquals(rivals, given["nextRivals"])
        assertEquals(given["nextRivals"], run(ash)["rivals"])
        assertEquals(0, run(ash).int("wins"))
        assertEquals(HttpStatusCode.NotFound, current(ash).status)

        next(ash)
        assertEquals("""200 {"berries":[]}""", leave(ash).describe())
        assertEquals(JsonNull, league(ash)["run"])
        assertEquals(HttpStatusCode.NotFound, current(ash).status)
        assertEquals(HttpStatusCode.Created, enter(ash, ids(ash).take(1)).status)
        assertEquals(1, run(ash).list("team").size)
        // Nor does it matter when the last battle is over
        win(ash, database)
        assertEquals(HttpStatusCode.OK, leave(ash).status)
        assertEquals(emptyList(), database.strings("SELECT id FROM battles"))
    }

    @Test
    fun `the battle halfway waits as it was, with those of a zone and of a leader`() = withApi { database ->
        val ash = trainer(database)
        val team = ids(ash)
        client.put("/api/captures/team") {
            bearerAuth(ash)
            contentType(ContentType.Application.Json)
            setBody("""{"copyIds":[${team[0]}]}""")
        }
        enter(ash, team)
        val battle = next(ash).jsonObject()
        assertEquals("true", run(ash).string("battle"))
        val zone = postJson("/api/battles", """{"mode":"story","zone":"pradera"}""", ash).jsonObject()
        val gym = postJson("/api/battles", """{"mode":"gym","leader":"brock","team":$team}""", ash).jsonObject()

        assertEquals(JsonObject(battle - "events"), current(ash).jsonObject())
        assertEquals(zone.long("id"), current(ash, "story").jsonObject().long("id"))
        assertEquals(gym.long("id"), current(ash, "gym").jsonObject().long("id"))

        // Asking for it again is no way out of it
        database.rig { state -> state.withPlayer { it.copy(hp = 7) } }
        val again = next(ash).jsonObject()
        assertEquals(battle.long("id"), again.long("id"))
        assertEquals(7, again.members("player").first().int("hp"))
        assertEquals("""400 {"error":"That action is not allowed","code":"INVALID_ACTION"}""", turn(ash, again, """{"type":"flee"}""").describe())
        assertEquals(
            """400 {"error":"There is no such zone in that mode","code":"NO_ZONE"}""",
            postJson("/api/battles", """{"mode":"league","zone":"pradera"}""", ash).describe(),
        )
    }

    @Test
    fun `what they win counts in the next battle, and the berry they ate is replaced`() = withApi { database ->
        val ash = trainer(database)
        val id = ids(ash).first()
        val almost = Pokedex.experienceToNext(CHARMANDER, 55, 0) - 1
        database.run("UPDATE pokemon_copies SET held_item = 'oran-berry', experience = $almost WHERE id = $id")
        database.run("INSERT INTO inventory_items (user_id, item_id, quantity) SELECT id, 'oran-berry', 2 FROM users")
        enter(ash, listOf(id))
        val battle = next(ash).jsonObject()
        val before = battle.members("player").single().int("level")
        // Hurt enough to eat it
        database.rig { state ->
            state.withPlayer { it.copy(hp = it.stats.hp / 2 + 1, stats = it.stats.copy(speed = 1)) }
                .copy(rival = Team(listOf(combatant(pokemon(RATTATA, 60, "tackle")).copy(hp = 1))))
        }
        turn(ash, battle)

        val next = next(ash).jsonObject().members("player").single()

        assertTrue(next.int("level") > before)
        assertEquals(next.int("maxHp"), next.int("hp"))
        assertEquals("oran-berry", next.string("heldItem"))
        assertEquals(listOf("1"), database.strings("SELECT quantity FROM inventory_items WHERE item_id = 'oran-berry'"))
    }

    @Test
    fun `with one that cannot fight the next battle does not start, until it can or the league is left`() = withApi { database ->
        val ash = trainer(database)
        val team = ids(ash)
        enter(ash, team)
        win(ash, database)

        postJson("/api/idle/farm/workers", """{"copyIds":[${team[0]}]}""", ash)
        assertEquals("COPY_WORKING", run(ash).string("blocked"))
        assertEquals("""409 {"error":"A Pokémon is on the farm or at the daycare","code":"COPY_WORKING"}""", next(ash).describe())
        client.delete("/api/idle/farm/workers/${team[0]}") { bearerAuth(ash) }
        assertEquals(JsonNull, run(ash)["blocked"])

        database.run(
            "INSERT INTO friend_battle_copies (copy_id, user_id, room, held_until) SELECT ${team[0]}, id, 'room', now() + interval '1 hour' FROM users",
        )
        assertEquals("COPY_RESERVED", run(ash).string("blocked"))
        database.run("DELETE FROM friend_battle_copies")

        val battle = next(ash).jsonObject()
        database.run("DELETE FROM pokemon_copies WHERE id = ${team[1]}")
        // The one halfway can be ended
        assertEquals(JsonNull, run(ash)["blocked"])
        database.almostWon()
        assertEquals(2, turn(ash, battle).jsonObject()["league"]!!.jsonObject.int("number"))
        assertEquals("COPY_GONE", run(ash).string("blocked"))
        assertEquals(2, run(ash).list("team").size)
        assertEquals(
            """409 {"error":"A Pokémon of the team is no longer yours","code":"COPY_GONE"}""",
            next(ash).describe(),
        )
        assertEquals(HttpStatusCode.OK, leave(ash).status)
        assertEquals(HttpStatusCode.Created, enter(ash, ids(ash)).status)
    }

    @Test
    fun `several requests at once enter once, start one battle and pay once`() = withApi { database ->
        val ash = trainer(database)
        val team = ids(ash)
        suspend fun fourTimes(request: suspend () -> HttpResponse) =
            coroutineScope { List(4) { async { request() } }.awaitAll() }

        val entered = fourTimes { enter(ash, team) }.map { it.status }
        assertEquals(1, entered.count { it == HttpStatusCode.Created })
        assertEquals(3, entered.count { it == HttpStatusCode.Conflict })
        assertEquals(1, database.strings("SELECT wins FROM league_runs").size)

        repeat(4) { win(ash, database) }
        val battles = fourTimes { next(ash) }.map { it.jsonObject() }
        assertEquals(1, battles.map { it.long("id") }.toSet().size)
        database.almostWon()
        val before = money(database)

        val ended = fourTimes { turn(ash, battles.first()) }.map { it.status }

        assertEquals(1, ended.count { it == HttpStatusCode.OK })
        assertEquals(before + 15_000, money(database))
        assertEquals(1, database.strings("SELECT id FROM hall_of_fame").size)
    }

    @Test
    fun `an item already owned is paid instead`() = withApi { database ->
        val ash = trainer(database)
        database.run("INSERT INTO held_items (user_id, item_id) SELECT id, 'choice-band' FROM users")
        enter(ash, ids(ash))
        repeat(4) { win(ash, database) }
        val before = money(database)

        assertEquals(
            """{"money":15000,"reputation":450,"item":{"id":"choice-band","money":10000}}""",
            win(ash, database)["reward"].toString(),
        )
        assertEquals(before + 25_000, money(database))
    }

    /** An account with three Pokémon in its Boxes, those medals and that streak */
    private suspend fun ApplicationTestBuilder.trainer(database: DataSource, medals: Int = 8, streak: Int = 0): String {
        val token = registerAndGetToken("ash")
        giveCopies(token, listOf(CHARMANDER, 1, PIKACHU))
        database.run("UPDATE pokemon_copies SET level = 55, experience = 0, moves = 'swift'")
        database.run("INSERT INTO reputation (user_id, level, battle_streak) SELECT id, 1, $streak FROM users")
        ONE_OF_EACH.take(medals).forEach { database.beat(it) }
        return token
    }

    private suspend fun ApplicationTestBuilder.ids(token: String) =
        client.get("/api/captures/copies") { bearerAuth(token) }.jsonObject().copies().map { it.long("id") }.sorted()

    private suspend fun ApplicationTestBuilder.league(token: String) =
        client.get("/api/gyms") { bearerAuth(token) }.jsonObject()["normal"]!!.jsonObject["league"]!!.jsonObject

    private suspend fun ApplicationTestBuilder.run(token: String) = league(token)["run"]!!.jsonObject

    private suspend fun ApplicationTestBuilder.enter(token: String, team: List<Long>) =
        postJson("/api/gyms/league", """{"team":$team}""", token)

    private suspend fun ApplicationTestBuilder.leave(token: String) =
        client.delete("/api/gyms/league") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.next(token: String) =
        postJson("/api/battles", """{"mode":"league"}""", token)

    private suspend fun ApplicationTestBuilder.current(token: String, mode: String = "league") =
        client.get("/api/battles/current?mode=$mode") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.turn(token: String, battle: JsonObject, action: String = FIGHT): HttpResponse =
        postJson("/api/battles/${battle.long("id")}/turn", """{"version":${battle.int("version")},"action":$action}""", token)

    /** Wins the next battle and answers how it left the league */
    private suspend fun ApplicationTestBuilder.win(token: String, database: DataSource): JsonObject {
        val battle = next(token).jsonObject()
        database.almostWon()
        return turn(token, battle).jsonObject()["league"]!!.jsonObject
    }

    private fun JsonObject.list(field: String) = (this[field] as JsonArray).map { it.jsonObject }

    private fun JsonObject.members(side: String) = this[side]!!.jsonObject.list("members")

    private fun money(database: DataSource) =
        database.strings("SELECT coalesce(sum(pokedollars), 0) FROM wallets").single().toLong()

    private fun DataSource.beat(leader: String) =
        run("INSERT INTO gym_wins (user_id, difficulty, leader, won_at) SELECT id, 'normal', '$leader', now() FROM users")

    private fun DataSource.run(sql: String) {
        connection.use { connection -> connection.createStatement().use { it.execute(sql) } }
    }

    private fun DataSource.strings(sql: String): List<String> = connection.use { connection ->
        connection.createStatement().use { statement ->
            statement.executeQuery(sql).use { buildList { while (it.next()) add(it.getString(1)) } }
        }
    }

    /** The rival has only a Rattata about to faint left */
    private fun DataSource.almostWon() = rig { state ->
        state.withPlayer { it.copy(stats = it.stats.copy(speed = 999)) }
            .copy(rival = Team(listOf(combatant(pokemon(RATTATA, 40, "splash")).copy(hp = 1))))
    }

    /** The player has only one left, about to faint and slower */
    private fun DataSource.almostLost() = rig { state ->
        val last = state.player.current.let { it.copy(hp = 1, stats = it.stats.copy(speed = 1)) }
        state.copy(
            player = state.player.copy(members = state.player.members.mapIndexed { i, it -> if (i == state.player.active) last else it.copy(hp = 0) }),
            rival = Team(listOf(combatant(pokemon(RATTATA, 40, "swift")))),
        )
    }

    private fun DataSource.rig(change: (BattleState) -> BattleState) {
        val saved = strings("SELECT state FROM battles WHERE mode = 'league'").single()
        connection.use { connection ->
            connection.prepareStatement("UPDATE battles SET state = ? WHERE mode = 'league'").use {
                it.setString(1, Json.encodeToString(change(Json.decodeFromString<BattleState>(saved))))
                it.executeUpdate()
            }
        }
    }
}
