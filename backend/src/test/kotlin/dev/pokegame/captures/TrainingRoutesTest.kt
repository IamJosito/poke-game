package dev.pokegame.captures

import dev.pokegame.pokedex.Pokedex
import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.copies
import dev.pokegame.support.describe
import dev.pokegame.support.importBody
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.string
import dev.pokegame.support.valueOf
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertTrue

private const val BULBASAUR = 1
private const val PIKACHU = 25

/** The training zone: points, moves, nature and ability for a price. */
class TrainingRoutesTest {
    private val learnable = Pokedex.learnableMoves(PIKACHU, 5)
    private val abilities = Pokedex.species(PIKACHU).abilities.map { it.id }

    @Test
    fun `training sets everything and charges each change`() = withApi { dataSource ->
        val ash = admin(dataSource)
        val id = firstCopy(ash)
        val before = copy(ash, id)
        give(ash, 10_000)
        val nature = Pokedex.natures.first { it.id != before.string("nature") }.id
        val other = Pokedex.species(PIKACHU).moves.map { it.id }.first { it !in before.movesOf() }
        // The copy cannot learn it yet, so it is refused first
        val refused = train(ash, id, "[10,0,0,0,0,0]", moves(learnable.first(), other), nature, before.string("ability"))
        assertTrue(other in learnable || refused.startsWith("400 "), refused)
        if (other !in learnable) {
            assertContains(refused, """"code":"INVALID_MOVE"""")
            assertEquals("10000", balance(dataSource))
        }

        val kept = before.movesOf()
        val answer = train(ash, id, "[10,5,0,0,0,1]", moves(*kept.toTypedArray()), nature, before.string("ability"))

        // 16 points at 5, and a nature at 500
        assertTrue(answer.startsWith("200 "), answer)
        assertEquals(10_000 - 80 - 500, balance(dataSource).toInt())
        val after = copy(ash, id)
        assertEquals(nature, after.string("nature"))
        assertEquals(kept, after.movesOf())
        val points = after["statPoints"] as JsonObject
        assertEquals(
            listOf("10", "5", "0", "0", "0", "1"),
            listOf("hp", "attack", "defense", "specialAttack", "specialDefense", "speed").map { (points[it] as JsonPrimitive).content },
        )
        assertContains(answer, """"balance":{"pokedollars":9420,"shinyTokens":0}""")
        assertContains(answer, """"freeStatPoints":50""")
    }

    @Test
    fun `moves and abilities are charged when they change`() = withApi { dataSource ->
        val ash = admin(dataSource)
        val id = firstCopy(ash)
        val before = copy(ash, id)
        give(ash, 10_000)
        val newMove = learnable.firstOrNull { it !in before.movesOf() }
        val newAbility = abilities.firstOrNull { it != before.string("ability") }
        val chosen = if (newMove == null) before.movesOf() else listOf(newMove)
        val ability = newAbility ?: before.string("ability")
        val answer = train(ash, id, "[0,0,0,0,0,0]", moves(*chosen.toTypedArray()), before.string("nature"), ability)

        assertTrue(answer.startsWith("200 "), answer)
        val expected = (if (newMove == null) 0 else chosen.count { it !in before.movesOf() } * 250) +
            (if (newAbility == null) 0 else 500)
        assertEquals(10_000 - expected, balance(dataSource).toInt())
        assertEquals(chosen, copy(ash, id).movesOf())
        assertEquals(ability, copy(ash, id).string("ability"))
    }

    @Test
    fun `a TM, a tutor and an egg move are learnt at any level for the price of any other`() = withApi { dataSource ->
        val ash = admin(dataSource, BULBASAUR)
        val id = firstCopy(ash)
        val before = copy(ash, id)
        give(ash, 10_000)
        val taught = listOf("sludge-bomb", "synthesis", "petal-dance")

        val answer = train(
            ash, id, "[0,0,0,0,0,0]", moves(*taught.toTypedArray()), before.string("nature"), before.string("ability"),
        )

        assertTrue(answer.startsWith("200 "), answer)
        assertEquals(taught, copy(ash, id).movesOf())
        assertEquals(10_000 - 3 * 250, balance(dataSource).toInt())
    }

    @Test
    fun `what the species never learns, not yet or is disabled is refused, but not what the copy knows`() =
        withApi { dataSource ->
            val ash = admin(dataSource, BULBASAUR)
            val id = firstCopy(ash)
            give(ash, 10_000)
            // Nobody teaches Surf to it any more than the rest, but this copy knows it
            dataSource.connection.use {
                it.createStatement().executeUpdate("""UPDATE pokemon_copies SET moves = 'surf,tackle'""")
            }
            val before = copy(ash, id)
            assertEquals(listOf("surf", "tackle"), before.movesOf())

            for (move in listOf("thunderbolt", "sleep-powder", "razor-wind", "skull-bash")) {
                val answer = train(
                    ash, id, "[0,0,0,0,0,0]", moves("tackle", move), before.string("nature"), before.string("ability"),
                )
                assertTrue(answer.startsWith("400 "), answer)
                assertContains(answer, """"code":"INVALID_MOVE"""")
            }
            assertEquals(before, copy(ash, id))

            val kept = train(
                ash, id, "[0,0,0,0,0,0]", moves("surf", "petal-dance"), before.string("nature"), before.string("ability"),
            )
            assertTrue(kept.startsWith("200 "), kept)
            assertEquals(listOf("surf", "petal-dance"), copy(ash, id).movesOf())
        }

    @Test
    fun `without enough money nothing changes and the answer says how much is missing`() = withApi { dataSource ->
        val ash = admin(dataSource)
        val id = firstCopy(ash)
        val before = copy(ash, id)
        give(ash, 30)

        val answer = train(ash, id, "[10,0,0,0,0,0]", moves(*before.movesOf().toTypedArray()), before.string("nature"), before.string("ability"))

        assertEquals(
            """402 {"error":"Not enough pokédollars: 20 missing","code":"NOT_ENOUGH_MONEY"}""",
            answer,
        )
        assertEquals(before, copy(ash, id))
        assertEquals("30", balance(dataSource))
    }

    @Test
    fun `an unchanged copy costs nothing`() = withApi { dataSource ->
        val ash = admin(dataSource)
        val id = firstCopy(ash)
        val before = copy(ash, id)

        val answer = train(ash, id, "[0,0,0,0,0,0]", moves(*before.movesOf().toTypedArray()), before.string("nature"), before.string("ability"))

        assertTrue(answer.startsWith("200 "), answer)
        assertContains(answer, """"balance":{"pokedollars":0,"shinyTokens":0}""")
        assertEquals(before, copy(ash, id))
    }

    @Test
    fun `a changed training price is the one charged`() = withApi { dataSource ->
        val ash = admin(dataSource)
        val id = firstCopy(ash)
        val before = copy(ash, id)
        give(ash, 1_000)
        client.put("/api/admin/prices/training/point") {
            bearerAuth(ash)
            contentType(ContentType.Application.Json)
            setBody("""{"priceType":"buy","price":100}""")
        }
        assertContains(client.get("/api/prices").describe(), """{"kind":"training","id":"point","price":100}""")

        train(ash, id, "[3,0,0,0,0,0]", moves(*before.movesOf().toTypedArray()), before.string("nature"), before.string("ability"))

        assertEquals("700", balance(dataSource))
    }

    @Test
    fun `the admin list has the four training prices with their defaults`() = withApi { dataSource ->
        val answer = client.get("/api/admin/prices") { bearerAuth(admin(dataSource)) }.describe()

        assertContains(answer, """{"kind":"training","id":"point","buy":5,"sell":null}""")
        assertContains(answer, """{"kind":"training","id":"move","buy":250,"sell":null}""")
        assertContains(answer, """{"kind":"training","id":"nature","buy":500,"sell":null}""")
        assertContains(answer, """{"kind":"training","id":"ability","buy":500,"sell":null}""")
    }

    @Test
    fun `a bad training changes nothing`() = withApi { dataSource ->
        val ash = admin(dataSource)
        val id = firstCopy(ash)
        val before = copy(ash, id)
        give(ash, 100_000)
        val kept = moves(*before.movesOf().toTypedArray())
        val nature = before.string("nature")
        val ability = before.string("ability")
        val invalid = """"code":"INVALID_TRAINING""""

        for (points in listOf("[1,2,3]", "[33,0,0,0,0,0]", "[-1,0,0,0,0,0]", "[32,32,3,0,0,0]")) {
            val answer = train(ash, id, points, kept, nature, ability)
            assertTrue(answer.startsWith("400 "), answer)
            assertContains(answer, invalid)
        }
        val first = learnable.first()
        for (bad in listOf(moves(first, first), "[null,null,null,null]", """["$first"]""")) {
            assertContains(train(ash, id, "[0,0,0,0,0,0]", bad, nature, ability), invalid)
        }
        assertContains(train(ash, id, "[0,0,0,0,0,0]", kept, "grumpy-mood", ability), invalid)
        assertContains(
            train(ash, id, "[0,0,0,0,0,0]", moves("splash-of-nothing"), nature, ability),
            """"code":"INVALID_MOVE"""",
        )
        assertContains(
            train(ash, id, "[0,0,0,0,0,0]", kept, nature, "not-an-ability"),
            """"code":"INVALID_ABILITY"""",
        )
        assertEquals(before, copy(ash, id))
        assertEquals("100000", balance(dataSource))
    }

    @Test
    fun `only the owner with a session trains a copy`() = withApi { dataSource ->
        val ash = admin(dataSource)
        val id = firstCopy(ash)
        val brock = registerAndGetToken("brock")
        val body = """{"points":[0,0,0,0,0,0],"moves":${moves(learnable.first())},"nature":"hardy","ability":"${abilities.first()}"}"""

        assertEquals("""401 {"error":"login required"}""", put("/api/captures/copies/$id/training", body, null))
        assertEquals("""404 {"error":"That copy does not exist"}""", put("/api/captures/copies/$id/training", body, brock))
        assertEquals("""404 {"error":"That copy does not exist"}""", put("/api/captures/copies/9999/training", body, ash))
        assertEquals(
            """400 {"error":"copyId must be a positive integer"}""",
            put("/api/captures/copies/zero/training", body, ash),
        )
    }

    private fun moves(vararg ids: String): String =
        (ids.map { """"$it"""" } + List(4 - ids.size) { "null" }).joinToString(",", "[", "]")

    private fun JsonObject.movesOf() =
        ((this["moves"] as JsonArray).map { ((it as JsonObject)["id"] as JsonPrimitive).content })

    private suspend fun ApplicationTestBuilder.put(path: String, body: String, token: String?) =
        postJson(path, body, token).describe()

    private suspend fun ApplicationTestBuilder.train(
        token: String,
        id: Long,
        points: String,
        moves: String,
        nature: String,
        ability: String,
    ) = postJson(
        "/api/captures/copies/$id/training",
        """{"points":$points,"moves":$moves,"nature":"$nature","ability":"$ability"}""",
        token,
    ).describe()

    private suspend fun ApplicationTestBuilder.admin(dataSource: DataSource, species: Int = PIKACHU): String {
        val token = registerAndGetToken("ash")
        promoteLocalAdmins(dataSource, "ash")
        valueOf("expiresAt", postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", token).bodyAsText())
        postJson("/api/captures/import", importBody(listOf(species)), token)
        return token
    }

    private suspend fun ApplicationTestBuilder.give(token: String, quantity: Long) {
        postJson("/api/admin/users/1/money", """{"currency":"pokedollars","quantity":$quantity,"operation":"give"}""", token)
    }

    private suspend fun ApplicationTestBuilder.list(token: String) =
        client.get("/api/captures/copies") { bearerAuth(token) }.jsonObject().copies()

    private suspend fun ApplicationTestBuilder.firstCopy(token: String) = list(token).first().long("id")

    private suspend fun ApplicationTestBuilder.copy(token: String, id: Long) = list(token).single { it.long("id") == id }

    private fun balance(dataSource: DataSource): String = dataSource.connection.use { connection ->
        connection.createStatement().executeQuery("SELECT pokedollars FROM wallets").use { if (it.next()) it.getString(1) else "0" }
    }
}
