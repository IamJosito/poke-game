package dev.pokegame.tournament

import dev.pokegame.battle.BattleState
import dev.pokegame.battle.CHARMANDER
import dev.pokegame.battle.PIKACHU
import dev.pokegame.battle.RATTATA
import dev.pokegame.battle.Team
import dev.pokegame.battle.combatant
import dev.pokegame.battle.pokemon
import dev.pokegame.battle.withPlayer
import dev.pokegame.items.HeldItemCatalog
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
private const val NO_TOURNAMENT = """409 {"error":"You are not in a tournament","code":"NO_TOURNAMENT"}"""
private const val RUNNING = """409 {"error":"You are already in a tournament","code":"TOURNAMENT_RUNNING"}"""

/** One leader of each medal */
private val ONE_OF_EACH = listOf("brock", "misty", "whitney", "morty", "norman", "winona", "pryce", "clair")

/** Everything a tournament must leave as it was */
private val UNTOUCHED = listOf(
    "SELECT string_agg(c::text, ';' ORDER BY id) FROM pokemon_copies c",
    "SELECT string_agg(i::text, ';' ORDER BY item_id) FROM inventory_items i",
    "SELECT battle_streak FROM reputation",
)

class TournamentRoutesTest {
    @Test
    fun `it opens with the 8 medals, and tells the rewards before that`() = withApi { database ->
        val ash = trainer(database, medals = 7)
        val closed = """409 {"error":"Win the 8 medals first","code":"TOURNAMENT_CLOSED"}"""
        val rewards = """"rewards":{"rounds":[100,140,190],"win":{"money":370,"reputation":225,"item":{"id":null,"money":null}}}"""

        assertEquals("""200 {"open":false,"medals":7,$rewards,"run":null}""", get(ash).describe())
        assertEquals(closed, enter(ash).describe())
        assertEquals(NO_TOURNAMENT, next(ash).describe())
        assertEquals(NO_TOURNAMENT, leave(ash).describe())
        for (answer in listOf(client.get("/api/tournament"), postJson("/api/tournament", ""), client.delete("/api/tournament"))) {
            assertEquals(HttpStatusCode.Unauthorized, answer.status)
        }

        database.beat("clair")
        assertEquals("""200 {"open":true,"medals":8,$rewards,"run":null}""", get(ash).describe())
        val answer = enter(ash)
        assertEquals(HttpStatusCode.Created, answer.status)
        val run = answer.jsonObject()
        assertEquals(run, run(ash))
        assertEquals(RUNNING, enter(ash).describe())
        assertEquals(run, run(ash))

        assertEquals(listOf(1, 1, 0), listOf("round", "rival", "earned").map(run::int))
        assertEquals("false", run.string("battle"))
        val entrants = run.list("entrants")
        assertEquals("""{"index":0,"name":"ash","category":null,"woman":false,"player":true,"out":false}""", entrants[0].toString())
        assertEquals((0..15).toList(), entrants.map { it.int("index") })
        assertEquals(listOf(8, 4, 2, 1), (run["bracket"] as JsonArray).map { (it as JsonArray).size })
        val team = run.list("team")
        assertEquals(6, team.size)
        assertTrue(team.all { it.int("level") == 50 && it.int("hp") == it.int("maxHp") && "heldItem" in it && it.list("moves").size == 4 })
    }

