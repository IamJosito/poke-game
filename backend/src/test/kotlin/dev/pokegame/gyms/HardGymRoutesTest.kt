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
import io.ktor.client.statement.HttpResponse
import io.ktor.http.HttpStatusCode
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
private const val HARD_CLOSED = """409 {"error":"Win the 8 medals in normal first","code":"HARD_CLOSED"}"""
private const val NO_RUN = """409 {"error":"You are not in the league","code":"NO_RUN"}"""
private const val NO_DIFFICULTY = """400 {"error":"difficulty must be normal or hard","code":"NO_DIFFICULTY"}"""

/** One leader of each medal */
private val ONE_OF_EACH = listOf("brock", "misty", "whitney", "morty", "norman", "winona", "pryce", "clair")

class HardGymRoutesTest {
    @Test
    fun `it opens with the 8 medals of normal, and then the medals go in order`() = withApi { database ->
        val ash = trainer(database, medals = 7)
        val team = ids(ash)

        val closed = gyms(ash, "hard")
        assertEquals("false", closed.string("open"))
        assertTrue(closed.list("tiers").none { it.string("open").toBoolean() })
        assertEquals("false", closed["league"]!!.jsonObject.string("open"))
        assertFalse("open" in gyms(ash, "normal"))
        assertEquals(HARD_CLOSED, start(ash, "brock", team).describe())
        assertEquals(HARD_CLOSED, enter(ash, team).describe())

        database.beat("clair")
        val open = gyms(ash, "hard")
        assertEquals("true", open.string("open"))
        assertEquals("[]", open["medals"].toString())
        assertEquals(listOf(true) + List(7) { false }, open.list("tiers").map { it.string("open").toBoolean() })
        assertEquals(
            """{"id":"brock","type":"rock","region":"kanto","minLevel":50,"maxLevel":50,"requiredLevel":1,"teamSize":6,""" +
                """"beaten":false,"firstReward":{"money":3000,"reputation":90,"item":{"id":"shed-shell","money":null}},""" +
                """"repeatReward":{"money":80,"reputation":0,"item":null}}""",
            open.list("tiers").first().list("leaders")[2].toString(),
        )
        assertEquals(
            """409 {"error":"Beat a leader of the medal before first","code":"MEDAL_CLOSED"}""",
            start(ash, "misty", team).describe(),
        )
        assertEquals("""409 {"error":"Win the 8 medals first","code":"LEAGUE_CLOSED"}""", enter(ash, team).describe())
        assertEquals(NO_RUN, next(ash).describe())
        assertEquals(HttpStatusCode.Created, start(ash, "brock", team).status)
    }

    @Test
    fun `those above level 50 fight at 50 and are saved at their own level, with what they win`() = withApi { database ->
        val ash = trainer(database)
        val (strong, weak, even) = ids(ash)
        database.run("UPDATE pokemon_copies SET level = 62, experience = 100 WHERE id = $strong")
        database.run("UPDATE pokemon_copies SET level = 34 WHERE id = $weak")
        database.run("UPDATE pokemon_copies SET level = 50 WHERE id = $even")

        val battle = start(ash, "brock", listOf(strong, weak, even)).jsonObject()

        assertEquals("hard", battle.string("gymDifficulty"))
        assertEquals("BOSS", battle.string("difficulty"))
        assertEquals(List(6) { 50 }, battle.members("rival").map { it.int("level") })
        val members = battle.members("player")
        assertEquals(listOf(50, 34, 50), members.map { it.int("level") })
        assertEquals(62, members[0].int("realLevel"))
        assertEquals(100, members[0].int("experience"))
        assertTrue(members.drop(1).none { "realLevel" in it })
        val own = Json.decodeFromString<BattleState>(database.strings("SELECT state FROM battles").single()).player.members[0]
        assertEquals(own.pokemon.run { Pokedex.stats(pokemonId, 50, nature, points) }, own.stats)

        database.almostWon()
        val won = turn(ash, battle).jsonObject()
        assertEquals("hard", won["gym"]!!.jsonObject.string("difficulty"))
        val gained = won.list("events").single { it.string("type") == "experience" }.int("amount")
        assertEquals("62-${100 + gained}-swift", copy(database, strong))
        assertEquals("34-0-swift", copy(database, weak))

        // Nothing is lost by losing either
        val again = start(ash, "brock", listOf(strong, weak)).jsonObject()
        database.almostLost()
        assertEquals("LOST", turn(ash, again).jsonObject()["battle"]!!.jsonObject.string("outcome"))
        assertEquals("62-${100 + gained}-swift", copy(database, strong))
    }

