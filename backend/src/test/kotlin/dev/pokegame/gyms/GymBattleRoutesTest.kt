package dev.pokegame.gyms

import dev.pokegame.battle.BattleState
import dev.pokegame.battle.CHARMANDER
import dev.pokegame.battle.PIKACHU
import dev.pokegame.battle.RATTATA
import dev.pokegame.battle.Team
import dev.pokegame.battle.combatant
import dev.pokegame.battle.pokemon
import dev.pokegame.battle.withPlayer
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
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

private const val FIGHT = """{"type":"move","move":"swift"}"""

class GymBattleRoutesTest {
    private val closed = """409 {"error":"Beat a leader of the medal before first","code":"MEDAL_CLOSED"}"""
    private val badTeam = """400 {"error":"Choose from 1 to 6 different Pokémon of yours","code":"BAD_TEAM"}"""

    @Test
    fun `the list tells every leader, but not who is in their team, and only to an account`() = withApi { database ->
        val ash = trainer(database)

        val league = gyms(ash)

        assertEquals("[]", league["medals"].toString())
        val tiers = league.tiers()
        assertEquals((1..8).toList(), tiers.map { it.int("medal") })
        assertEquals(listOf(true) + List(7) { false }, tiers.map { it.string("open").toBoolean() })
        assertTrue(tiers.none { it.string("won").toBoolean() })
        assertEquals(List(8) { 5 }, tiers.map { it.leaders().size })
        assertEquals(
            """{"id":"brock","type":"rock","region":"kanto","minLevel":11,"maxLevel":14,"requiredLevel":11,"teamSize":6,""" +
                """"beaten":false,"firstReward":{"money":1000,"reputation":60,"item":{"id":"rock-gem","money":null}},""" +
                """"repeatReward":{"money":22,"reputation":0,"item":null}}""",
            tiers.first().leaders()[2].toString(),
        )
        assertEquals(HttpStatusCode.Unauthorized, client.get("/api/gyms").status)
    }

    @Test
    fun `beating Brock gives the first medal and the big prize, and repeating it only some money`() = withApi { database ->
        val ash = trainer(database)
        val team = ids(ash)
        assertEquals(closed, start(ash, "misty", team).describe())

        val battle = start(ash, "brock", team).jsonObject()
        assertEquals("gym", battle.string("mode"))
        assertEquals("brock", battle.string("leader"))
        assertEquals(1, battle.int("medal"))
        assertEquals("BOSS", battle.string("difficulty"))
        assertEquals("GYM_LEADER", battle.string("trainer"))
        assertEquals("false", battle.string("canFlee"))
        assertEquals(listOf(11, 11, 12, 12, 13, 14), battle.members("rival").map { it.int("level") })
        database.almostWon()
        val before = money(database)
        val won = turn(ash, battle).jsonObject()

        assertEquals("WON", won["battle"]!!.jsonObject.string("outcome"))
        assertEquals("brock", won["battle"]!!.jsonObject.string("leader"))
        assertEquals(
            """{"firstWin":true,"medal":1,"opened":2,"reward":{"money":1000,"reputation":60,""" +
                """"item":{"id":"rock-gem","money":null}},"allMedals":false,"difficulty":"normal"}""",
            won["gym"].toString(),
        )
        assertEquals("""{"type":"rewards","reputation":60,"money":1000}""", won.rewards().toString())
        assertFalse("rare" in won)
        assertEquals(before + 1000, money(database))
        assertEquals(60, won["reputation"]!!.jsonObject.int("points"))
        assertEquals(listOf("rock-gem"), database.strings("SELECT item_id FROM held_items"))
        assertEquals("2", candies(database))
        val league = gyms(ash)
        assertEquals("[1]", league["medals"].toString())
        assertEquals(listOf(true, true, false), league.tiers().take(3).map { it.string("open").toBoolean() })
        assertEquals(listOf("brock"), league.tiers().flatMap { it.leaders() }.filter { it.string("beaten").toBoolean() }.map { it.string("id") })

        val again = start(ash, "brock", team).jsonObject()
        database.almostWon()
        val repeated = turn(ash, again).jsonObject()

        assertEquals(
            """{"firstWin":false,"medal":null,"opened":null,"reward":{"money":22,"reputation":0,"item":null},"allMedals":false,"difficulty":"normal"}""",
            repeated["gym"].toString(),
        )
        assertEquals(before + 1022, money(database))
        // The medal is won once, and so are its candies
        assertEquals("2", candies(database))
        assertEquals(60, repeated["reputation"]!!.jsonObject.int("points"))
        database.run("UPDATE pokemon_copies SET level = 20")
        assertEquals(HttpStatusCode.Created, start(ash, "misty", team).status)
    }

