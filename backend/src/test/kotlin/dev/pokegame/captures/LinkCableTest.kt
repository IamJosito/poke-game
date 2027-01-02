package dev.pokegame.captures

import dev.pokegame.pokedex.EVOLVES_BY_TRADE
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.support.describe
import dev.pokegame.support.execute
import dev.pokegame.support.giveCopies
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.unlock
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope

/** The evolutions of a trade, done alone with the Link Cable. Ash is user 1 and their copies start at 1. */
class LinkCableTest {
    private val none = """200 {"into":[]}"""
    private val cannot = """409 {"error":"That Pokémon cannot evolve like this","code":"CANNOT_EVOLVE"}"""
    private val busy = """409 {"error":"That Pokémon is busy or in a battle","code":"BUSY"}"""

    /** Each species of the game that evolves by trade, and what into. */
    private val trades = mapOf(
        64 to listOf(65),
        67 to listOf(68),
        75 to listOf(76),
        93 to listOf(94),
        61 to listOf(186),
        79 to listOf(199),
        95 to listOf(208),
        123 to listOf(212),
        117 to listOf(230),
        137 to listOf(233),
        349 to listOf(350),
        366 to listOf(367, 368),
        112 to listOf(464),
        125 to listOf(466),
        126 to listOf(467),
        233 to listOf(474),
        356 to listOf(477),
        525 to listOf(526),
        533 to listOf(534),
        588 to listOf(589),
        616 to listOf(617),
    )

    @Test
    fun `the 22 evolutions by trade are the ones of the game`() {
        val all = (1..1025).filter { Pokedex.has(it) }
            .flatMap { from -> Pokedex.evolutionsOf(from).filter { it.evolution?.trigger == EVOLVES_BY_TRADE }.map { from to it.id } }

        assertEquals(22, all.size)
        assertEquals(trades, all.groupBy({ it.first }, { it.second }))
    }

    @Test
    fun `every one of the 22 is done without a trade, and counts for the Pokédex`() = withApi { db ->
        val species = trades.keys.toList()
        val ash = owner(db, species)

        species.forEachIndexed { index, from ->
            val copyId = index + 1L
            val into = trades.getValue(from)
            assertEquals("""200 {"into":[${into.joinToString(",")}]}""", options(ash, copyId), "$from")

            val evolved = evolve(ash, copyId)

            assertTrue(evolved.startsWith("200 "), evolved)
            assertTrue(into.any { """"pokemonId":$it,""" in evolved }, "$from: $evolved")
            assertContains(evolved, """"evolvedFrom":$from}""")
        }
        val captures = client.get("/api/captures") { bearerAuth(ash) }.bodyAsText()
        assertContains(captures, """{"pokemonId":65,"quantity":1}""")
    }

    @Test
    fun `nobody else evolves like this`() = withApi { db ->
        val ash = owner(db, listOf(25, 65))

        for (copyId in 1L..2L) {
            assertEquals(none, options(ash, copyId))
            assertEquals(cannot, evolve(ash, copyId))
        }
    }

    @Test
    fun `an Everstone keeps it as it is, and any other item stays with it`() = withApi { db ->
        val ash = owner(db, listOf(64, 95))
        db.execute("UPDATE pokemon_copies SET held_item = 'everstone' WHERE id = 1")
        db.execute("UPDATE pokemon_copies SET held_item = 'metal-coat' WHERE id = 2")

        assertEquals(none, options(ash, 1))
        assertEquals(cannot, evolve(ash, 1))
        assertContains(evolve(ash, 2), """"heldItem":"metal-coat"""")
    }

    @Test
    fun `one working on the farm does not evolve`() = withApi { db ->
        val ash = owner(db, listOf(64))
        assertTrue(postJson("/api/idle/farm/workers", """{"copyIds":[1]}""", ash).describe().startsWith("200 "))

        assertEquals(none, options(ash, 1))
        assertEquals(busy, evolve(ash, 1))
    }

    @Test
    fun `a parent at the daycare does not evolve`() = withApi { db ->
        val ash = owner(db, listOf(64, 25))
        db.execute("INSERT INTO daycare_pairs (user_id, slot, first_copy_id, second_copy_id) VALUES (1, 1, 1, 2)")

        assertEquals(none, options(ash, 1))
        assertEquals(busy, evolve(ash, 1))
    }

    @Test
    fun `one waiting for a friend does not evolve`() = withApi { db ->
        val ash = owner(db, listOf(64, 25))
        val misty = registerAndGetToken("misty")
        postJson("/api/friends/requests", """{"username":"misty"}""", ash)
        postJson("/api/friends/requests", """{"username":"ash"}""", misty)
        assertEquals(201, postJson("/api/friends/2/gifts", """{"copyId":1}""", ash).status.value)

        assertEquals(none, options(ash, 1))
        assertEquals(busy, evolve(ash, 1))
    }

    @Test
    fun `one in a battle halfway does not evolve`() = withApi { db ->
        val ash = owner(db, listOf(64, 67))
        client.put("/api/captures/team") {
            bearerAuth(ash)
            contentType(ContentType.Application.Json)
            setBody("""{"copyIds":[1]}""")
        }
        assertEquals(201, postJson("/api/battles", """{"mode":"story"}""", ash).status.value)

        assertEquals(none, options(ash, 1))
        assertEquals(busy, evolve(ash, 1))
        // The one that is not fighting does
        assertTrue(evolve(ash, 2).startsWith("200 "))
    }

    @Test
    fun `without the upgrade, a session or the copy it does not`() = withApi { db ->
        val ash = registerAndGetToken("ash")
        giveCopies(ash, listOf(64))

        assertEquals(none, options(ash, 1))
        assertEquals("""403 {"error":"the Link Cable is not unlocked","code":"NOT_OWNED"}""", evolve(ash, 1))
        db.unlock("link-cable")
        assertEquals("""404 {"error":"That copy does not exist"}""", evolve(ash, 99))
        assertEquals("""401 {"error":"login required"}""", evolve("not-a-token", 1))
    }

    @Test
    fun `asked several times at once it evolves only once`() = withApi { db ->
        val ash = owner(db, listOf(64))

        val answers = coroutineScope { List(6) { async { evolve(ash, 1) } }.awaitAll() }

        assertEquals(1, answers.count { it.startsWith("200 ") })
        assertEquals(5, answers.count { it == cannot })
    }

    private suspend fun ApplicationTestBuilder.owner(db: DataSource, pokemonIds: List<Int>): String {
        val ash = registerAndGetToken("ash")
        db.unlock("link-cable")
        giveCopies(ash, pokemonIds)
        return ash
    }

    private suspend fun ApplicationTestBuilder.options(token: String, copyId: Long) =
        client.get("/api/captures/copies/$copyId/link-evolution") { bearerAuth(token) }.describe()

    private suspend fun ApplicationTestBuilder.evolve(token: String, copyId: Long) =
        client.post("/api/captures/copies/$copyId/link-evolution") { bearerAuth(token) }.describe()
}