    @Test
    fun `the four rounds pay each one, and the last one a rare item, with nothing else touched`() = withApi { database ->
        val ash = trainer(database, streak = 4)
        val before = UNTOUCHED.map { database.strings(it) }
        val pokedex = client.get("/api/captures") { bearerAuth(ash) }.describe()
        val start = money(database)
        val team = enter(ash).jsonObject()["team"]
        var earned = 0

        for ((index, money) in listOf(100, 140, 190).withIndex()) {
            val round = index + 1
            val run = run(ash)
            assertEquals(round, run.int("round"))
            assertEquals(team, run["team"])
            val rival = run.list("entrants")[run.int("rival")]
            val battle = next(ash).jsonObject()
            assertEquals("tournament", battle.string("mode"))
            assertEquals("VERY_HARD", battle.string("difficulty"))
            assertEquals("false", battle.string("canFlee"))
            assertEquals(rival.string("category"), battle.string("trainer"))
            assertEquals(
                """{"round":$round,"rival":{"index":${rival.int("index")},"name":"${rival.string("name")}",""" +
                    """"category":"${rival.string("category")}","woman":${rival.string("woman")}}}""",
                battle["tournament"].toString(),
            )
            assertTrue(battle.members("player").all { it.int("hp") == it.int("maxHp") })
            database.almostWon()
            val turn = turn(ash, battle).jsonObject()
            val end = turn["tournament"]!!.jsonObject
            earned += money
            assertEquals(
                """{"won":true,"round":$round,"champion":false,"money":$money,"earned":$earned,"item":null}""",
                JsonObject(end - "bracket").toString(),
            )
            assertEquals(end["bracket"], run(ash)["bracket"])
            assertEquals("""{"type":"rewards","reputation":0,"money":$money}""", turn.list("events").single { it.string("type") == "rewards" }.toString())
            assertFalse(turn.list("events").any { it.string("type") == "experience" })
            assertEquals("[]", turn["berries"].toString())
            assertFalse("rare" in turn)
            assertEquals(start + earned, money(database))
            assertEquals(earned, run(ash).int("earned"))
            assertEquals(16 shr round, run(ash).list("entrants").count { it.string("out") == "false" })
        }

        val last = next(ash).jsonObject()
        assertEquals("BOSS", last.string("difficulty"))
        database.almostWon()
        val turn = turn(ash, last).jsonObject()
        val end = turn["tournament"]!!.jsonObject
        val item = end["item"]!!.jsonObject

        assertEquals("true", end.string("champion"))
        assertEquals(370 to 800, end.int("money") to end.int("earned"))
        assertTrue(item.string("id") in HeldItemCatalog.RARE_IDS)
        assertEquals(JsonNull, item["money"])
        assertEquals(listOf(item.string("id")), database.strings("SELECT item_id FROM held_items"))
        // 150 by 2, the multiplier of the streak of 4 against trainers
        assertEquals("""{"type":"rewards","reputation":300,"money":370}""", turn.list("events").single { it.string("type") == "rewards" }.toString())
        assertEquals(start + 800, money(database))
        assertEquals(before, UNTOUCHED.map { database.strings(it) })
        assertEquals(pokedex, client.get("/api/captures") { bearerAuth(ash) }.describe())
        val standing = get(ash).jsonObject()
        assertEquals(JsonNull, standing["run"])
        assertEquals(50, standing["rewards"]!!.jsonObject["win"]!!.jsonObject.int("reputation"))
        assertEquals(HttpStatusCode.Conflict, turn(ash, last).status)
        assertEquals(NO_TOURNAMENT, next(ash).describe())

        assertNotEquals(team, enter(ash).jsonObject()["team"])
    }

    @Test
    fun `winning it is multiplied by the streak against trainers, as the prize told`() = withApi { database ->
        val ash = trainer(database, streak = 6)
        fun JsonObject.prize() = getValue("rewards").jsonObject.getValue("win").jsonObject.int("reputation")
        // 150 by 2.5
        assertEquals(375, get(ash).jsonObject().prize())
        enter(ash)
        repeat(3) { win(ash, database) }

        val last = next(ash).jsonObject()
        database.almostWon()
        val champion = turn(ash, last).jsonObject()

        val rewards = champion.list("events").single { it.string("type") == "rewards" }
        assertEquals(375, rewards.int("reputation"))
        assertEquals("""{"multiplier":25,"streak":6,"tierUp":false}""", champion["reputationBoost"].toString())
        assertEquals(listOf("6"), database.strings("SELECT battle_streak FROM reputation"))
    }

    @Test
    fun `losing the second keeps what the first paid and ends it`() = withApi { database ->
        val ash = trainer(database, streak = 4)
        val start = money(database)
        enter(ash)
        win(ash, database)
        val run = run(ash)
        val battle = next(ash).jsonObject()
        database.almostLost()

        val turn = turn(ash, battle).jsonObject()

        val end = turn["tournament"]!!.jsonObject
        assertEquals("LOST", turn["battle"]!!.jsonObject.string("outcome"))
        assertEquals(
            """{"won":false,"round":2,"champion":false,"money":0,"earned":100,"item":null}""",
            JsonObject(end - "bracket").toString(),
        )
        val decided = (end["bracket"] as JsonArray)[1] as JsonArray
        assertEquals(run.int("rival"), decided[0].jsonObject.int("winner"))
        assertEquals(start + 100, money(database))
        assertEquals(listOf("4"), database.strings("SELECT battle_streak FROM reputation"))
        assertEquals(JsonNull, get(ash).jsonObject()["run"])
        assertEquals(NO_TOURNAMENT, next(ash).describe())
        assertEquals(1, enter(ash).jsonObject().int("round"))
        assertEquals(HttpStatusCode.Created, next(ash).status)
    }