    @Test
    fun `the medal and the big prize are won once, and those of normal stay as they were`() = withApi { database ->
        val ash = trainer(database)
        val normal = gyms(ash, "normal")
        val battle = start(ash, "brock", ids(ash)).jsonObject()
        database.almostWon()
        val before = money(database)

        val answers = coroutineScope { List(4) { async { turn(ash, battle) } }.awaitAll() }

        val won = answers.single { it.status == HttpStatusCode.OK }.jsonObject()
        assertEquals(3, answers.count { it.status == HttpStatusCode.Conflict })
        assertEquals(
            """{"firstWin":true,"medal":1,"opened":2,"reward":{"money":3000,"reputation":90,""" +
                """"item":{"id":"shed-shell","money":null}},"allMedals":false,"difficulty":"hard"}""",
            won["gym"].toString(),
        )
        assertEquals(before + 3000, money(database))
        assertEquals("[1]", gyms(ash, "hard")["medals"].toString())
        assertEquals(normal, gyms(ash, "normal"))

        val again = start(ash, "brock", ids(ash)).jsonObject()
        database.almostWon()
        assertEquals(
            """{"firstWin":false,"medal":null,"opened":null,"reward":{"money":80,"reputation":0,"item":null},""" +
                """"allMedals":false,"difficulty":"hard"}""",
            turn(ash, again).jsonObject()["gym"].toString(),
        )
        assertEquals(before + 3080, money(database))
        assertEquals(HttpStatusCode.Created, start(ash, "misty", ids(ash)).status)
    }

    @Test
    fun `a battle of each difficulty waits at once, against the leaders and in the league`() = withApi { database ->
        val ash = trainer(database, hardMedals = 8)
        val team = ids(ash)
        val easy = start(ash, "brock", team, "normal").jsonObject()
        val hard = start(ash, "misty", team).jsonObject()
        enter(ash, team, "normal")
        val run = enter(ash, team).jsonObject()
        assertEquals(0, run.int("wins"))
        val easyLeague = next(ash, "normal").jsonObject()
        val hardLeague = next(ash).jsonObject()

        assertEquals(4, listOf(easy, hard, easyLeague, hardLeague).map { it.long("id") }.toSet().size)
        assertEquals(easy.long("id"), current(ash, "gym", "normal").jsonObject().long("id"))
        assertEquals(easy.long("id"), client.get("/api/battles/current?mode=gym") { bearerAuth(ash) }.jsonObject().long("id"))
        assertEquals(hard.long("id"), current(ash, "gym", "hard").jsonObject().long("id"))
        assertEquals(easyLeague.long("id"), current(ash, "league", "normal").jsonObject().long("id"))
        assertEquals(hardLeague.long("id"), current(ash, "league", "hard").jsonObject().long("id"))
        assertEquals(setOf("normal", "hard"), listOf(easyLeague, hardLeague).map { it.string("gymDifficulty") }.toSet())

        // Leaving one of the leagues does not touch the other one
        val left = client.delete("/api/gyms/league?difficulty=hard") { bearerAuth(ash) }
        assertEquals(HttpStatusCode.OK, left.status)
        assertEquals(HttpStatusCode.NotFound, current(ash, "league", "hard").status)
        assertEquals(JsonNull, gyms(ash, "hard")["league"]!!.jsonObject["run"])
        assertEquals("true", gyms(ash, "normal")["league"]!!.jsonObject["run"]!!.jsonObject.string("battle"))
        assertEquals(hard.long("id"), current(ash, "gym", "hard").jsonObject().long("id"))
    }