    @Test
    fun `another leader of a medal already won pays its first win but gives no other medal`() = withApi { database ->
        val ash = trainer(database)
        database.beat("brock")
        database.run("INSERT INTO held_items (user_id, item_id) SELECT id, 'steel-gem' FROM users")

        val won = win(ash, database, "roxanne")

        // The item was already owned, so half of what it costs is paid
        assertEquals(
            """{"firstWin":true,"medal":null,"opened":null,"reward":{"money":1000,"reputation":60,""" +
                """"item":{"id":"steel-gem","money":1500}},"allMedals":false,"difficulty":"normal"}""",
            won["gym"].toString(),
        )
        assertEquals("[1]", gyms(ash)["medals"].toString())
        assertEquals("0", candies(database))
    }

    @Test
    fun `the eighth medal completes them and opens no other one`() = withApi { database ->
        val ash = trainer(database, level = 60)
        for (leader in listOf("brock", "misty", "whitney", "morty", "norman", "winona", "pryce")) database.beat(leader)

        val first = win(ash, database, "clair")["gym"]!!.jsonObject
        assertEquals(8, first.int("medal"))
        assertEquals(JsonNull, first["opened"])
        assertEquals("true", first.string("allMedals"))
        assertEquals("[1,2,3,4,5,6,7,8]", gyms(ash)["medals"].toString())

        val second = win(ash, database, "marlon")["gym"]!!.jsonObject
        assertEquals("true", second.string("firstWin"))
        assertEquals("false", second.string("allMedals"))
    }

    @Test
    fun `a win is multiplied by the streak against trainers, which it neither adds to nor ends, and passes several levels`() =
        withApi { database ->
            val ash = trainer(database, streak = 10)
            // What the list tells is what the win gives
            assertEquals(120, gyms(ash).tiers().first().leaders()[2]["firstReward"]!!.jsonObject.int("reputation"))
            database.run("UPDATE reputation SET points = 99")

            val won = win(ash, database, "brock")

            assertEquals(120, won["gym"]!!.jsonObject["reward"]!!.jsonObject.int("reputation"))
            assertEquals(120, won.rewards().int("reputation"))
            assertEquals("""{"multiplier":30,"streak":10,"tierUp":false}""", won["reputationBoost"].toString())
            // 99 and 120 are the 100 of the level 1, the 110 of the 2 and 9 more
            assertEquals("""{"level":3,"points":9,"next":120}""", won["reputation"].toString())
            assertEquals(listOf("10"), database.strings("SELECT battle_streak FROM reputation"))
        }

    @Test
    fun `at the last level a win keeps nothing`() = withApi { database ->
        val ash = trainer(database, streak = 20)
        database.run("UPDATE reputation SET level = 100")

        val won = win(ash, database, "brock")

        assertEquals(160, won.rewards().int("reputation"))
        assertEquals("""{"level":100,"points":0,"next":0}""", won["reputation"].toString())
    }

    @Test
    fun `two requests with the last turn pay once`() = withApi { database ->
        val ash = trainer(database)
        val battle = start(ash, "brock", ids(ash)).jsonObject()
        database.almostWon()
        val before = money(database)

        val answers = coroutineScope { List(4) { async { turn(ash, battle).status } }.awaitAll() }

        assertEquals(1, answers.count { it == HttpStatusCode.OK })
        assertEquals(3, answers.count { it == HttpStatusCode.Conflict })
        assertEquals(before + 1000, money(database))
        assertEquals(1, database.strings("SELECT leader FROM gym_wins").size)
    }

