package dev.pokegame.daycare

import dev.pokegame.battle.Action
import dev.pokegame.battle.BattleEngine
import dev.pokegame.battle.BattleEvent
import dev.pokegame.battle.NO_ABILITY
import dev.pokegame.battle.TRAINER
import dev.pokegame.battle.Unlucky
import dev.pokegame.captures.PokemonDetails
import dev.pokegame.captures.addBattleExperience
import dev.pokegame.captures.addRewardCopies
import dev.pokegame.captures.newHatchling
import dev.pokegame.captures.newPokemon
import dev.pokegame.pokedex.HATCH_LEVEL
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.pokedex.StatBlock
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertTrue

private const val PIKACHU = 25
private const val PICHU = 172
private const val MAGIKARP = 129
private const val DITTO = 132

class HatchlingTest {
    /** Every species an egg may hatch */
    private val born = Pokedex.species.flatMap { species ->
        offspringSpecies(Parent(species.id, if (species.genderRate < 0) null else "female"), Parent(DITTO, null))
    }.toSet()

    @Test
    fun `a hatchling of any species is of level 1 and works at it`() {
        for (id in born) {
            val hatchling = newHatchling(id, false, Random(id))
            val name = Pokedex.species(id).name
            assertEquals(HATCH_LEVEL, hatchling.level, name)
            assertEquals(0, hatchling.experience, name)
            assertTrue(hatchling.moves.isNotEmpty(), name)
            assertEquals(Pokedex.movesAt(id, 1), hatchling.moves, name)
            val stats = Pokedex.stats(id, 1, hatchling.nature, StatBlock())
            assertTrue(listOf(stats.hp, stats.attack, stats.defense, stats.speed).all { it > 0 }, name)
            val needed = Pokedex.experienceToNext(id, 1, 0)
            assertTrue(needed > 0, name)
            assertEquals(2 to 0, Pokedex.levelAfter(id, 1, 0, needed), name)
        }
    }

    @Test
    fun `what it inherits is kept, and the wild ones still start at level 2`() {
        val details = PokemonDetails(nature = "adamant", moves = listOf("thunder-shock", null, null, null))
        val hatchling = newHatchling(PIKACHU, true, Random(1), details)

        assertEquals("adamant", hatchling.nature)
        assertEquals(listOf("thunder-shock"), hatchling.moves)
        assertTrue(hatchling.shiny)
        assertEquals(2, newPokemon(PIKACHU, false, 1, Random(1)).level)
    }

    @Test
    fun `it goes up a level by winning a battle`() {
        val pichu = newHatchling(PICHU, false, Random(1)).copy(ability = NO_ABILITY, moves = listOf("thunder-shock"))
        val magikarp = newHatchling(MAGIKARP, false, Random(1)).copy(ability = NO_ABILITY, moves = listOf("splash"))
        var state = BattleEngine.start(listOf(pichu), listOf(magikarp), TRAINER, Unlucky()).state
        val events = mutableListOf<BattleEvent>()
        repeat(20) {
            if (!state.rival.current.fainted) {
                val turn = BattleEngine.playTurn(state, Action.UseMove("thunder-shock"), Action.UseMove("splash"), Unlucky())
                state = turn.state
                events += turn.events
            }
        }

        assertTrue(state.rival.current.fainted)
        assertTrue(events.any { it is BattleEvent.LevelUp }, "$events")
        assertTrue(state.player.current.progress.level > HATCH_LEVEL)
    }

    @Test
    fun `a copy of level 1 is kept, trained and gains experience`() = withApi { dataSource ->
        val token = registerAndGetToken("ash")
        val userId = client.get("/api/auth/me") { bearerAuth(token) }.jsonObject().long("id")
        val database = Database.connect(dataSource)
        transaction(database) { addRewardCopies(userId, listOf(newHatchling(PIKACHU, false, Random(1)))) }

        suspend fun copy(): JsonObject =
            client.get("/api/captures/copies") { bearerAuth(token) }.jsonObject().getValue("copies").jsonArray.single().jsonObject
        val before = copy()
        assertEquals(1, before.getValue("level").jsonPrimitive.int)
        assertTrue(before.getValue("experienceToNext").jsonPrimitive.int > 0)

        val id = before.long("id")
        val moves = (before.getValue("moves") as JsonArray).map { it.jsonObject.getValue("id") }
        val slots = JsonArray(moves + List(4 - moves.size) { JsonNull })
        val training = """{"points":[0,0,0,0,0,0],""" +
            """"moves":$slots,"nature":${before.getValue("nature")},"ability":${before.getValue("ability")}}"""
        val trained = client.post("/api/captures/copies/$id/training") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(training)
        }
        assertEquals(HttpStatusCode.OK, trained.status, trained.bodyAsText())

        val needed = before.getValue("experienceToNext").jsonPrimitive.int
        transaction(database) { addBattleExperience(userId, id, needed, PIKACHU, PIKACHU, "static") }
        assertEquals(2, copy().getValue("level").jsonPrimitive.int)
        assertContains(copy().toString(), "\"experience\":0")
    }
}