    @Test
    fun `the hard league has its own rivals, wins and Hall of Fame`() = withApi { database ->
        val ash = trainer(database, hardMedals = 8)
        val team = ids(ash)
        database.run("UPDATE pokemon_copies SET level = 62, held_item = 'everstone' WHERE id = ${team[0]}")
        // No level is asked for
        database.run("UPDATE pokemon_copies SET level = 20 WHERE id = ${team[1]}")
        val rivals = enter(ash, team).jsonObject()["rivals"] as JsonArray
        val before = money(database)
        var paid = 0L

        for ((index, money) in listOf(4000, 5000, 6000, 7500).withIndex()) {
            val battle = next(ash).jsonObject()
            assertEquals(rivals[index].jsonObject.string("id"), battle["league"]!!.jsonObject.string("rival"))
            assertEquals(List(6) { 50 }, battle.members("rival").map { it.int("level") })
            database.almostWon("league")
            val won = turn(ash, battle).jsonObject()["league"]!!.jsonObject
            assertEquals(money, won["reward"]!!.jsonObject.int("money"))
            assertEquals("hard", won.string("difficulty"))
            paid += money
        }
        val last = next(ash).jsonObject()
        database.almostWon("league")
        val end = turn(ash, last).jsonObject()["league"]!!.jsonObject

        assertEquals("""{"money":35000,"reputation":675,"item":{"id":"choice-specs","money":null}}""", end["reward"].toString())
        assertEquals(before + paid + 35_000, money(database))
        // As it is out of the battle
        assertEquals(listOf(62, 20, 55), end["hallOfFame"]!!.jsonObject.list("team").map { it.int("level") })
        assertEquals(1, gyms(ash, "hard")["league"]!!.jsonObject.int("beaten"))
        assertEquals(0, gyms(ash, "normal")["league"]!!.jsonObject.int("beaten"))
        val me = client.get("/api/auth/me") { bearerAuth(ash) }.jsonObject()
        assertEquals(1, me["hardHallOfFame"]!!.jsonObject.int("times"))
        assertFalse("hallOfFame" in me)

        // The first battle of normal still pays as the first time
        enter(ash, listOf(team[2]), "normal")
        val easy = next(ash, "normal").jsonObject()
        database.almostWon("league")
        val won = turn(ash, easy).jsonObject()["league"]!!.jsonObject
        assertEquals("true" to "normal", won.string("firstWin") to won.string("difficulty"))
    }

    @Test
    fun `losing or giving up a battle of the hard league draws other rivals of it`() = withApi { database ->
        val ash = trainer(database, hardMedals = 8)
        val rivals = enter(ash, ids(ash)).jsonObject()["rivals"]
        val battle = next(ash).jsonObject()
        assertEquals(battle.long("id"), next(ash).jsonObject().long("id"))
        database.almostLost("league")

        val lost = turn(ash, battle).jsonObject()["league"]!!.jsonObject

        assertEquals("false" to "hard", lost.string("won") to lost.string("difficulty"))
        assertNotEquals(rivals, lost["nextRivals"])
        val given = next(ash).jsonObject()
        val left = client.delete("/api/battles/${given.long("id")}") { bearerAuth(ash) }.jsonObject()["league"]!!.jsonObject
        assertEquals("hard", left.string("difficulty"))
        assertEquals(left["nextRivals"], gyms(ash, "hard")["league"]!!.jsonObject["run"]!!.jsonObject["rivals"])
    }

    @Test
    fun `any other difficulty is refused`() = withApi { database ->
        val ash = trainer(database)

        assertEquals(NO_DIFFICULTY, start(ash, "brock", ids(ash), "random").describe())
        assertEquals(NO_DIFFICULTY, next(ash, "random").describe())
        assertEquals(NO_DIFFICULTY, enter(ash, ids(ash), "random").describe())
        assertEquals(NO_DIFFICULTY, current(ash, "gym", "random").describe())
        assertEquals(NO_DIFFICULTY, client.delete("/api/gyms/league?difficulty=random") { bearerAuth(ash) }.describe())
    }

    /** An account with three Pokémon in its Boxes and those medals of each difficulty */
    private suspend fun ApplicationTestBuilder.trainer(database: DataSource, medals: Int = 8, hardMedals: Int = 0): String {
        val token = registerAndGetToken("ash")
        giveCopies(token, listOf(CHARMANDER, 1, PIKACHU))
        database.run("UPDATE pokemon_copies SET level = 55, experience = 0, moves = 'swift'")
        ONE_OF_EACH.take(medals).forEach { database.beat(it) }
        ONE_OF_EACH.take(hardMedals).forEach { database.beat(it, "hard") }
        return token
    }