    @Test
    fun `one of the Boxes can go, in the order chosen, wins experience and stays there`() = withApi { database ->
        val ash = trainer(database)
        val (first, second) = ids(ash)
        val boxed = database.strings("SELECT id FROM pokemon_copies WHERE team_slot IS NULL").single().toLong()
        val team = database.strings("SELECT id FROM pokemon_copies WHERE team_slot IS NOT NULL ORDER BY team_slot")
        database.run("UPDATE pokemon_copies SET held_item = 'sitrus-berry' WHERE id = $boxed")
        val place = place(database, boxed)

        val battle = start(ash, "brock", listOf(boxed, second, first)).jsonObject()
        assertEquals(listOf(PIKACHU, 1, CHARMANDER), battle.members("player").map { it.int("pokemonId") })
        database.almostWon()
        turn(ash, battle)

        assertEquals(place, place(database, boxed))
        assertTrue(database.strings("SELECT level * 100000 + experience FROM pokemon_copies WHERE id = $boxed").single().toInt() > 1_500_000)
        assertEquals(listOf("1500000"), database.strings("SELECT level * 100000 + experience FROM pokemon_copies WHERE id = $second"))
        assertEquals(team, database.strings("SELECT id FROM pokemon_copies WHERE team_slot IS NOT NULL ORDER BY team_slot"))
    }

    @Test
    fun `one that is no longer of the user when it ends keeps nothing, and the rest goes on`() = withApi { database ->
        val ash = trainer(database)
        val boxed = database.strings("SELECT id FROM pokemon_copies WHERE team_slot IS NULL").single().toLong()
        val battle = start(ash, "brock", listOf(boxed)).jsonObject()
        database.almostWon()
        database.run("DELETE FROM pokemon_copies WHERE id = $boxed")

        val won = turn(ash, battle).jsonObject()

        assertEquals(1, won["gym"]!!.jsonObject.int("medal"))
        assertEquals(emptyList(), database.strings("SELECT id FROM pokemon_copies WHERE id = $boxed"))
    }

    @Test
    fun `the team has from 1 to 6 different Pokemon of the user, all of them at the level or above`() = withApi { database ->
        val ash = trainer(database)
        val team = ids(ash)
        registerAndGetToken("misty").let { giveCopies(it, listOf(7)) }
        val other = database.strings("SELECT max(id) FROM pokemon_copies").single().toLong()

        assertEquals("""400 {"error":"There is no such leader","code":"NO_LEADER"}""", start(ash, "oak", team).describe())
        assertEquals(
            """400 {"error":"There is no such leader","code":"NO_LEADER"}""",
            postJson("/api/battles", """{"mode":"gym"}""", ash).describe(),
        )
        for (wrong in listOf(emptyList(), listOf(team[0], team[0]), listOf(team[0], other), listOf(999_999L), (1L..7L).toList())) {
            assertEquals(badTeam, start(ash, "brock", wrong).describe(), "$wrong")
        }
        assertEquals(badTeam, postJson("/api/battles", """{"mode":"gym","leader":"brock"}""", ash).describe())
        assertEquals(
            """400 {"error":"There is no such zone in that mode","code":"NO_ZONE"}""",
            postJson("/api/battles", """{"mode":"gym","leader":"brock","zone":"pradera","team":$team}""", ash).describe(),
        )

        val low = """409 {"error":"A Pokémon does not reach the level needed","code":"LEVEL_TOO_LOW"}"""
        database.run("UPDATE pokemon_copies SET level = 10 WHERE id = ${team[1]}")
        assertEquals(low, start(ash, "brock", team).describe())
        assertEquals(HttpStatusCode.NotFound, current(ash, "gym").status)
        database.run("UPDATE pokemon_copies SET level = 11 WHERE id = ${team[1]}")
        assertEquals(HttpStatusCode.Created, start(ash, "brock", team).status)
    }

