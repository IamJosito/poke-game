package dev.pokegame.battle

import dev.pokegame.captures.BOXES
import dev.pokegame.captures.BOX_SIZE
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.shop.ItemKind
import dev.pokegame.shop.cosmeticKey
import dev.pokegame.support.bool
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
import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import javax.sql.DataSource
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class WildBattleRoutesTest {
    private val invalid = """400 {"error":"That action is not allowed","code":"INVALID_ACTION"}"""
    private val noBall = """409 {"error":"There is none of that ball left","code":"NO_BALL"}"""
    private val stale = """409 {"error":"That battle has moved on","code":"STALE_VERSION"}"""
    private val over = """409 {"error":"That battle is over","code":"BATTLE_ENDED"}"""

    @Test
    fun `a wild battle needs a team and is against one Pokemon of the level of the team that can be fled`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        assertEquals("""409 {"error":"You need a team to battle","code":"NO_TEAM"}""", start(ash).describe())
        team(ash, listOf(25))
        database.run("UPDATE pokemon_copies SET level = 30, ability = 'run-away'")

        repeat(10) {
            val battle = start(ash).jsonObject()
            assertEquals("wild", battle.string("mode"))
            assertFalse("trainer" in battle)
            assertTrue(battle.bool("canFlee"))
            assertTrue(battle.members("rival").single().int("level") in 28..32)
            assertEquals(battle.long("id"), current(ash).jsonObject().long("id"))
        }
        val fled = turn(ash, current(ash).jsonObject(), """{"type":"flee"}""").jsonObject()

        assertEquals("FLED", fled.battle().string("outcome"))
        assertEquals(0L to 0, wallet(ash))
        assertFalse("caught" in fled)
        assertEquals(HttpStatusCode.NotFound, current(ash).status)
    }

    @Test
    fun `the wild one comes as in the captures, by the reputation, the berry and the legendaries owned`() =
        withApi(random = Random(3)) { database ->
            val ash = registerAndGetToken("ash")
            team(ash, listOf(25))
            // Every legendary but Mewtwo
            val owned = Pokedex.species.filter { it.legendary }.map { it.id } - 150
            assertTrue(owned.containsAll(listOf(144, 151, 243, 244, 245, 249, 250, 251)))
            giveCopies(ash, owned)
            database.run("UPDATE pokemon_copies SET level = 75")
            database.run("INSERT INTO reputation (user_id, level) SELECT id, 100 FROM users")
            database.run("INSERT INTO active_berries SELECT id, 'occa-berry', now() + interval '1 hour' FROM users")

            val met = List(150) { start(ash).jsonObject().members("rival").single().int("pokemonId") }

            assertTrue(met.none { it in owned }, "$met")
            assertTrue(150 in met)
            var held = 0
            repeat(60) {
                start(ash)
                database.rig { state -> state.also { if (it.rival.current.pokemon.heldItem != null) held++ } }
            }
            assertTrue(held in 1..59)
        }

    @Test
    fun `a ball that fails is spent with the turn, once however many times it is sent`() = withApi { database ->
        val (ash, battle) = ready(database, balls = 3)
        val miss = ball("poke-ball", "missed")

        val answer = turn(ash, battle, miss).jsonObject()

        val events = answer.events()
        assertEquals("""{"type":"ball","ball":"poke-ball","shakes":0,"caught":false}""", events.first().toString())
        assertEquals(listOf("RIVAL"), events.filter { it.string("type") == "move" }.map { it.string("side") })
        assertEquals("CHOOSING", answer.battle().string("phase"))
        assertEquals(2, answer.battle().int("version"))
        assertFalse("caught" in answer)
        assertEquals(2, balls(ash))
        assertEquals(stale, turn(ash, battle, miss).describe())
        assertEquals(2, balls(ash))
        // After a reload it goes on where it was
        assertEquals(answer.battle(), current(ash).jsonObject())
    }

    @Test
    fun `without balls of that kind, or with one that does not exist, nothing happens`() = withApi { database ->
        val (ash, battle) = ready(database, balls = 1)

        assertEquals(noBall, turn(ash, battle, ball("ultra-ball", "nice")).describe())
        for (action in listOf(ball("fake-ball", "nice"), ball("poke-ball", "perfect"), """{"type":"ball","ball":"poke-ball"}""")) {
            assertEquals(invalid, turn(ash, battle, action).describe())
        }
        turn(ash, battle, ball("poke-ball", "missed"))
        val now = current(ash).jsonObject()
        assertEquals(noBall, turn(ash, now, ball("poke-ball", "excellent")).describe())
        assertEquals(now, current(ash).jsonObject())
    }

    @Test
    fun `with room for one only, the one caught takes it and not the Shedinja of a Nincada`() {
        for ((room, left) in listOf(1 to listOf(RATTATA), 2 to listOf(RATTATA, 292))) withApi { database ->
            val (ash, battle) = ready(database, balls = 1, ball = "master-ball")
            giveCopies(ash, List(BOXES * BOX_SIZE - room) { 25 })
            database.rig { state ->
                val nincada = pokemon(290, 19, "tackle", experience = Pokedex.experienceToNext(290, 19, 0) - 1)
                state.copy(player = Team(listOf(combatant(nincada))), rival = Team(listOf(combatant(pokemon(RATTATA, 40, "splash")).copy(hp = 1))))
            }
            database.run("UPDATE pokemon_copies SET pokemon_id = 290, level = 19 WHERE team_slot = 0")

            val evolution = turn(ash, battle, ball("master-ball", "normal")).jsonObject().events().single { it.string("type") == "evolution" }

            assertEquals(room == 2, "shed" in evolution)
            assertEquals(left + 291, copies(ash).map { it.int("pokemonId") }.filter { it != 25 }.sortedBy { if (it == 291) 999 else it })
        }
    }

    @Test
    fun `a catch keeps the wild one that came out, with its item, the reputation and the money of a capture`() = withApi { database ->
        val (ash, battle) = ready(database, balls = 1, ball = "master-ball")
        database.rig { state ->
            val wild = pokemon(RATTATA, 12, "splash", "tackle").copy(
                shiny = true,
                nature = "jolly",
                ability = "guts",
                gender = "female",
                heldItem = "leftovers",
            )
            state.copy(rival = Team(listOf(combatant(wild).copy(hp = 1))))
        }

        val answer = turn(ash, battle, ball("master-ball", "normal")).jsonObject()

        assertEquals("""{"type":"ball","ball":"master-ball","shakes":3,"caught":true}""", answer.events().first().toString())
        assertEquals("CAUGHT", answer.battle().string("outcome"))
        val experience = answer.events().single { it.string("type") == "experience" }
        assertTrue(experience.int("amount") > 0)
        val caught = answer["caught"] as JsonObject
        val copy = caught["copy"] as JsonObject
        assertEquals(1, caught.int("quantity"))
        // 10 of a common one, by 1.5 as the first of the streak
        assertEquals(15, caught.int("reputationGained"))
        assertEquals("""{"multiplier":15,"streak":1,"tierUp":false}""", caught["reputationBoost"].toString())
        assertEquals(15, (answer["reputation"] as JsonObject).int("points"))
        assertEquals("""{"id":"leftovers","money":null}""", caught["heldItem"].toString())
        assertEquals(
            """{"pokedollars":800,"shinyTokens":1,"firstCaptureBonus":500,"rarity":"common","arcade":false,"berryBonus":0,"effectBonus":0}""",
            caught["earned"].toString(),
        )
        assertEquals(800L, (answer["wallet"] as JsonObject).long("pokedollars"))
        assertEquals(1, (answer["wallet"] as JsonObject).int("shinyTokens"))
        assertEquals("19 12 jolly guts female", listOf("pokemonId", "level").joinToString(" ") { copy.int(it).toString() } + " " + listOf("nature", "ability", "gender").joinToString(" ") { copy.string(it) })
        assertTrue(copy.bool("shiny"))
        assertEquals(copy, copies(ash).single { it.int("pokemonId") == RATTATA })
        assertEquals(experience.int("experience"), copies(ash).single { it.int("pokemonId") == 6 }.int("experience"))
        assertEquals(0, balls(ash, "master-ball"))
        assertEquals(over, turn(ash, answer.battle(), ball("master-ball", "normal")).describe())
        assertEquals(HttpStatusCode.NotFound, current(ash).status)
        // Asking again for the turn paid nothing more
        assertEquals(800L to 1, wallet(ash))
    }

    @Test
    fun `a catch pays the first one of its species, the berry and the throw effect of its ball, and nothing of the battle`() =
        withApi { database ->
            val (ash, first) = ready(database, balls = 9, ball = "master-ball")
            // Neither the Amulet Coin, nor the coins and the Happy Hour of its moves, nor the streak count
            database.run("INSERT INTO held_items (user_id, item_id) SELECT id, 'amulet-coin' FROM users")
            database.run("INSERT INTO reputation (user_id, battle_streak) SELECT id, 9 FROM users ON CONFLICT (user_id) DO UPDATE SET battle_streak = 9")
            suspend fun caught(battle: JsonObject): JsonObject {
                database.rig { state ->
                    state.copy(rival = Team(listOf(combatant(pokemon(RATTATA, 12, "splash")))), coins = 500, happyHour = true)
                }
                val answer = turn(ash, battle, ball("master-ball", "normal")).jsonObject()
                val earned = (answer["caught"] as JsonObject)["earned"] as JsonObject
                assertEquals(wallet(ash).first, (answer["wallet"] as JsonObject).long("pokedollars"))
                return earned
            }

            assertEquals(800L, caught(first).long("pokedollars"))
            assertEquals(300L, caught(start(ash).jsonObject()).long("pokedollars"))
            assertEquals(1100L to 0, wallet(ash))

            database.run("INSERT INTO active_berries SELECT id, 'pecha-berry', now() + interval '1 hour' FROM users")
            val withBerry = caught(start(ash).jsonObject())
            assertEquals(450L, withBerry.long("pokedollars"))
            assertEquals(150L, withBerry.long("berryBonus"))

            // Its own effect adds 75 %, rounded, of all of it
            database.run("INSERT INTO owned_cosmetics (user_id, cosmetic_id) SELECT id, '${cosmeticKey(ItemKind.EFFECT, "master-ball")}' FROM users")
            database.run("INSERT INTO ball_throws (user_id, ball_type, effect_id) SELECT id, 'master-ball', 'master-ball' FROM users")
            val withEffect = caught(start(ash).jsonObject())
            assertEquals(338L, withEffect.long("effectBonus"))
            assertEquals(788L, withEffect.long("pokedollars"))
            assertEquals(1100L + 450 + 788 to 0, wallet(ash))
        }

    @Test
    fun `with the Boxes full the catch is paid, and a legendary already owned is neither kept nor paid`() = withApi { database ->
        val (ash, first) = ready(database, balls = 9, ball = "master-ball")
        giveCopies(ash, listOf(150) + List(BOXES * BOX_SIZE - 1) { 25 })
        database.rig { state -> state.copy(rival = Team(listOf(combatant(pokemon(RATTATA, 12, "splash"))))) }

        val full = turn(ash, first, ball("master-ball", "normal")).jsonObject()["caught"] as JsonObject

        assertEquals(JsonNull, full["copy"])
        assertEquals(15, full.int("reputationGained"))
        assertEquals(800L, (full["earned"] as JsonObject).long("pokedollars"))
        assertEquals(800L to 0, wallet(ash))

        val second = start(ash).jsonObject()
        database.rig { state -> state.copy(rival = Team(listOf(combatant(pokemon(150, 70, "splash"))))) }
        val owned = turn(ash, second, ball("master-ball", "normal")).jsonObject()["caught"] as JsonObject
        assertEquals(
            """{"copy":null,"quantity":1,"reputationGained":0,"heldItem":null,"earned":{"pokedollars":0,"shinyTokens":0,"firstCaptureBonus":0,"rarity":null,"arcade":false,"berryBonus":0,"effectBonus":0}}""",
            owned.toString(),
        )
        assertEquals(800L to 0, wallet(ash))
    }

    @Test
    fun `knocking it out is multiplied by the streak against trainers, which it leaves as it was`() = withApi { database ->
        val (ash, battle) = ready(database, balls = 1)
        database.rig { state -> state.withRival { it.copy(hp = 1) } }
        database.run("DELETE FROM reputation")
        database.run("INSERT INTO reputation (user_id, level, battle_streak) SELECT id, 1, 6 FROM users")

        val won = turn(ash, battle, """{"type":"move","move":"swift"}""").jsonObject()

        assertEquals("""{"multiplier":25,"streak":6,"tierUp":false}""", won["reputationBoost"].toString())
        val rewards = won.events().single { it.string("type") == "rewards" }
        assertEquals(rewards.int("reputation"), (won["reputation"] as JsonObject).int("points"))
        val streak = database.connection.use { connection ->
            connection.createStatement().use { statement ->
                statement.executeQuery("SELECT battle_streak FROM reputation").use { it.next(); it.getInt(1) }
            }
        }
        assertEquals(6, streak)
    }

    @Test
    fun `beating it gives experience and reputation, and no money nor copy`() = withApi { database ->
        val (ash, battle) = ready(database, balls = 1)
        database.rig { state -> state.withRival { it.copy(hp = 1) } }

        val won = turn(ash, battle, """{"type":"move","move":"swift"}""").jsonObject()

        assertEquals("WON", won.battle().string("outcome"))
        val rewards = won.events().single { it.string("type") == "rewards" }
        assertEquals(0, rewards.int("money"))
        assertTrue(rewards.int("reputation") > 0)
        assertEquals(rewards.int("reputation"), (won["reputation"] as JsonObject).int("points"))
        assertEquals(0L, (won["wallet"] as JsonObject).long("pokedollars"))
        assertFalse("caught" in won)
        assertEquals(1, copies(ash).size)
        assertEquals(1, balls(ash))
    }

    @Test
    fun `trainers and the arcade take no balls, and a wild battle changes neither the series nor the streak`() = withApi { database ->
        val ash = ready(database, balls = 2).first
        for (mode in listOf("story", "arcade")) {
            assertEquals(invalid, turn(ash, start(ash, mode).jsonObject(), ball("poke-ball", "excellent")).describe())
        }
        assertEquals(2, balls(ash))

        database.run("UPDATE reputation SET battle_streak = 4")
        database.run("INSERT INTO reputation (user_id, battle_streak) SELECT id, 4 FROM users ON CONFLICT DO NOTHING")
        // Leaving the arcade one, which is not a story one
        val wild = start(ash).jsonObject()
        database.run("UPDATE battles SET run_wins = 7")
        assertEquals("""200 {"berries":[]}""", client.delete("/api/battles/${wild.long("id")}") { bearerAuth(ash) }.describe())
        val ranking = client.get("/api/arcade/ranking?game=battle") { bearerAuth(ash) }.jsonObject()
        assertTrue((ranking["entries"] as JsonArray).none { (it as JsonObject).int("bestStreak") == 7 })
        assertEquals(4, start(ash, "story").jsonObject().int("streak"))
    }

    /** Ash with a Charizard faster than a Snorlax that only uses Tackle, and that many balls */
    private suspend fun ApplicationTestBuilder.ready(database: DataSource, balls: Int, ball: String = "poke-ball"): Pair<String, JsonObject> {
        val ash = registerAndGetToken("ash")
        team(ash, listOf(6))
        database.run("UPDATE pokemon_copies SET level = 50, moves = 'swift', ability = 'run-away'")
        inventory(ash)
        database.run("DELETE FROM inventory_items")
        database.run("INSERT INTO inventory_items (user_id, item_id, quantity) SELECT id, '$ball', $balls FROM users")
        val battle = start(ash).jsonObject()
        database.rig { state -> state.copy(rival = Team(listOf(combatant(pokemon(143, 50, "tackle"))))) }
        return ash to battle
    }

    private fun ball(id: String, quality: String) = """{"type":"ball","ball":"$id","throw":"$quality"}"""

    private suspend fun ApplicationTestBuilder.wallet(token: String) =
        client.get("/api/wallet") { bearerAuth(token) }.jsonObject().let { it.long("pokedollars") to it.int("shinyTokens") }

    private suspend fun ApplicationTestBuilder.inventory(token: String) =
        client.get("/api/inventory") { bearerAuth(token) }.jsonObject()

    private suspend fun ApplicationTestBuilder.balls(token: String, ball: String = "poke-ball") =
        (inventory(token)["pokeballs"] as JsonArray).map { it as JsonObject }.find { it.string("id") == ball }?.int("quantity") ?: 0

    private suspend fun ApplicationTestBuilder.start(token: String, mode: String = "wild") =
        postJson("/api/battles", """{"mode":"$mode"}""", token)

    private suspend fun ApplicationTestBuilder.current(token: String) =
        client.get("/api/battles/current?mode=wild") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.turn(token: String, battle: JsonObject, action: String) = postJson(
        "/api/battles/${battle.long("id")}/turn",
        """{"version":${battle.int("version")},"action":$action}""",
        token,
    )

    private suspend fun ApplicationTestBuilder.copies(token: String) =
        client.get("/api/captures/copies") { bearerAuth(token) }.jsonObject().copies()

    /** Imports copies of those species and makes them the team */
    private suspend fun ApplicationTestBuilder.team(token: String, species: List<Int>) {
        giveCopies(token, species)
        client.put("/api/captures/team") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"copyIds":${copies(token).map { it.long("id") }}}""")
        }
    }

    private fun JsonObject.battle() = this["battle"] as JsonObject

    private fun JsonObject.events() = (this["events"] as JsonArray).map { it as JsonObject }

    private fun JsonObject.members(side: String) =
        ((this[side] as JsonObject)["members"] as JsonArray).map { it as JsonObject }

    private fun DataSource.run(sql: String) {
        connection.use { connection -> connection.createStatement().use { it.execute(sql) } }
    }

    /** Rewrites the saved battle, so what happens next does not depend on chance */
    private fun DataSource.rig(change: (BattleState) -> BattleState) {
        connection.use { connection ->
            val state = connection.createStatement().use { statement ->
                statement.executeQuery("SELECT state FROM battles").use {
                    it.next()
                    Json.decodeFromString<BattleState>(it.getString(1))
                }
            }
            connection.prepareStatement("UPDATE battles SET state = ?").use {
                it.setString(1, Json.encodeToString(change(state)))
                it.executeUpdate()
            }
        }
    }
}