    @Test
    fun `giving up the battle or the tournament ends it too`() = withApi { database ->
        val ash = trainer(database)
        enter(ash)
        win(ash, database)
        val battle = next(ash).jsonObject()

        val given = client.delete("/api/battles/${battle.long("id")}") { bearerAuth(ash) }.jsonObject()

        assertEquals("[]", given["berries"].toString())
        assertEquals(listOf(2, 0, 100), listOf("round", "money", "earned").map(given["tournament"]!!.jsonObject::int))
        assertEquals(JsonNull, get(ash).jsonObject()["run"])

        enter(ash)
        next(ash)
        val left = leave(ash).jsonObject()
        assertEquals("false", left.string("won"))
        assertEquals(listOf(1, 0, 0), listOf("round", "money", "earned").map(left::int))
        assertEquals(HttpStatusCode.NotFound, current(ash).status)
        assertEquals(emptyList(), database.strings("SELECT id FROM battles"))
        assertEquals(NO_TOURNAMENT, leave(ash).describe())

        // Between two rounds as well
        enter(ash)
        win(ash, database)
        assertEquals(100, leave(ash).jsonObject().int("earned"))
    }

    @Test
    fun `the battle halfway waits as it was, with those of the other modes`() = withApi { database ->
        val ash = trainer(database)
        val ids = database.strings("SELECT id FROM pokemon_copies ORDER BY id")
        client.put("/api/captures/team") {
            bearerAuth(ash)
            contentType(ContentType.Application.Json)
            setBody("""{"copyIds":[${ids[0]}]}""")
        }
        enter(ash)
        val battle = next(ash).jsonObject()
        assertEquals("true", run(ash).string("battle"))
        val zone = postJson("/api/battles", """{"mode":"story","zone":"pradera"}""", ash).jsonObject()
        val gym = postJson("/api/battles", """{"mode":"gym","leader":"brock","team":$ids}""", ash).jsonObject()
        postJson("/api/gyms/league", """{"team":$ids}""", ash)
        val league = postJson("/api/battles", """{"mode":"league"}""", ash).jsonObject()

        assertEquals(JsonObject(battle - "events"), current(ash).jsonObject())
        for ((mode, other) in mapOf("story" to zone, "gym" to gym, "league" to league)) {
            assertEquals(other.long("id"), current(ash, mode).jsonObject().long("id"), mode)
        }

        database.rig { state -> state.withPlayer { it.copy(hp = 7) } }
        val again = next(ash).jsonObject()
        assertEquals(battle.long("id"), again.long("id"))
        assertEquals(7, again.members("player").first().int("hp"))
        val invalid = """400 {"error":"That action is not allowed","code":"INVALID_ACTION"}"""
        assertEquals(invalid, turn(ash, again, """{"type":"flee"}""").describe())
        database.run("INSERT INTO inventory_items (user_id, item_id, quantity) SELECT id, 'poke-ball', 2 FROM users ON CONFLICT (user_id, item_id) DO UPDATE SET quantity = 2")
        assertEquals(invalid, turn(ash, again, """{"type":"ball","ball":"poke-ball","throw":"normal"}""").describe())
        assertEquals(listOf("2"), database.strings("SELECT quantity FROM inventory_items WHERE item_id = 'poke-ball'"))
    }

    @Test
    fun `the berries they eat are not those of the bag`() = withApi { database ->
        val ash = trainer(database)
        database.run("INSERT INTO inventory_items (user_id, item_id, quantity) SELECT id, 'oran-berry', 2 FROM users")
        enter(ash)
        val battle = next(ash).jsonObject()
        // Hurt enough to eat it as soon as it is hit
        database.rig { state ->
            val eater = combatant(pokemon(CHARMANDER, 50, "swift").copy(heldItem = "oran-berry"))
            state.copy(
                player = Team(listOf(eater.copy(hp = eater.stats.hp / 2 + 1, stats = eater.stats.copy(speed = 1)))),
                rival = Team(listOf(combatant(pokemon(RATTATA, 50, "tackle")).let { it.copy(hp = 1, stats = it.stats.copy(attack = 20, speed = 500)) })),
            )
        }

        val turn = turn(ash, battle).jsonObject()

        assertEquals("oran-berry", turn["battle"]!!.jsonObject.members("player").single().string("spentItem"))
        assertEquals("[]", turn["berries"].toString())
        assertEquals("true", turn["tournament"]!!.jsonObject.string("won"))
        assertEquals(listOf("2"), database.strings("SELECT quantity FROM inventory_items WHERE item_id = 'oran-berry'"))
    }