    @Test
    fun `who could not join the team cannot go from the Boxes either`() = withApi { database ->
        val ash = trainer(database)
        val boxed = database.strings("SELECT id FROM pokemon_copies WHERE team_slot IS NULL").single().toLong()
        database.run("UPDATE pokemon_copies SET held_item = 'oran-berry'")
        assertEquals(
            """409 {"error":"Two Pokémon of the team cannot hold the same item","code":"ITEM_REPEATED"}""",
            start(ash, "brock", ids(ash)).describe(),
        )

        postJson("/api/idle/farm/workers", """{"copyIds":[$boxed]}""", ash)
        assertEquals(
            """409 {"error":"A Pokémon is on the farm or at the daycare","code":"COPY_WORKING"}""",
            start(ash, "brock", listOf(boxed)).describe(),
        )

        client.delete("/api/idle/farm/workers/$boxed") { bearerAuth(ash) }
        database.run(
            "INSERT INTO friend_battle_copies (copy_id, user_id, room, held_until) SELECT $boxed, id, 'room', now() + interval '1 hour' FROM users",
        )
        assertEquals(
            """409 {"error":"That Pokémon waits for the answer of a friend or fights one","code":"COPY_RESERVED"}""",
            start(ash, "brock", listOf(boxed)).describe(),
        )
    }

    @Test
    fun `losing takes nothing away nor touches the streak, and neither does giving up`() = withApi { database ->
        val ash = trainer(database, streak = 4)
        val before = money(database)
        val battle = start(ash, "brock", ids(ash)).jsonObject()
        assertEquals(0, battle.int("streak"))
        database.almostLost()

        val lost = turn(ash, battle).jsonObject()

        assertEquals("LOST", lost["battle"]!!.jsonObject.string("outcome"))
        assertFalse("gym" in lost)
        assertEquals("[]", gyms(ash)["medals"].toString())
        assertEquals(before, money(database))
        assertEquals(listOf("4"), database.strings("SELECT battle_streak FROM reputation"))

        val other = start(ash, "brock", ids(ash)).jsonObject()
        assertEquals(HttpStatusCode.OK, client.delete("/api/battles/${other.long("id")}") { bearerAuth(ash) }.status)
        assertEquals(HttpStatusCode.NotFound, current(ash, "gym").status)
        assertEquals(listOf("4"), database.strings("SELECT battle_streak FROM reputation"))

        database.run("UPDATE reputation SET battle_streak = 7")
        win(ash, database, "brock")
        assertEquals(listOf("7"), database.strings("SELECT battle_streak FROM reputation"))
    }

    @Test
    fun `the battle of a gym and the one of a zone wait at the same time`() = withApi { database ->
        val ash = trainer(database, streak = 3)
        val zone = postJson("/api/battles", """{"mode":"story","zone":"pradera"}""", ash).jsonObject()

        val gym = start(ash, "brock", ids(ash)).jsonObject()

        assertEquals(JsonObject(zone - "events"), current(ash, "story").jsonObject())
        assertEquals(JsonObject(gym - "events"), current(ash, "gym").jsonObject())
        assertEquals(listOf("3"), database.strings("SELECT battle_streak FROM reputation"))
        assertEquals("""400 {"error":"That action is not allowed","code":"INVALID_ACTION"}""", turn(ash, gym, """{"type":"flee"}""").describe())

        // Each one is only replaced by another of its own
        postJson("/api/battles", """{"mode":"wild","zone":"pradera"}""", ash)
        assertEquals(gym.long("id"), current(ash, "gym").jsonObject().long("id"))
        assertEquals(HttpStatusCode.NotFound, current(ash, "story").status)
        val next = start(ash, "roark", ids(ash)).jsonObject()
        assertEquals("roark", current(ash, "gym").jsonObject().string("leader"))
        assertEquals(HttpStatusCode.OK, current(ash, "wild").status)
        assertEquals(HttpStatusCode.NotFound, turn(ash, gym).status)
        assertEquals(HttpStatusCode.OK, turn(ash, next).status)
    }

