package dev.pokegame.battle

import dev.pokegame.support.bool
import dev.pokegame.support.copies
import dev.pokegame.support.describe
import dev.pokegame.support.importBody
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
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

class BattleRoutesTest {
    private val invalid = """400 {"error":"That action is not allowed","code":"INVALID_ACTION"}"""
    private val notFound = """404 {"error":"That battle does not exist"}"""
    private val over = """409 {"error":"That battle is over","code":"BATTLE_ENDED"}"""
    private val stale = """409 {"error":"That battle has moved on","code":"STALE_VERSION"}"""

    @Test
    fun `a session and a team are needed`() = withApi {
        val ash = registerAndGetToken("ash")

        assertEquals("""401 {"error":"login required"}""", postJson("/api/battles", """{"mode":"story"}""").describe())
        assertEquals("""401 {"error":"login required"}""", postJson("/api/battles/1/turn", "{}").describe())
        assertEquals("""409 {"error":"You need a team to battle","code":"NO_TEAM"}""", start(ash, "story").describe())
        assertEquals("""400 {"error":"mode must be story or arcade"}""", start(ash, "gym").describe())
    }

    @Test
    fun `a story battle is against a youngster with up to two Pokemon at first and cannot be fled`() = withApi {
        val ash = registerAndGetToken("ash")
        team(ash, listOf(25, 1, 4, 7))

        val response = start(ash, "story")
        val battle = response.jsonObject()

        assertEquals(HttpStatusCode.Created, response.status)
        assertEquals("story", battle.string("mode"))
        assertEquals(1, battle.int("version"))
        assertEquals(1, battle.int("turn"))
        assertEquals("CHOOSING", battle.string("phase"))
        assertEquals("YOUNGSTER", battle.string("trainer"))
        assertFalse(battle.bool("canFlee"))
        assertEquals(0, battle.int("streak"))
        assertFalse("outcome" in battle)
        assertEquals(4, battle.members("player").size)
        assertEquals(2, battle.members("rival").size)
        assertEquals(0, battle.int("runWins"))
        val own = battle.members("player").first()
        assertEquals(25, own.int("pokemonId"))
        assertEquals(5, own.int("level"))
        assertEquals(own.int("hp"), own.int("maxHp"))
        assertFalse(own.bool("confused"))
        assertFalse("status" in own)
        assertFalse("nickname" in own)
        assertTrue((own["moves"] as JsonArray).isNotEmpty())
        battle.members("rival").forEach {
            assertEquals(5, it.int("level"))
            assertEquals(JsonArray(emptyList()), it["moves"])
        }
        assertEquals(invalid, turn(ash, battle, """{"type":"flee"}""").describe())
    }

    @Test
    fun `an arcade battle is against one wild Pokemon that can be fled, which pays nothing`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        team(ash, listOf(25))
        // Whatever wild one comes, its ability cannot keep this one from fleeing
        database.run("UPDATE pokemon_copies SET ability = 'run-away'")
        val battle = start(ash, "arcade").jsonObject()

        assertFalse("trainer" in battle)
        assertTrue(battle.bool("canFlee"))
        assertEquals(0, battle.int("runWins"))
        assertEquals(1, battle.members("rival").size)
        assertTrue(battle.members("rival").single().int("level") in 3..7)

        val fled = turn(ash, battle, """{"type":"flee"}""").jsonObject()