    private suspend fun ApplicationTestBuilder.ids(token: String) =
        client.get("/api/captures/copies") { bearerAuth(token) }.jsonObject().copies().map { it.long("id") }.sorted()

    private suspend fun ApplicationTestBuilder.gyms(token: String, difficulty: String) =
        client.get("/api/gyms") { bearerAuth(token) }.jsonObject()[difficulty]!!.jsonObject

    private suspend fun ApplicationTestBuilder.start(token: String, leader: String, team: List<Long>, difficulty: String = "hard") =
        postJson("/api/battles", """{"mode":"gym","leader":"$leader","team":$team,"difficulty":"$difficulty"}""", token)

    private suspend fun ApplicationTestBuilder.enter(token: String, team: List<Long>, difficulty: String = "hard") =
        postJson("/api/gyms/league", """{"team":$team,"difficulty":"$difficulty"}""", token)

    private suspend fun ApplicationTestBuilder.next(token: String, difficulty: String = "hard") =
        postJson("/api/battles", """{"mode":"league","difficulty":"$difficulty"}""", token)

    private suspend fun ApplicationTestBuilder.current(token: String, mode: String, difficulty: String) =
        client.get("/api/battles/current?mode=$mode&difficulty=$difficulty") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.turn(token: String, battle: JsonObject): HttpResponse =
        postJson("/api/battles/${battle.long("id")}/turn", """{"version":${battle.int("version")},"action":$FIGHT}""", token)

    private fun JsonObject.list(field: String) = (this[field] as JsonArray).map { it.jsonObject }

    private fun JsonObject.members(side: String) = this[side]!!.jsonObject.list("members")

    private fun money(database: DataSource) =
        database.strings("SELECT coalesce(sum(pokedollars), 0) FROM wallets").single().toLong()

    private fun copy(database: DataSource, id: Long) =
        database.strings("SELECT concat(level, '-', experience, '-', moves) FROM pokemon_copies WHERE id = $id").single()

    private fun DataSource.beat(leader: String, difficulty: String = "normal") =
        run("INSERT INTO gym_wins (user_id, difficulty, leader, won_at) SELECT id, '$difficulty', '$leader', now() FROM users")

    private fun DataSource.run(sql: String) {
        connection.use { connection -> connection.createStatement().use { it.execute(sql) } }
    }

    private fun DataSource.strings(sql: String): List<String> = connection.use { connection ->
        connection.createStatement().use { statement ->
            statement.executeQuery(sql).use { buildList { while (it.next()) add(it.getString(1)) } }
        }
    }

    /** The rival has only a Rattata about to faint left */
    private fun DataSource.almostWon(mode: String = "gym") = rig(mode) { state ->
        state.withPlayer { it.copy(stats = it.stats.copy(speed = 999)) }
            .copy(rival = Team(listOf(combatant(pokemon(RATTATA, 40, "splash")).copy(hp = 1))))
    }

    /** The player has only one left, about to faint and slower */
    private fun DataSource.almostLost(mode: String = "gym") = rig(mode) { state ->
        val last = state.player.current.let { it.copy(hp = 1, stats = it.stats.copy(speed = 1)) }
        state.copy(
            player = state.player.copy(members = state.player.members.mapIndexed { i, it -> if (i == state.player.active) last else it.copy(hp = 0) }),
            rival = Team(listOf(combatant(pokemon(RATTATA, 40, "swift")))),
        )
    }

    /** Changes the last battle of that mode */
    private fun DataSource.rig(mode: String, change: (BattleState) -> BattleState) {
        val id = strings("SELECT max(id) FROM battles WHERE mode = '$mode'").single()
        val saved = strings("SELECT state FROM battles WHERE id = $id").single()
        connection.use { connection ->
            connection.prepareStatement("UPDATE battles SET state = ? WHERE id = $id").use {
                it.setString(1, Json.encodeToString(change(Json.decodeFromString<BattleState>(saved))))
                it.executeUpdate()
            }
        }
    }
}