    @Test
    fun `a berry eaten in a battle that is left for another one is replaced first`() = withApi { database ->
        val ash = trainer(database)
        val id = ids(ash).first()
        database.run("UPDATE pokemon_copies SET held_item = 'oran-berry' WHERE id = $id")
        database.run("INSERT INTO inventory_items (user_id, item_id, quantity) SELECT id, 'oran-berry', 2 FROM users")
        val battle = start(ash, "brock", listOf(id)).jsonObject()
        // Any hit leaves it with half its HP or less
        database.rig { state ->
            val rattata = combatant(pokemon(RATTATA, 5, "tackle"))
            state.withPlayer { it.copy(hp = it.stats.hp / 2 + 1) }
                .copy(rival = Team(listOf(rattata.copy(hp = 999, stats = rattata.stats.copy(hp = 999)))))
        }
        turn(ash, battle)
        assertEquals(emptyList(), database.strings("SELECT held_item FROM pokemon_copies WHERE held_item IS NOT NULL"))

        val next = start(ash, "brock", listOf(id)).jsonObject()

        assertEquals("oran-berry", next.members("player").single().string("heldItem"))
        assertEquals(listOf("oran-berry"), database.strings("SELECT held_item FROM pokemon_copies WHERE id = $id"))
        assertEquals(listOf("1"), database.strings("SELECT quantity FROM inventory_items WHERE item_id = 'oran-berry'"))
    }

    /** An account with a Charmander and a Bulbasaur as its team and a Pikachu in the Boxes, all of that level */
    private suspend fun ApplicationTestBuilder.trainer(database: DataSource, level: Int = 15, streak: Int = 0): String {
        val token = registerAndGetToken("ash")
        giveCopies(token, listOf(CHARMANDER, 1, PIKACHU))
        database.run("UPDATE pokemon_copies SET level = $level, experience = 0, moves = 'swift'")
        database.run("INSERT INTO reputation (user_id, level, battle_streak) SELECT id, 1, $streak FROM users")
        client.put("/api/captures/team") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"copyIds":${ids(token).take(2)}}""")
        }
        return token
    }

    private suspend fun ApplicationTestBuilder.ids(token: String) =
        client.get("/api/captures/copies") { bearerAuth(token) }.jsonObject().copies().map { it.long("id") }

    private suspend fun ApplicationTestBuilder.start(token: String, leader: String, team: List<Long>) =
        postJson("/api/battles", """{"mode":"gym","leader":"$leader","team":$team}""", token)

    private suspend fun ApplicationTestBuilder.current(token: String, mode: String) =
        client.get("/api/battles/current?mode=$mode") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.turn(token: String, battle: JsonObject, action: String = FIGHT): HttpResponse =
        postJson("/api/battles/${battle.long("id")}/turn", """{"version":${battle.int("version")},"action":$action}""", token)

    private suspend fun ApplicationTestBuilder.win(token: String, database: DataSource, leader: String): JsonObject {
        val battle = start(token, leader, ids(token).take(1)).jsonObject()
        database.almostWon()
        return turn(token, battle).jsonObject()
    }

    private suspend fun ApplicationTestBuilder.gyms(token: String) =
        client.get("/api/gyms") { bearerAuth(token) }.jsonObject()["normal"]!!.jsonObject

    private fun JsonObject.tiers() = (this["tiers"] as JsonArray).map { it.jsonObject }

    private fun JsonObject.leaders() = (this["leaders"] as JsonArray).map { it.jsonObject }

    private fun JsonObject.members(side: String) = (this[side]!!.jsonObject["members"] as JsonArray).map { it.jsonObject }

    private fun JsonObject.rewards() = (this["events"] as JsonArray).map { it.jsonObject }.single { it.string("type") == "rewards" }

    private fun candies(database: DataSource) = database.strings(
        "SELECT coalesce(sum(quantity), 0) FROM inventory_items WHERE item_id = 'rare-candy'",
    ).single()

    private fun money(database: DataSource) =
        database.strings("SELECT coalesce(sum(pokedollars), 0) FROM wallets").single().toLong()

    private fun place(database: DataSource, id: Long) =
        database.strings("SELECT concat(team_slot, '-', box_number, '-', box_slot) FROM pokemon_copies WHERE id = $id")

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

    /** The leader has only a Rattata about to faint left */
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
        val saved = strings("SELECT state FROM battles WHERE mode = 'gym'").single()
        connection.use { connection ->
            connection.prepareStatement("UPDATE battles SET state = ? WHERE mode = 'gym'").use {
                it.setString(1, Json.encodeToString(change(Json.decodeFromString<BattleState>(saved))))
                it.executeUpdate()
            }
        }
    }
}