    @Test
    fun `with every rare item it pays some money instead, and little reputation the next times`() = withApi { database ->
        val ash = trainer(database)
        for (id in HeldItemCatalog.RARE_IDS) database.run("INSERT INTO held_items (user_id, item_id) SELECT id, '$id' FROM users")
        database.run("INSERT INTO tournament_wins (user_id, times) SELECT id, 3 FROM users")
        val start = money(database)
        assertEquals(
            """{"money":370,"reputation":38,"item":{"id":null,"money":200}}""",
            get(ash).jsonObject()["rewards"]!!.jsonObject["win"].toString(),
        )
        enter(ash)

        val end = List(4) { win(ash, database) }.last()

        assertEquals("""{"id":null,"money":200}""", end["item"].toString())
        assertEquals(800, end.int("earned"))
        assertEquals(start + 1000, money(database))
        assertEquals(listOf("4"), database.strings("SELECT times FROM tournament_wins"))
        assertEquals(HeldItemCatalog.RARE_IDS.size, database.strings("SELECT item_id FROM held_items").size)
    }

    @Test
    fun `several requests at once draw one tournament, start one battle and pay once`() = withApi { database ->
        val ash = trainer(database)
        suspend fun fourTimes(request: suspend () -> HttpResponse) =
            coroutineScope { List(4) { async { request() } }.awaitAll() }

        val entered = fourTimes { enter(ash) }.map { it.status }
        assertEquals(1, entered.count { it == HttpStatusCode.Created })
        assertEquals(3, entered.count { it == HttpStatusCode.Conflict })
        assertEquals(1, database.strings("SELECT user_id FROM tournament_runs").size)

        repeat(3) { win(ash, database) }
        val battles = fourTimes { next(ash) }.map { it.jsonObject() }
        assertEquals(1, battles.map { it.long("id") }.toSet().size)
        database.almostWon()
        val before = money(database)

        val ended = fourTimes { turn(ash, battles.first()) }.map { it.status }

        assertEquals(1, ended.count { it == HttpStatusCode.OK })
        assertEquals(before + 370, money(database))
        assertEquals(1, database.strings("SELECT item_id FROM held_items").size)
        assertEquals(listOf("1"), database.strings("SELECT times FROM tournament_wins"))
    }

    @Test
    fun `the Amulet Coin does not double the prizes of the tournament`() = withApi { database ->
        val ash = trainer(database)
        database.run("INSERT INTO held_items (user_id, item_id) SELECT id, 'amulet-coin' FROM users")
        val start = money(database)
        enter(ash)

        assertEquals(100, win(ash, database).int("money"))
        assertEquals(start + 100, money(database))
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

    private suspend fun ApplicationTestBuilder.get(token: String) = client.get("/api/tournament") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.run(token: String) = get(token).jsonObject()["run"]!!.jsonObject

    private suspend fun ApplicationTestBuilder.enter(token: String) = postJson("/api/tournament", "", token)

    private suspend fun ApplicationTestBuilder.leave(token: String) = client.delete("/api/tournament") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.next(token: String) = postJson("/api/battles", """{"mode":"tournament"}""", token)

    private suspend fun ApplicationTestBuilder.current(token: String, mode: String = "tournament") =
        client.get("/api/battles/current?mode=$mode") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.turn(token: String, battle: JsonObject, action: String = FIGHT): HttpResponse =
        postJson("/api/battles/${battle.long("id")}/turn", """{"version":${battle.int("version")},"action":$action}""", token)

    /** Wins the next battle and answers how it left the tournament */
    private suspend fun ApplicationTestBuilder.win(token: String, database: DataSource): JsonObject {
        val battle = next(token).jsonObject()
        database.almostWon()
        return turn(token, battle).jsonObject()["tournament"]!!.jsonObject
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
            statement.executeQuery(sql).use { buildList { while (it.next()) add(it.getString(1) ?: "") } }
        }
    }

    /** The player has one that knows the move of [FIGHT] and goes first, and the rival one about to faint */
    private fun DataSource.almostWon() = rig { state ->
        val fighter = combatant(pokemon(PIKACHU, 50, "swift"))
        state.copy(
            player = Team(listOf(fighter.copy(stats = fighter.stats.copy(speed = 999)))),
            rival = Team(listOf(combatant(pokemon(RATTATA, 40, "splash")).copy(hp = 1))),
        )
    }

    /** The other way round */
    private fun DataSource.almostLost() = rig { state ->
        val fighter = combatant(pokemon(PIKACHU, 50, "swift"))
        state.copy(
            player = Team(listOf(fighter.copy(hp = 1, stats = fighter.stats.copy(speed = 1)))),
            rival = Team(listOf(combatant(pokemon(RATTATA, 40, "swift")))),
        )
    }

    private fun DataSource.rig(change: (BattleState) -> BattleState) {
        val saved = strings("SELECT state FROM battles WHERE mode = 'tournament'").single()
        connection.use { connection ->
            connection.prepareStatement("UPDATE battles SET state = ? WHERE mode = 'tournament'").use {
                it.setString(1, Json.encodeToString(change(Json.decodeFromString<BattleState>(saved))))
                it.executeUpdate()
            }
        }
    }
}