        assertEquals(listOf("message", "end"), fled.eventTypes())
        val after = fled["battle"] as JsonObject
        assertEquals("ENDED", after.string("phase"))
        assertEquals("FLED", after.string("outcome"))
        assertEquals(0L, (fled["wallet"] as JsonObject).long("pokedollars"))
        assertEquals(0, (fled["reputation"] as JsonObject).int("points"))
        assertEquals(over, turn(ash, after, """{"type":"flee"}""").describe())
    }

    @Test
    fun `old versions, impossible actions and other users' battles are refused`() = withApi {
        val ash = registerAndGetToken("ash")
        val gary = registerAndGetToken("gary")
        team(ash, listOf(25))
        val battle = start(ash, "arcade").jsonObject()
        val path = "/api/battles/${battle.long("id")}/turn"
        val flee = """{"type":"flee"}"""

        assertEquals(notFound, turn(gary, battle, flee).describe())
        assertEquals(notFound, postJson("/api/battles/999/turn", """{"version":1,"action":$flee}""", ash).describe())
        assertEquals(notFound, postJson("/api/battles/x/turn", "{}", ash).describe())
        assertEquals(stale, postJson(path, """{"version":7,"action":$flee}""", ash).describe())
        assertEquals(invalid, postJson(path, """{"version":1}""", ash).describe())
        assertEquals(invalid, turn(ash, battle, """{"type":"move","move":"splash"}""").describe())
        assertEquals(invalid, turn(ash, battle, """{"type":"switch","index":0}""").describe())

        // Starting another one forgets this one
        val next = start(ash, "arcade").jsonObject()
        assertNotEquals(battle.long("id"), next.long("id"))
        assertEquals(notFound, turn(ash, battle, flee).describe())
    }

    @Test
    fun `starting tells the entry abilities and every member its modified stats`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        team(ash, listOf(25))
        database.run("UPDATE pokemon_copies SET ability = 'intimidate'")

        val battle = start(ash, "arcade").jsonObject()

        val own = (battle["events"] as JsonArray).map { it as JsonObject }
            .first { it.string("type") == "ability" && it.string("side") == "PLAYER" }
        assertEquals("intimidate", own.string("ability"))
        assertEquals(25, own.int("pokemonId"))
        assertFalse("ability" in battle.members("player").single())

        database.rig { state ->
            state.withPlayer { it.copy(stages = mapOf(Stat.ATTACK to -1, Stat.SPEED to 2, Stat.DEFENSE to 0)) }
        }
        val stages = current(ash, "arcade").jsonObject().members("player").single()["stages"]

        assertEquals("""{"ATTACK":-1,"SPEED":2}""", stages.toString())
    }

    @Test
    fun `winning saves the experience, level and evolution of the copy and pays`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        team(ash, listOf(CHARMANDER))
        database.run("UPDATE pokemon_copies SET level = 15, moves = 'swift'")
        val battle = start(ash, "story").jsonObject()
        database.rig { state ->
            val rival = combatant(pokemon(RATTATA, 40, "tackle")).copy(hp = 1)
            state.withPlayer { it.copy(stats = it.stats.copy(speed = 999)) }.copy(rival = Team(listOf(rival)))
        }

        val result = turn(ash, battle, """{"type":"move","move":"swift"}""").jsonObject()

        assertEquals(
            listOf("move", "damage", "fainted", "experience", "levelUp", "evolution", "rewards", "end"),
            result.eventTypes().filter { it != "effectiveness" && it != "critical" },
        )
        val events = (result["events"] as JsonArray).map { it as JsonObject }
        val experience = events.single { it.string("type") == "experience" }
        val rewards = events.single { it.string("type") == "rewards" }
        val after = result["battle"] as JsonObject
        assertEquals("WON", after.string("outcome"))
        assertEquals(2, after.int("version"))
        assertEquals(1, after.int("streak"))
        // ceil((8 + 0.15 * 40) * 1.5) reputation and ceil(10 + 0.5 * 40) money (a bug catcher)
        assertEquals(21, rewards.int("reputation"))
        assertEquals(30, rewards.int("money"))
        assertEquals(30L, (result["wallet"] as JsonObject).long("pokedollars"))
        assertEquals(21, (result["reputation"] as JsonObject).int("points"))
        assertEquals(30L, client.get("/api/wallet") { bearerAuth(ash) }.jsonObject().long("pokedollars"))

        val saved = copies(ash).single()
        assertEquals(CHARMELEON, saved.int("pokemonId"))
        assertEquals(experience.int("level"), saved.int("level"))
        assertTrue(saved.int("level") > 15)
        assertEquals(experience.int("experience"), saved.int("experience"))

        // The next one keeps the streak
        assertEquals(1, start(ash, "story").jsonObject().int("streak"))
    }

    @Test
    fun `an item is taken into the battle, spent for the rest of it and still held afterwards`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        team(ash, listOf(CHARMANDER))
        database.run("UPDATE pokemon_copies SET held_item = 'fire-gem', moves = 'ember', ability = 'none', level = 50")
        val ember = """{"type":"move","move":"ember"}"""
        fun JsonObject.held(side: String) = members(side).map { it["heldItem"]?.let { _ -> it.string("heldItem") } }

        val battle = start(ash, "story").jsonObject()
        assertEquals(listOf<String?>("fire-gem"), battle.held("player"))
        val rival = pokemon(143, 100, "splash").copy(heldItem = "charcoal")
        database.rig { state -> state.copy(rival = Team(listOf(combatant(rival)))) }
        // What changes in the bag does nothing to a battle that has started
        database.run("UPDATE pokemon_copies SET held_item = 'charcoal'")

        val first = turn(ash, battle, ember).jsonObject()
        val item = (first["events"] as JsonArray).map { it as JsonObject }.single { it.string("type") == "item" }
        assertEquals("PLAYER 4 fire-gem", "${item.string("side")} ${item.int("pokemonId")} ${item.string("item")}")
        assertTrue(item.bool("spent"))
        assertFalse("charcoal" in first.toString())

        val reloaded = current(ash, "story").jsonObject()
        assertEquals(listOf<String?>(null), reloaded.held("player"))
        assertEquals(listOf<String?>(null), reloaded.held("rival"))
        assertFalse("item" in turn(ash, reloaded, ember).jsonObject().eventTypes())

        database.run("UPDATE pokemon_copies SET held_item = 'fire-gem'")
        database.rig { state -> state.withRival { it.copy(hp = 1) } }
        val last = turn(ash, current(ash, "story").jsonObject(), ember).jsonObject()
        assertEquals("WON", (last["battle"] as JsonObject).string("outcome"))
        assertEquals("fire-gem", copies(ash).single().string("heldItem"))
        assertEquals(listOf<String?>("fire-gem"), start(ash, "story").jsonObject().held("player"))
    }

    @Test
    fun `losing a story battle or leaving it halfway ends the streak`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        team(ash, listOf(25))
        database.run("INSERT INTO reputation (user_id, battle_streak) SELECT id, 4 FROM users")

        assertEquals(4, start(ash, "story").jsonObject().int("streak"))
        // An arcade one in its place leaves the story one halfway
        assertEquals(0, start(ash, "arcade").jsonObject().int("streak"))
        assertEquals(0, start(ash, "story").jsonObject().int("streak"))

        // Leaving an arcade one does not
        start(ash, "arcade")
        database.run("UPDATE reputation SET battle_streak = 4")
        val story = start(ash, "story").jsonObject()
        assertEquals(4, story.int("streak"))

        database.rig { state ->
            val rival = combatant(pokemon(RATTATA, 40, "swift"))
            state.withPlayer { it.copy(hp = 1) }
                .copy(rival = Team(listOf(rival.copy(stats = rival.stats.copy(speed = 999)))))
        }
        val lost = turn(ash, story, firstMove(story, 0)).jsonObject()

        val after = lost["battle"] as JsonObject
        assertEquals("LOST", after.string("outcome"))
        assertEquals(0, after.int("streak"))
        assertEquals(0L, (lost["wallet"] as JsonObject).long("pokedollars"))
        assertEquals(5, copies(ash).single().int("level"))
    }

    @Test
    fun `a story rival grows with the reputation and the streak`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        team(ash, listOf(25, 1, 4, 7))
        database.run("INSERT INTO reputation (user_id, battle_streak) SELECT id, 15 FROM users")

        val battle = start(ash, "story").jsonObject()

        // Strength 5 + 15 = 20 is hard: a hiker with up to four Pokémon, 3 levels above
        assertEquals("HIKER", battle.string("trainer"))
        assertEquals(4, battle.members("rival").size)
        battle.members("rival").forEach { assertEquals(8, it.int("level")) }
    }

    @Test
    fun `an arcade series counts the battles won in a row and is ranked when it ends`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        team(ash, listOf(CHARMANDER))
        // Whatever wild one comes, its ability cannot keep this one from fleeing
        database.run("UPDATE pokemon_copies SET level = 15, moves = 'swift', ability = 'run-away'")
        val won = """{"type":"move","move":"swift"}"""
        var battle = start(ash, "arcade").jsonObject()

        repeat(2) { round ->
            database.rig { state ->
                val rival = combatant(pokemon(RATTATA, 5, "tackle")).copy(hp = 1)
                state.withPlayer { it.copy(stats = it.stats.copy(speed = 999)) }.copy(rival = Team(listOf(rival)))
            }
            val after = turn(ash, battle, won).jsonObject()["battle"] as JsonObject
            assertEquals("WON", after.string("outcome"))
            assertEquals(round + 1, after.int("runWins"))
            assertEquals(0, after.int("streak"))
            battle = start(ash, "arcade").jsonObject()
            assertEquals(round + 1, battle.int("runWins"))
        }
        assertEquals(emptyList(), ranking(ash))

        val fled = turn(ash, battle, """{"type":"flee"}""").jsonObject()["battle"] as JsonObject

        assertEquals(2, fled.int("runWins"))
        assertEquals(listOf(2), ranking(ash))
        assertEquals(0, start(ash, "arcade").jsonObject().int("runWins"))
    }

    @Test
    fun `leaving a series for the story ranks it and only a better one replaces the record`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        team(ash, listOf(CHARMANDER))
        // Whatever wild one comes, its ability cannot keep this one from fleeing
        database.run("UPDATE pokemon_copies SET ability = 'run-away'")
        database.run("UPDATE pokemon_copies SET level = 15, moves = 'swift'")
        var battle = start(ash, "arcade").jsonObject()
        database.rig { state ->
            val rival = combatant(pokemon(RATTATA, 5, "tackle")).copy(hp = 1)
            state.withPlayer { it.copy(stats = it.stats.copy(speed = 999)) }.copy(rival = Team(listOf(rival)))
        }
        turn(ash, battle, """{"type":"move","move":"swift"}""")

        val story = start(ash, "story").jsonObject()

        assertEquals(0, story.int("runWins"))
        assertEquals(listOf(1), ranking(ash))

        // A shorter series later does not lower it
        battle = start(ash, "arcade").jsonObject()
        turn(ash, battle, """{"type":"flee"}""")
        start(ash, "arcade")
        assertEquals(listOf(1), ranking(ash))
    }

    @Test
    fun `a fainted Pokemon is replaced before anything else, and a released copy is skipped`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        team(ash, listOf(25, 1))
        val battle = start(ash, "arcade").jsonObject()
        database.rig { state ->
            val rival = combatant(pokemon(RATTATA, 5, "swift"))
            state.copy(
                player = state.player.copy(members = state.player.members.map { it.copy(hp = 1) }),
                rival = Team(listOf(rival.copy(stats = rival.stats.copy(speed = 999)))),
            )
        }

        val down = turn(ash, battle, firstMove(battle, 0)).jsonObject()
        val waiting = down["battle"] as JsonObject

        assertEquals("REPLACING", waiting.string("phase"))
        assertFalse("wallet" in down)
        assertFalse("reputation" in down)
        assertEquals(invalid, turn(ash, waiting, """{"type":"flee"}""").describe())

        val replaced = turn(ash, waiting, """{"type":"switch","index":1}""").jsonObject()

        assertEquals(listOf("switch"), replaced.eventTypes())
        val choosing = replaced["battle"] as JsonObject
        assertEquals("CHOOSING", choosing.string("phase"))

        database.run("DELETE FROM pokemon_copies")
        val fled = turn(ash, choosing, """{"type":"flee"}""")
        assertEquals(HttpStatusCode.OK, fled.status)
        assertTrue(copies(ash).isEmpty())
    }

    @Test
    fun `the response tells the disabled moves, the transformation and the forced switch`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        team(ash, listOf(132, 25))
        // With Imposter it would already come out transformed
        database.run("UPDATE pokemon_copies SET moves = 'transform', ability = 'limber' WHERE pokemon_id = 132")
        val battle = start(ash, "arcade").jsonObject()
        // A Diglett
        val digger = combatant(pokemon(50, 3, "splash").copy(ability = "arena-trap"))
        database.rig { state -> state.copy(rival = Team(listOf(digger))) }
        assertTrue(current(ash, "arcade").jsonObject().members("player").first().bool("trapped"))

        database.rig { state -> state.copy(rival = Team(listOf(combatant(pokemon(RATTATA, 3, "splash"))))) }
        val first = current(ash, "arcade").jsonObject().members("player").first()
        assertFalse(first.bool("trapped"))
        assertFalse("transformedInto" in first)
        assertFalse(((first["moves"] as JsonArray).single() as JsonObject).bool("disabled"))

        val result = turn(ash, battle, """{"type":"move","move":"transform"}""").jsonObject()
        val after = result["battle"] as JsonObject
        val ditto = after.members("player").first()

        assertEquals(19, (ditto["transformedInto"] as JsonObject).int("pokemonId"))
        assertEquals(132, ditto.int("pokemonId"))
        assertEquals(5, ((ditto["moves"] as JsonArray).single() as JsonObject).int("maxPp"))
        val events = (result["events"] as JsonArray).map { it as JsonObject }
        assertEquals(19, events.single { it.string("type") == "transform" }.int("pokemonId"))

        database.rig { state -> state.withPlayer { it.copy(moves = listOf(BattleMove("teleport", 5, 5))) } }
        val gone = turn(ash, after, """{"type":"move","move":"teleport"}""").jsonObject()["battle"] as JsonObject

        assertEquals("REPLACING", gone.string("phase"))
        assertTrue(gone.members("player").first().int("hp") > 0)
    }

    @Test
    fun `a blocked move is told with its reason, also after a reload, and refused`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        team(ash, listOf(25))
        database.run("UPDATE pokemon_copies SET moves = 'growl,thunder-shock', ability = 'static'")
        val battle = start(ash, "arcade").jsonObject()
        fun moves(battle: JsonObject) =
            (battle.members("player").first()["moves"] as JsonArray).map { it as JsonObject }
        assertTrue(moves(battle).none { "block" in it })

        database.rig { state -> state.withPlayer { it.copy(tauntTurns = 2) } }
        val (growl, shock) = moves(current(ash, "arcade").jsonObject())
        assertTrue(growl.bool("disabled"))
        assertEquals("""{"reason":"TAUNTED","turns":2}""", growl["block"].toString())
        assertFalse(shock.bool("disabled"))
        assertFalse("block" in shock)
        assertEquals(HttpStatusCode.BadRequest, turn(ash, battle, """{"type":"move","move":"growl"}""").status)

        database.rig { state -> state.withPlayer { it.copy(tauntTurns = 0, encored = Encored("growl", 3)) } }
        val (repeated, other) = moves(current(ash, "arcade").jsonObject())
        assertFalse(repeated.bool("disabled"))
        assertEquals("""{"reason":"ENCORED","turns":3,"move":"growl"}""", other["block"].toString())

        database.rig { state -> state.withPlayer { it.copy(encored = null, held = true) } }
        val held = current(ash, "arcade").jsonObject()
        assertTrue(held.members("player").first().bool("trapped"))
        assertFalse(held.bool("canFlee"))
        assertEquals(HttpStatusCode.BadRequest, turn(ash, battle, """{"type":"flee"}""").status)
    }

    @Test
    fun `an unfinished battle can be had back, only by its owner and in its mode`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val gary = registerAndGetToken("gary")
        team(ash, listOf(25))
        // Whatever wild one comes, its ability cannot keep this one from fleeing
        database.run("UPDATE pokemon_copies SET ability = 'run-away'")

        assertEquals("""401 {"error":"login required"}""", client.get("/api/battles/current?mode=story").describe())
        assertEquals("""400 {"error":"mode must be story or arcade"}""", current(ash, "gym").describe())
        assertEquals(notFound, current(ash, "arcade").describe())

        val battle = start(ash, "arcade").jsonObject()
        // The entry abilities are only told when it starts
        assertEquals(JsonObject(battle - "events"), current(ash, "arcade").jsonObject())
        assertEquals(notFound, current(ash, "story").describe())
        assertEquals(notFound, current(gary, "arcade").describe())

        turn(ash, battle, """{"type":"flee"}""")
        assertEquals(notFound, current(ash, "arcade").describe())
    }

    @Test
    fun `giving up a story battle ends the streak and saves nothing else`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val gary = registerAndGetToken("gary")
        team(ash, listOf(25))
        val battle = start(ash, "story").jsonObject()
        database.run("INSERT INTO reputation (user_id, battle_streak) SELECT id, 4 FROM users WHERE username = 'ash'")
        val before = copies(ash)

        assertEquals("""401 {"error":"login required"}""", client.delete("/api/battles/1").describe())
        assertEquals(notFound, abandon(gary, battle).describe())
        assertEquals(notFound, client.delete("/api/battles/x") { bearerAuth(ash) }.describe())
        assertEquals(HttpStatusCode.NoContent, abandon(ash, battle).status)

        assertEquals(notFound, current(ash, "story").describe())
        assertEquals(notFound, abandon(ash, battle).describe())
        assertEquals(before, copies(ash))
        assertEquals(0, start(ash, "story").jsonObject().int("streak"))
    }

    @Test
    fun `giving up an arcade battle ranks the series, and a finished one is left as it is`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        team(ash, listOf(25))
        // Whatever wild one comes, its ability cannot keep this one from fleeing
        database.run("UPDATE pokemon_copies SET ability = 'run-away'")
        val battle = start(ash, "arcade").jsonObject()
        database.run("UPDATE battles SET run_wins = 3")

        assertEquals(HttpStatusCode.NoContent, abandon(ash, battle).status)
        assertEquals(listOf(3), ranking(ash))

        val next = start(ash, "arcade").jsonObject()
        assertEquals(0, next.int("runWins"))
        val fled = turn(ash, next, """{"type":"flee"}""").jsonObject()["battle"] as JsonObject
        assertEquals(HttpStatusCode.NoContent, abandon(ash, fled).status)
        assertEquals(over, turn(ash, fled, """{"type":"flee"}""").describe())
    }

    private suspend fun ApplicationTestBuilder.current(token: String, mode: String) =
        client.get("/api/battles/current?mode=$mode") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.abandon(token: String, battle: JsonObject) =
        client.delete("/api/battles/${battle.long("id")}") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.start(token: String, mode: String) =
        postJson("/api/battles", """{"mode":"$mode"}""", token)

    private suspend fun ApplicationTestBuilder.turn(token: String, battle: JsonObject, action: String): HttpResponse =
        postJson(
            "/api/battles/${battle.long("id")}/turn",
            """{"version":${battle.int("version")},"action":$action}""",
            token,
        )

    /** Imports level 5 copies of those species and makes them the team */
    private suspend fun ApplicationTestBuilder.team(token: String, species: List<Int>) {
        postJson("/api/captures/import", importBody(species), token)
        val ids = copies(token).map { it.long("id") }
        client.put("/api/captures/team") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"copyIds":${ids.joinToString(",", "[", "]")}}""")
        }
    }

    private suspend fun ApplicationTestBuilder.ranking(token: String): List<Int> {
        val response = client.get("/api/arcade/ranking?game=battle") { bearerAuth(token) }.jsonObject()
        return (response["entries"] as JsonArray).map { (it as JsonObject).int("bestStreak") }
    }

    private suspend fun ApplicationTestBuilder.copies(token: String) =
        client.get("/api/captures/copies") { bearerAuth(token) }.jsonObject().copies()

    private fun JsonObject.members(side: String) =
        ((this[side] as JsonObject)["members"] as JsonArray).map { it as JsonObject }

    private fun firstMove(battle: JsonObject, member: Int): String {
        val moves = battle.members("player")[member]["moves"] as JsonArray
        return """{"type":"move","move":"${(moves.first() as JsonObject).string("id")}"}"""
    }

    private fun JsonObject.eventTypes() = (this["events"] as JsonArray).map { (it as JsonObject).string("type") }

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
