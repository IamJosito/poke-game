package dev.pokegame.battle

import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.captures.BOXES
import dev.pokegame.captures.BOX_SIZE
import dev.pokegame.captures.NewPokemon
import dev.pokegame.pokedex.Pokedex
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
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val NINCADA = 290
private const val NINJASK = 291
private const val SHEDINJA = 292
private const val SWIFT = """{"type":"move","move":"swift"}"""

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
        assertEquals("""400 {"error":"mode must be story, arcade, wild, gym, league, tournament or weekly"}""", start(ash, "tower").describe())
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
        // ceil((8 + 0.15 * 40) * 1.5 * 1.5) reputation and ceil(12 + 0.5 * 40) money (a bug catcher)
        assertEquals(32, rewards.int("reputation"))
        assertEquals(32, rewards.int("money"))
        assertEquals(32L, (result["wallet"] as JsonObject).long("pokedollars"))
        assertEquals(32, (result["reputation"] as JsonObject).int("points"))
        assertEquals(32L, client.get("/api/wallet") { bearerAuth(ash) }.jsonObject().long("pokedollars"))

        val saved = copies(ash).single()
        assertEquals(CHARMELEON, saved.int("pokemonId"))
        assertEquals(experience.int("level"), saved.int("level"))
        assertTrue(saved.int("level") > 15)
        assertEquals(experience.int("experience"), saved.int("experience"))

        // The next one keeps the streak
        assertEquals(1, start(ash, "story").jsonObject().int("streak"))
    }

    @Test
    fun `a win against a trainer counts in the streak that multiplies it, and tells the tier it reaches`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        team(ash, listOf(CHARMANDER))
        database.run("UPDATE pokemon_copies SET level = 15, moves = 'swift'")
        database.run("INSERT INTO reputation (user_id, level, battle_streak) SELECT id, 1, 2 FROM users")
        val battle = start(ash, "story").jsonObject()
        database.rig { state ->
            val rival = combatant(pokemon(RATTATA, 40, "tackle")).copy(hp = 1)
            state.withPlayer { it.copy(stats = it.stats.copy(speed = 999)) }.copy(rival = Team(listOf(rival)))
        }

        val result = turn(ash, battle, """{"type":"move","move":"swift"}""").jsonObject()

        assertEquals("""{"multiplier":20,"streak":3,"tierUp":true}""", result["reputationBoost"].toString())
        // 21 by 2
        val rewards = (result["events"] as JsonArray).map { it as JsonObject }.single { it.string("type") == "rewards" }
        assertEquals(42, rewards.int("reputation"))
        assertEquals(42, client.get("/api/reputation") { bearerAuth(ash) }.jsonObject().int("points"))
    }

    /** The last turn of a battle that the Nincada of the team wins, about to become a Ninjask at level 20 */
    private suspend fun ApplicationTestBuilder.nincadaWins(token: String, database: DataSource): Pair<JsonObject, JsonObject> {
        database.run(
            "UPDATE pokemon_copies SET level = 19, experience = ${Pokedex.experienceToNext(NINCADA, 19, 0) - 1}, moves = 'swift', " +
                "nature = 'jolly', shiny = TRUE, nickname = 'Bug', attack_points = 5, held_item = 'fire-gem' WHERE pokemon_id = $NINCADA",
        )
        val battle = start(token, "story").jsonObject()
        database.rig { state ->
            val rival = combatant(pokemon(RATTATA, 2, "tackle")).copy(hp = 1)
            state.withPlayer { it.copy(stats = it.stats.copy(speed = 999)) }.copy(rival = Team(listOf(rival)))
        }
        return battle to turn(token, battle, SWIFT).jsonObject()
    }

    private fun JsonObject.evolution() = (this["events"] as JsonArray).map { it as JsonObject }.single { it.string("type") == "evolution" }

    @Test
    fun `a Nincada that evolves leaves a Shedinja in the Boxes, once`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        team(ash, listOf(NINCADA))
        val (battle, last) = nincadaWins(ash, database)

        assertEquals(listOf(NINCADA, NINJASK, SHEDINJA), last.evolution().run { listOf(int("from"), int("to"), int("shed")) })
        val (ninjask, shedinja) = copies(ash).sortedBy { it.int("pokemonId") }
        assertEquals(NINJASK to 20, ninjask.int("pokemonId") to ninjask.int("level"))
        assertEquals("fire-gem", ninjask.string("heldItem"))
        assertEquals(SHEDINJA to 20, shedinja.int("pokemonId") to shedinja.int("level"))
        assertEquals(listOf("jolly", "wonder-guard", "ash"), listOf("nature", "ability", "originalTrainer").map(shedinja::string))
        assertTrue(shedinja.bool("shiny"))
        assertEquals(0 to 1, shedinja.int("experience") to (shedinja["stats"] as JsonObject).int("hp"))
        assertEquals(66, shedinja.int("freeStatPoints"))
        for (none in listOf("teamSlot", "nickname", "heldItem", "gender")) assertEquals(JsonNull, shedinja[none], none)
        assertEquals(1, shedinja.int("box"))
        val moves = (shedinja["moves"] as JsonArray).map { (it as JsonObject).string("id") }
        assertEquals(Pokedex.movesAt(SHEDINJA, 20), moves)
        // It is in the Pokédex, and paid nothing: only the battle did
        val caught = (client.get("/api/captures") { bearerAuth(ash) }.jsonObject()["captures"] as JsonArray).map { (it as JsonObject).int("pokemonId") }
        assertEquals(setOf(NINJASK, SHEDINJA), caught.toSet())
        val rewards = (last["events"] as JsonArray).map { it as JsonObject }.single { it.string("type") == "rewards" }
        assertEquals(rewards.int("money").toLong(), client.get("/api/wallet") { bearerAuth(ash) }.jsonObject().long("pokedollars"))
        assertEquals(rewards.int("reputation"), (last["reputation"] as JsonObject).int("points"))

        // Neither asking again nor reloading gives another one
        assertEquals(HttpStatusCode.Conflict, turn(ash, battle, SWIFT).status)
        assertEquals(HttpStatusCode.Conflict, turn(ash, last["battle"] as JsonObject, SWIFT).status)
        current(ash, "story")
        assertEquals(2, copies(ash).size)
    }

    @Test
    fun `without room in the Boxes there is no Shedinja, and it evolves all the same`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        team(ash, listOf(NINCADA))
        giveCopies(ash, List(BOXES * BOX_SIZE) { RATTATA })
        val (_, last) = nincadaWins(ash, database)

        assertEquals(NINJASK, last.evolution().int("to"))
        assertFalse("shed" in last.evolution())
        assertEquals(setOf(NINJASK, RATTATA), copies(ash).map { it.int("pokemonId") }.toSet())
        assertEquals(1 + BOXES * BOX_SIZE, copies(ash).size)
    }

    @Test
    fun `nobody else leaves anything behind`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        team(ash, listOf(CHARMANDER))
        database.run("UPDATE pokemon_copies SET level = 15, experience = ${Pokedex.experienceToNext(CHARMANDER, 15, 0) - 1}, moves = 'swift'")
        val battle = start(ash, "story").jsonObject()
        database.rig { state -> state.withPlayer { it.copy(stats = it.stats.copy(speed = 999)) }.copy(rival = Team(listOf(combatant(pokemon(RATTATA, 2, "tackle")).copy(hp = 1)))) }

        assertFalse("shed" in turn(ash, battle, SWIFT).jsonObject().evolution())
        assertEquals(listOf(CHARMELEON), copies(ash).map { it.int("pokemonId") })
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
            val answer = turn(ash, battle, won).jsonObject()
            // The wins of the series are the streak of the Arcade
            assertEquals("""{"multiplier":15,"streak":${round + 1},"tierUp":false}""", answer["reputationBoost"].toString())
            val after = answer["battle"] as JsonObject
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
        assertEquals("""400 {"error":"mode must be story, arcade, wild, gym, league, tournament or weekly"}""", current(ash, "tower").describe())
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
        assertEquals("""200 {"berries":[]}""", abandon(ash, battle).describe())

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

        assertEquals("""200 {"berries":[]}""", abandon(ash, battle).describe())
        assertEquals(listOf(3), ranking(ash))

        val next = start(ash, "arcade").jsonObject()
        assertEquals(0, next.int("runWins"))
        val fled = turn(ash, next, """{"type":"flee"}""").jsonObject()["battle"] as JsonObject
        assertEquals("""200 {"berries":[]}""", abandon(ash, fled).describe())
        assertEquals(over, turn(ash, fled, """{"type":"flee"}""").describe())
    }

    /** Charmander, holding a Sitrus Berry with [inBag] more, about to eat it in a battle it does not end */
    private suspend fun ApplicationTestBuilder.hungry(database: DataSource, inBag: Int, mode: String = "story"): Pair<String, JsonObject> {
        val ash = registerAndGetToken("ash")
        team(ash, listOf(CHARMANDER))
        database.run("UPDATE pokemon_copies SET held_item = 'sitrus-berry', moves = 'splash,ember', ability = 'run-away', level = 50")
        database.setBag(inBag)
        val battle = start(ash, mode).jsonObject()
        database.starve()
        return ash to battle
    }

    private fun DataSource.setBag(quantity: Int, berry: String = "sitrus-berry") = run(
        "INSERT INTO inventory_items (user_id, item_id, quantity) SELECT id, '$berry', $quantity FROM users " +
            "ON CONFLICT (user_id, item_id) DO UPDATE SET quantity = $quantity",
    )

    /** Leaves the player with half its HP in front of one that does nothing */
    private fun DataSource.starve() = rig { state ->
        state.withPlayer { it.copy(hp = it.stats.hp / 2) }.copy(rival = Team(listOf(combatant(pokemon(143, 100, "splash")))))
    }

    private fun JsonObject.holding(): String? = this["heldItem"]?.jsonPrimitive?.contentOrNull

    /** What the only copy holds and the berries in the bag */
    private suspend fun ApplicationTestBuilder.held(token: String): Pair<String?, Int> {
        val bag = client.get("/api/held-items") { bearerAuth(token) }.jsonObject()["items"] as JsonArray
        val left = bag.map { it as JsonObject }.find { it.string("id") == "sitrus-berry" }?.int("quantity") ?: 0
        val copy = copies(token).first()
        return copy.holding() to left
    }

    private fun JsonObject.berries() = (this["berries"] as JsonArray).toString()
    private val splash = """{"type":"move","move":"splash"}"""
    private val ember = """{"type":"move","move":"ember"}"""

    @Test
    fun `a berry is gone as soon as it is eaten, and the last turn tells whether it holds another`() = withApi { database ->
        val (ash, battle) = hungry(database, inBag = 1)
        val first = turn(ash, battle, splash).jsonObject()
        assertTrue("item" in first.eventTypes())
        assertFalse("berries" in first)
        assertEquals(null to 1, held(ash))
        // Asked for twice, it is only spent once
        assertEquals(stale, turn(ash, battle, splash).describe())
        val reloaded = current(ash, "story").jsonObject()
        assertEquals("sitrus-berry", reloaded.members("player").single().string("spentItem"))
        assertEquals(null to 1, held(ash))

        database.rig { state -> state.withRival { it.copy(hp = 1) } }
        val won = turn(ash, reloaded, ember).jsonObject()
        assertEquals("""[{"index":0,"berry":"sitrus-berry","left":0,"holds":true}]""", won.berries())
        assertEquals("sitrus-berry" to 0, held(ash))
        // It is over: giving it up now replaces nothing
        assertEquals("""200 {"berries":[]}""", abandon(ash, won["battle"] as JsonObject).describe())

        // The last one
        val next = start(ash, "story").jsonObject()
        assertEquals("sitrus-berry", next.members("player").single().string("heldItem"))
        database.starve()
        turn(ash, next, splash)
        database.rig { state -> state.withRival { it.copy(hp = 1) } }
        val last = turn(ash, current(ash, "story").jsonObject(), ember).jsonObject()
        assertEquals("""[{"index":0,"berry":"sitrus-berry","left":0,"holds":false}]""", last.berries())
        assertEquals(null to 0, held(ash))
    }

    @Test
    fun `an item that is not a berry stays spent for the whole battle, also after a reload, and is back in the next one`() = withApi { database ->
        val (ash, battle) = hungry(database, inBag = 0)
        fun lose(item: String) = database.run("UPDATE pokemon_copies SET held_item = '$item'")
        lose("berry-juice")
        database.rig { state -> state.withPlayer { it.copy(heldItem = "berry-juice") } }
        assertTrue("item" in turn(ash, battle, splash).jsonObject().eventTypes())
        val reloaded = current(ash, "story").jsonObject()
        val holder = reloaded.members("player").single()
        assertEquals(null to "berry-juice", holder.holding() to holder.string("spentItem"))

        // As hungry as before, there is nothing left to drink
        database.starve()
        assertFalse("item" in turn(ash, reloaded, splash).jsonObject().eventTypes())
        database.rig { state -> state.withRival { it.copy(hp = 1) } }
        val won = turn(ash, current(ash, "story").jsonObject(), ember).jsonObject()
        assertEquals("[]", won.berries())
        assertEquals("berry-juice", held(ash).first)
        assertEquals("berry-juice", start(ash, "story").jsonObject().members("player").single().string("heldItem"))
    }

    @Test
    fun `a Sticky Barb that ends up on the rival is still of its owner`() = withApi { database ->
        val (ash, battle) = hungry(database, inBag = 0)
        database.run("UPDATE pokemon_copies SET held_item = 'sticky-barb'")
        database.rig { state ->
            state.withPlayer { it.copy(heldItem = "sticky-barb") }
                .copy(rival = Team(listOf(combatant(pokemon(143, 5, "tackle", "tackle")))))
        }
        turn(ash, battle, splash)
        val stuck = current(ash, "story").jsonObject()
        assertEquals(null, stuck.members("player").single().holding())
        assertEquals("sticky-barb", stuck.members("rival").single().holding())
        assertEquals("sticky-barb", held(ash).first)
        abandon(ash, stuck)
        assertEquals("sticky-barb", held(ash).first)
    }

    @Test
    fun `giving up or starting another battle also spends and replaces the berry`() = withApi { database ->
        val (ash, battle) = hungry(database, inBag = 3)
        turn(ash, battle, splash)
        assertEquals("""200 {"berries":[{"index":0,"berry":"sitrus-berry","left":2,"holds":true}]}""", abandon(ash, battle).describe())
        assertEquals("sitrus-berry" to 2, held(ash))
        assertEquals(notFound, abandon(ash, battle).describe())
        assertEquals("sitrus-berry" to 2, held(ash))

        val left = start(ash, "story").jsonObject()
        database.starve()
        turn(ash, left, splash)
        // It goes into the new one already holding another
        val next = start(ash, "arcade").jsonObject()
        assertEquals("sitrus-berry", next.members("player").single().string("heldItem"))
        assertEquals("sitrus-berry" to 1, held(ash))
        // Nothing was eaten in this one
        assertEquals("""200 {"berries":[]}""", abandon(ash, next).describe())
        assertEquals("sitrus-berry" to 1, held(ash))
    }

    @Test
    fun `losing or fleeing replaces it as well, and so does each battle of a series`() = withApi { database ->
        val (ash, battle) = hungry(database, inBag = 5, mode = "arcade")
        turn(ash, battle, splash)
        database.rig { state -> state.withRival { it.copy(hp = 1) } }
        assertEquals("WON", (turn(ash, current(ash, "arcade").jsonObject(), ember).jsonObject()["battle"] as JsonObject).string("outcome"))
        assertEquals("sitrus-berry" to 4, held(ash))

        val second = start(ash, "arcade").jsonObject()
        assertEquals(1, second.int("runWins"))
        database.starve()
        turn(ash, second, splash)
        database.rig { state -> state.withPlayer { it.copy(hp = 1) }.withRival { it.copy(moves = combatant(pokemon(143, 100, "swift")).moves) } }
        val lost = turn(ash, current(ash, "arcade").jsonObject(), splash).jsonObject()
        assertEquals("""[{"index":0,"berry":"sitrus-berry","left":3,"holds":true}]""", lost.berries())

        val third = start(ash, "arcade").jsonObject()
        database.starve()
        turn(ash, third, splash)
        val fled = turn(ash, current(ash, "arcade").jsonObject(), """{"type":"flee"}""").jsonObject()
        assertEquals("""[{"index":0,"berry":"sitrus-berry","left":2,"holds":true}]""", fled.berries())
    }

    @Test
    fun `a berry taken off meanwhile comes from the bag, and with none there nothing is lost`() = withApi { database ->
        val (ash, battle) = hungry(database, inBag = 2)
        database.run("UPDATE pokemon_copies SET held_item = 'charcoal'")
        turn(ash, battle, splash)
        assertEquals("charcoal" to 1, held(ash))
        // What it holds now is kept
        assertEquals("""200 {"berries":[{"index":0,"berry":"sitrus-berry","left":1,"holds":false}]}""", abandon(ash, battle).describe())
        assertEquals("charcoal" to 1, held(ash))

        database.run("UPDATE pokemon_copies SET held_item = 'sitrus-berry'")
        val next = start(ash, "story").jsonObject()
        database.starve()
        database.run("UPDATE pokemon_copies SET held_item = NULL")
        database.setBag(0)
        turn(ash, next, splash)
        assertEquals(null to 0, held(ash))
        assertEquals("""200 {"berries":[{"index":0,"berry":"sitrus-berry","left":0,"holds":false}]}""", abandon(ash, next).describe())
    }

    @Test
    fun `it is not replaced when another one of the team holds the same, and a berry of a type is spent too`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        team(ash, listOf(CHARMANDER, SQUIRTLE))
        database.run("UPDATE pokemon_copies SET held_item = 'passho-berry', moves = 'splash', ability = 'none', level = 50 WHERE pokemon_id = 4")
        database.setBag(2, "passho-berry")
        val battle = start(ash, "story").jsonObject()
        val rival = combatant(pokemon(SQUIRTLE, 5, "water-gun"))
        database.rig { state -> state.copy(rival = Team(listOf(rival))) }
        // Water Gun never misses
        turn(ash, battle, splash)
        assertNull(copies(ash).first().holding())
        database.run("UPDATE pokemon_copies SET held_item = 'passho-berry' WHERE pokemon_id = 7")
        assertEquals("""200 {"berries":[{"index":0,"berry":"passho-berry","left":2,"holds":false}]}""", abandon(ash, battle).describe())
        assertNull(copies(ash).first().holding())
    }

    /** The rival, a Snorlax that uses only [move], does it to a Charmander with all its HP and its berry */
    private fun DataSource.face(move: String, item: String? = null, level: Int = 100) = rig { state ->
        state.withPlayer { it.copy(hp = it.stats.hp) }
            .copy(rival = Team(listOf(combatant(pokemon(143, level, move, move).copy(heldItem = item)))))
    }

    private suspend fun ApplicationTestBuilder.now(token: String, mode: String = "story") = current(token, mode).jsonObject()

    @Test
    fun `a berry had back is not lost, and one eaten again is lost only once`() = withApi { database ->
        val (ash, battle) = hungry(database, inBag = 1)
        val recycle = """{"type":"move","move":"recycle"}"""
        database.rig { state -> state.withPlayer { it.copy(moves = it.moves + BattleMove("recycle", 10, 10)) } }
        turn(ash, battle, splash)
        assertEquals(null to 1, held(ash))

        database.rig { state -> state.withPlayer { it.copy(hp = it.stats.hp) } }
        val back = turn(ash, now(ash), recycle).jsonObject()
        assertTrue("itemMoved" in back.eventTypes())
        assertEquals("sitrus-berry" to 1, held(ash))

        database.starve()
        turn(ash, now(ash), splash)
        assertEquals(null to 1, held(ash))
        database.rig { state -> state.withPlayer { it.copy(hp = it.stats.hp) } }
        turn(ash, now(ash), recycle)
        assertEquals("""200 {"berries":[]}""", abandon(ash, now(ash)).describe())
        assertEquals("sitrus-berry" to 1, held(ash))

        val next = start(ash, "story").jsonObject()
        database.starve()
        turn(ash, next, splash)
        assertEquals("""200 {"berries":[{"index":0,"berry":"sitrus-berry","left":0,"holds":true}]}""", abandon(ash, now(ash)).describe())
        assertEquals("sitrus-berry" to 0, held(ash))
    }

    @Test
    fun `a berry that could not be taken from the user is not given back either`() = withApi { database ->
        val (ash, battle) = hungry(database, inBag = 0)
        // Used up somewhere else once the battle had started
        database.run("UPDATE pokemon_copies SET held_item = NULL")
        database.rig { state -> state.withPlayer { it.copy(moves = it.moves + BattleMove("recycle", 10, 10)) } }
        turn(ash, battle, splash)
        database.rig { state -> state.withPlayer { it.copy(hp = it.stats.hp) } }
        turn(ash, now(ash), """{"type":"move","move":"recycle"}""")
        assertEquals("sitrus-berry", now(ash).members("player").single().holding())
        assertEquals(null to 0, held(ash))
    }

    @Test
    fun `a berry stolen, eaten or burnt by the rival comes back at the end`() = withApi { database ->
        val (ash, first) = hungry(database, inBag = 2)
        var battle = first
        for (move in listOf("thief", "bug-bite", "incinerate", "knock-off", "trick")) {
            database.face(move, level = 5)
            turn(ash, battle, splash)
            assertEquals(null, now(ash).members("player").single().holding(), move)
            assertEquals("sitrus-berry" to 2, held(ash), move)
            // The thief leaves with it, and it is still of its owner
            assertEquals("""200 {"berries":[]}""", abandon(ash, now(ash)).describe(), move)
            assertEquals("sitrus-berry" to 2, held(ash), move)
            battle = start(ash, "story").jsonObject()
        }
    }

    @Test
    fun `one thrown at the rival is lost, and eating that of the rival costs nothing`() = withApi { database ->
        val (ash, battle) = hungry(database, inBag = 0)
        database.face("splash")
        database.rig { state -> state.withPlayer { it.copy(moves = listOf(BattleMove("fling", 10, 10), BattleMove("bug-bite", 20, 20))) } }
        turn(ash, battle, """{"type":"move","move":"fling"}""")
        assertEquals(null to 0, held(ash))
        database.rig { state -> state.withRival { it.copy(heldItem = "oran-berry") } }
        val bitten = turn(ash, now(ash), """{"type":"move","move":"bug-bite"}""").jsonObject()
        assertTrue("itemMoved" in bitten.eventTypes())
        assertEquals("""200 {"berries":[{"index":0,"berry":"sitrus-berry","left":0,"holds":false}]}""", abandon(ash, now(ash)).describe())
    }

    /** Charmander, with nothing, steals the [item] of the rival in a battle of [mode] */
    private suspend fun ApplicationTestBuilder.robbery(database: DataSource, token: String, item: String, mode: String): JsonObject {
        val battle = start(token, mode).jsonObject()
        database.face("splash", item)
        database.rig { state -> state.withPlayer { it.copy(moves = listOf(BattleMove("thief", 25, 25), BattleMove("ember", 25, 25))) } }
        turn(token, battle, """{"type":"move","move":"thief"}""")
        return now(token, mode).also { assertEquals(item, it.members("player").single().holding()) }
    }

    private suspend fun ApplicationTestBuilder.owns(token: String, item: String): Boolean {
        val objects = client.get("/api/held-items") { bearerAuth(token) }.jsonObject()["items"] as JsonArray
        return objects.any { (it as JsonObject).string("id") == item }
    }

    @Test
    fun `what is stolen from a wild Pokemon is kept, or paid if it was there already, unless the battle is given up`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        team(ash, listOf(CHARMANDER))
        database.run("UPDATE pokemon_copies SET ability = 'run-away', level = 50")
        val flee = """{"type":"flee"}"""

        abandon(ash, robbery(database, ash, "leftovers", "arcade"))
        assertFalse(owns(ash, "leftovers"))

        val won = turn(ash, robbery(database, ash, "leftovers", "arcade"), flee).jsonObject()
        assertEquals("""[{"index":0,"itemId":"leftovers"}]""", won["items"].toString())
        assertTrue(owns(ash, "leftovers"))
        val before = (won["wallet"] as JsonObject).int("pokedollars")

        val again = turn(ash, robbery(database, ash, "leftovers", "arcade"), flee).jsonObject()
        assertEquals("""[{"index":0,"itemId":"leftovers","money":10000}]""", again["items"].toString())
        assertEquals(before + 10_000, (again["wallet"] as JsonObject).int("pokedollars"))
        // Its own team is as it was
        assertEquals(null, copies(ash).first().holding())

        // Berries pile up
        val berry = turn(ash, robbery(database, ash, "oran-berry", "arcade"), flee).jsonObject()
        assertEquals("""[{"index":0,"itemId":"oran-berry"}]""", berry["items"].toString())
        assertTrue(owns(ash, "oran-berry"))
    }

    @Test
    fun `what is stolen from a trainer is given back`() = withApi(random = PercentRoll(99)) { database ->
        // Without the luck of a rare item: at this level a win may give one, and it could be the same that was stolen
        val ash = registerAndGetToken("ash")
        team(ash, listOf(CHARMANDER))
        database.run("UPDATE pokemon_copies SET ability = 'run-away', level = 50")
        val battle = robbery(database, ash, "leftovers", "story")
        database.rig { state -> state.withRival { it.copy(hp = 1) } }
        val won = turn(ash, battle, ember).jsonObject()
        assertEquals("WON", (won["battle"] as JsonObject).string("outcome"))
        assertFalse("items" in won)
        assertFalse(owns(ash, "leftovers"))
    }

    @Test
    fun `a battle saved before the items could change hands does not take its berry twice`() = withApi { database ->
        val (ash, battle) = hungry(database, inBag = 1)
        turn(ash, battle, splash)
        database.rig { state -> state.copy(eatenBerries = null, paidBerries = emptySet()).withPlayer { it.copy(usedItem = null, hp = it.stats.hp) } }
        turn(ash, now(ash), splash)
        assertEquals(null to 1, held(ash))
        assertEquals("""200 {"berries":[{"index":0,"berry":"sitrus-berry","left":0,"holds":true}]}""", abandon(ash, now(ash)).describe())
    }

    @Test
    fun `two requests at once spend and replace a berry only once`() = withApi { database ->
        val (ash, battle) = hungry(database, inBag = 5)
        val turns = coroutineScope { List(4) { async { turn(ash, battle, splash).status } }.awaitAll() }
        assertEquals(1, turns.count { it == HttpStatusCode.OK })
        assertEquals(null to 5, held(ash))
        val left = coroutineScope { List(4) { async { abandon(ash, battle).status } }.awaitAll() }
        assertEquals(1, left.count { it == HttpStatusCode.OK })
        assertEquals("sitrus-berry" to 4, held(ash))
    }

    /** A story battle at [difficulty] that ends with the next move, won or lost */
    private suspend fun ApplicationTestBuilder.lastTurn(
        database: DataSource,
        token: String,
        difficulty: Difficulty = Difficulty.VERY_HARD,
        won: Boolean = true,
        mode: String = "story",
    ): JsonObject {
        val battle = start(token, mode).jsonObject()
        database.rig { state ->
            val rival = combatant(pokemon(RATTATA, 5, "swift")).copy(hp = 1)
            state.withPlayer { it.copy(hp = if (won) it.hp else 1, stats = it.stats.copy(speed = if (won) 999 else 1)) }
                .copy(rival = Team(listOf(rival)), rules = state.rules.copy(difficulty = difficulty))
        }
        return turn(token, battle, """{"type":"move","move":"swift"}""").jsonObject()
    }

    private suspend fun ApplicationTestBuilder.rare(token: String) =
        client.get("/api/battles/rare") { bearerAuth(token) }.describe()

    private suspend fun ApplicationTestBuilder.swiftTeam(database: DataSource): String {
        val ash = registerAndGetToken("ash")
        team(ash, listOf(CHARMANDER))
        database.run("UPDATE pokemon_copies SET moves = 'swift', ability = 'blaze'")
        return ash
    }

    @Test
    fun `only a story battle won at very hard counts for the rare item, and nothing takes the wins away`() =
        withApi(random = PercentRoll(99)) { database ->
            val ash = swiftTeam(database)
            assertEquals("""200 {"progress":{"wins":0,"of":10}}""", rare(ash))

            assertEquals("""{"progress":{"wins":1,"of":10}}""", lastTurn(database, ash)["rare"].toString())
            assertFalse("rare" in lastTurn(database, ash, Difficulty.HARD))
            assertFalse("rare" in lastTurn(database, ash, mode = "arcade"))
            val lost = lastTurn(database, ash, won = false)
            assertEquals("LOST", (lost["battle"] as JsonObject).string("outcome"))
            assertFalse("rare" in lost)
            abandon(ash, start(ash, "story").jsonObject())
            start(ash, "story")
            start(ash, "arcade")

            assertEquals("""200 {"progress":{"wins":1,"of":10}}""", rare(ash))
            assertEquals("""{"progress":{"wins":2,"of":10}}""", lastTurn(database, ash)["rare"].toString())
        }

    @Test
    fun `a rare item won at random is told with the turn, and its money is already in the wallet`() =
        withApi(random = PercentRoll(0)) { database ->
            val ash = swiftTeam(database)
            val won = lastTurn(database, ash)["rare"] as JsonObject
            val item = (won["won"] as JsonObject).string("itemId")
            assertEquals("""{"progress":{"wins":1,"of":10},"won":{"itemId":"$item"}}""", won.toString())
            assertTrue(owns(ash, item))

            database.run("INSERT INTO held_items (user_id, item_id) SELECT 1, unnest(ARRAY[${HeldItemCatalog.RARE_IDS.joinToString { "'$it'" }}]) ON CONFLICT DO NOTHING")
            database.run("UPDATE wallets SET pokedollars = 0")
            val again = lastTurn(database, ash)
            assertTrue(((again["rare"] as JsonObject)["won"] as JsonObject).long("money") == 10_000L)
            val paid = (again["events"] as JsonArray).map { it as JsonObject }.single { it.string("type") == "rewards" }.int("money")
            assertEquals(10_000L + paid, (again["wallet"] as JsonObject).long("pokedollars"))
        }

    @Test
    fun `the rare item to choose is offered until it is chosen, once however many ask for it`() =
        withApi(random = PercentRoll(99)) { database ->
            val ash = swiftTeam(database)
            val path = "/api/battles/rare/choice"
            assertEquals("""401 {"error":"login required"}""", client.get("/api/battles/rare").describe())
            assertEquals("""401 {"error":"login required"}""", postJson(path, "{}").describe())
            assertEquals("""409 {"error":"no rare item to choose"}""", postJson(path, """{"itemId":"leftovers"}""", ash).describe())

            database.run("INSERT INTO battle_rares (user_id, wins) SELECT id, 9 FROM users")
            val tenth = lastTurn(database, ash)["rare"] as JsonObject
            assertEquals("""{"wins":10,"of":10}""", tenth["progress"].toString())
            val options = ((tenth["choice"] as JsonObject)["options"] as JsonArray).map { it.jsonPrimitive.content }
            assertEquals(3, options.size)
            assertEquals("200 $tenth", rare(ash))
            // Also with the next win
            assertEquals(tenth["choice"], (lastTurn(database, ash)["rare"] as JsonObject)["choice"])

            val other = HeldItemCatalog.RARE_IDS.first { it !in options }
            assertEquals("""400 {"error":"not one of the options"}""", postJson(path, """{"itemId":"$other"}""", ash).describe())
            assertEquals("""400 {"error":"not one of the options"}""", postJson(path, "{}", ash).describe())

            val answers = coroutineScope {
                options.map { async { postJson(path, """{"itemId":"$it"}""", ash).describe() } }.awaitAll()
            }
            assertEquals(2, answers.count { it == """409 {"error":"no rare item to choose"}""" })
            val given = answers.single { it.startsWith("200") }
            assertTrue("\"money\":null,\"rare\":{\"progress\":{\"wins\":1,\"of\":10}},\"wallet\":" in given, given)
            assertEquals(1, options.count { owns(ash, it) })
            assertEquals("""200 {"progress":{"wins":1,"of":10}}""", rare(ash))
        }

    @Test
    fun `with every rare item owned there is money to take`() = withApi(random = PercentRoll(99)) { database ->
        val ash = swiftTeam(database)
        database.run("INSERT INTO held_items (user_id, item_id) SELECT 1, unnest(ARRAY[${HeldItemCatalog.RARE_IDS.joinToString { "'$it'" }}])")
        database.run("INSERT INTO battle_rares (user_id, wins) SELECT id, 10 FROM users")
        assertEquals("""200 {"progress":{"wins":10,"of":10},"choice":{"options":[],"money":10000}}""", rare(ash))

        val taken = postJson("/api/battles/rare/choice", "{}", ash).describe()

        assertTrue(taken.startsWith("""200 {"itemId":null,"money":10000,"rare":{"progress":{"wins":10,"of":10}},"wallet":{"pokedollars":10000"""), taken)
    }

    @Test
    fun `nothing tells what the rival holds until it is seen`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        team(ash, listOf(25, 1, 4))
        database.run("UPDATE pokemon_copies SET level = 60, ability = 'run-away'")
        repeat(5) {
            val battle = start(ash, "story").jsonObject()
            assertEquals("VETERAN", battle.string("trainer"))
            var rivals = emptyList<NewPokemon>()
            database.rig { state -> state.also { rivals = it.rival.members.map { member -> member.pokemon } } }
            assertEquals(3, rivals.size)
            // All of them, but for one that no item is of any use to
            assertTrue(rivals.all { (it.heldItem == null) == (it.ability == KLUTZ) }, "$rivals")
            // One may tell of itself as it comes out, as with an ability or a weather
            val seen = (battle["events"] as JsonArray).map { it as JsonObject }.filter { it.string("type").startsWith("item") }
            if (seen.isEmpty()) {
                assertTrue(battle.members("rival").all { "heldItem" !in it && "spentItem" !in it })
                assertFalse("heldItem" in battle["events"].toString())
                assertTrue(current(ash, "story").jsonObject().members("rival").all { "heldItem" !in it })
            }
        }
    }

    @Test
    fun `what lasts longer because of an item of the rival that is not seen looks as usual, unlike that of the player`() = withApi { database ->
        for (mode in listOf("story", "arcade")) {
            val token = registerAndGetToken(mode)
            team(token, listOf(143))
            val battle = start(token, mode).jsonObject()
            val rock = pokemon(143, 100, "sunny-day").copy(heldItem = "heat-rock")
            val calm = pokemon(143, 100, "splash")
            fun DataSource.duel(player: NewPokemon, rival: NewPokemon) =
                rig { it.copy(player = Team(listOf(combatant(player))), rival = Team(listOf(combatant(rival))), weather = null) }
            fun JsonObject.told() = (this["events"] as JsonArray).map { it as JsonObject }
                .filter { it.string("type") == "weather" }.map { it.int("turns") }
            fun JsonObject.left() = (this["weather"] as JsonObject).int("turns")

            database.duel(calm, rock)
            val hidden = turn(token, battle, """{"type":"move","move":"splash"}""").jsonObject()
            assertEquals(listOf(5, 4), hidden.told())
            assertEquals(4, (hidden["battle"] as JsonObject).left())
            assertEquals(4, now(token, mode).left())
            assertFalse("extendedBy" in hidden.toString() || "heat-rock" in hidden.toString())

            database.duel(rock, calm)
            val own = turn(token, hidden["battle"] as JsonObject, """{"type":"move","move":"sunny-day"}""").jsonObject()
            assertEquals(listOf(8, 7), own.told())
            assertEquals(7, now(token, mode).left())
            database.run("DELETE FROM battles")
        }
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
        giveCopies(token, species)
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
