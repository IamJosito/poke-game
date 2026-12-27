package dev.pokegame.starter

import dev.pokegame.pokedex.Pokedex
import dev.pokegame.support.TEST_PASSWORD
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
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import javax.sql.DataSource
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class StarterRoutesTest {
    private val options = "[1,4,7,152,155,158,252,255,258,387,390,393,495,498,501]"
    private val alreadyChosen = """409 {"error":"You have already chosen your starter","code":"STARTER_CHOSEN"}"""

    @Test
    fun `a new account chooses its starter once, and it opens the team`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val wallet = get("/api/wallet", ash)
        val reputation = get("/api/reputation", ash)
        assertEquals("""200 {"chosen":false,"options":$options}""", get("/api/starter", ash))

        val answer = choose(ash, 387)

        assertEquals(HttpStatusCode.Created, answer.status)
        val body = answer.jsonObject()
        assertEquals("TEAM", body.string("place"))
        val copy = body["copy"] as JsonObject
        assertEquals(387, copy.int("pokemonId"))
        assertEquals(5, copy.int("level"))
        assertEquals(0, copy.int("experience"))
        assertEquals(0, copy.int("teamSlot"))
        assertEquals("ash", copy.string("originalTrainer"))
        assertFalse(copy.bool("fromAdmin"))
        assertEquals("null", copy["heldItem"].toString())
        assertEquals(Pokedex.movesAt(387, 5), (copy["moves"] as JsonArray).map { (it as JsonObject).string("id") })
        assertTrue(Pokedex.natures.any { it.id == copy.string("nature") })
        assertTrue(Pokedex.species(387).abilities.any { it.id == copy.string("ability") })
        assertTrue(copy.string("gender") in setOf("male", "female"))

        assertEquals("""200 {"chosen":true,"options":$options}""", get("/api/starter", ash))
        // It is the copy there is, it counts in the Pokédex and it gives nothing of a capture
        assertEquals(listOf(copy), client.get("/api/captures/copies") { bearerAuth(ash) }.jsonObject().copies())
        assertEquals("""200 {"captures":[{"pokemonId":387,"quantity":1}]}""", get("/api/captures", ash))
        assertEquals(wallet, get("/api/wallet", ash))
        assertEquals(reputation, get("/api/reputation", ash))
        assertEquals(1, database.count("SELECT count(*) FROM pokemon_copies WHERE NOT counts_for_ranking"))
    }

    @Test
    fun `asking again gives no other one, not even once the first was released`() = withApi {
        val ash = registerAndGetToken("ash")
        val copy = choose(ash, 1).jsonObject()["copy"] as JsonObject

        assertEquals(alreadyChosen, choose(ash, 1).describe())
        assertEquals(alreadyChosen, choose(ash, 4).describe())
        giveCopies(ash, listOf(25))
        postJson("/api/captures/copies/release", """{"copyIds":[${copy.long("id")}]}""", ash)

        assertEquals(alreadyChosen, choose(ash, 4).describe())
        assertEquals("""200 {"captures":[{"pokemonId":25,"quantity":1}]}""", get("/api/captures", ash))
    }

    @Test
    fun `the last Pokémon is not released, in the team or in the Boxes, not even with two requests at once`() = withApi {
        val last = """409 {"error":"An account cannot be left with no Pokémon","code":"LAST_POKEMON"}"""
        val ash = registerAndGetToken("ash")
        val starter = (choose(ash, 1).jsonObject()["copy"] as JsonObject).long("id")
        assertEquals(last, release(ash, starter).describe())

        val other = giveCopies(ash, listOf(25)).copies().single { it.int("pokemonId") == 25 }.long("id")
        assertEquals(last, release(ash, starter, other).describe())
        assertEquals(2, copiesOf(ash).copies().size)

        val statuses = coroutineScope {
            listOf(starter, other).map { async { release(ash, it).status.value } }.awaitAll()
        }
        assertEquals(listOf(200, 409), statuses.sorted())
        assertEquals(1, copiesOf(ash).copies().size)
    }

    @Test
    fun `of several choices at once only one counts`() = withApi { database ->
        val ash = registerAndGetToken("ash")

        val statuses = coroutineScope {
            listOf(1, 4, 7, 152, 155, 158).map { async { choose(ash, it).status.value } }.awaitAll()
        }

        assertEquals(listOf(201, 409, 409, 409, 409, 409), statuses.sorted())
        assertEquals(1, database.count("SELECT count(*) FROM pokemon_copies"))
        assertEquals(1, database.count("SELECT count(*) FROM starter_choices c JOIN pokemon_copies p USING (user_id, pokemon_id)"))
    }

    @Test
    fun `an account with Pokémon chooses too, after the ones in its team`() = withApi {
        val ash = registerAndGetToken("ash")
        val ids = giveCopies(ash, listOf(25, 25, 1)).copies().map { it.long("id") }
        setTeam(ash, ids.take(2))

        val body = choose(ash, 1).jsonObject()

        assertEquals("TEAM", body.string("place"))
        assertEquals(2, (body["copy"] as JsonObject).int("teamSlot"))
        assertEquals("""200 {"captures":[{"pokemonId":1,"quantity":2},{"pokemonId":25,"quantity":2}]}""", get("/api/captures", ash))
    }

    @Test
    fun `with the team full it goes to the first free slot of the Boxes`() = withApi {
        val ash = registerAndGetToken("ash")
        val ids = giveCopies(ash, List(8) { 25 }).copies().map { it.long("id") }
        setTeam(ash, ids.take(6))

        val body = choose(ash, 501).jsonObject()

        assertEquals("BOX", body.string("place"))
        val copy = body["copy"] as JsonObject
        assertEquals("null", copy["teamSlot"].toString())
        assertEquals(1 to 0, copy.int("box") to copy.int("slot"))
    }

    @Test
    fun `with the Boxes full too it goes to one more, there until it is empty`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val ids = giveCopies(ash, List(6) { 25 }).copies().map { it.long("id") }
        setTeam(ash, ids)
        giveCopies(ash, List(40 * 30) { 25 })
        assertEquals(40, copiesOf(ash).int("boxes"))

        val body = choose(ash, 7).jsonObject()

        assertEquals("BOX", body.string("place"))
        val copy = body["copy"] as JsonObject
        assertEquals(41 to 0, copy.int("box") to copy.int("slot"))
        assertEquals(41, copiesOf(ash).int("boxes"))
        assertEquals(1207, copiesOf(ash).copies().size)
        assertEquals(alreadyChosen, choose(ash, 7).describe())

        // Once there is room it leaves that Box, and nothing goes back to it
        database.run("DELETE FROM pokemon_copies WHERE box_number = 3 AND box_slot = 4")
        val id = copy.long("id")
        assertEquals(HttpStatusCode.OK, move(ash, id, 3, 4))
        assertEquals(40, copiesOf(ash).int("boxes"))
        assertFalse(move(ash, id, 41, 0) == HttpStatusCode.OK)
        assertEquals(1, copiesOf(ash).copies().count { it.long("id") == id && it.int("box") == 3 })
    }

    @Test
    fun `it can join a full team from the extra Box`() = withApi {
        val ash = registerAndGetToken("ash")
        val ids = giveCopies(ash, List(6) { 25 }).copies().map { it.long("id") }
        setTeam(ash, ids)
        giveCopies(ash, List(40 * 30) { 25 })
        val id = (choose(ash, 7).jsonObject()["copy"] as JsonObject).long("id")

        setTeam(ash, ids.take(5) + id)

        val copies = copiesOf(ash).copies()
        assertEquals(5, copies.single { it.long("id") == id }.int("teamSlot"))
        assertEquals(41, copies.single { it.long("id") == ids.last() }.int("box"))
    }

    @Test
    fun `it is shiny as often as a wild one, and the server says so`() {
        class Rolls(private val roll: Double) : Random() {
            override fun nextBits(bitCount: Int) = 0
            override fun nextDouble() = roll
        }
        for ((roll, shiny) in listOf(0.0 to true, 0.0099 to true, 0.01 to false, 0.9 to false)) {
            withApi(random = Rolls(roll)) {
                val copy = choose(registerAndGetToken("ash"), 155).jsonObject()["copy"] as JsonObject
                assertEquals(shiny, copy.bool("shiny"), "with a roll of $roll")
            }
        }
    }

    @Test
    fun `only the fifteen starters, and only with an account`() = withApi {
        val ash = registerAndGetToken("ash")
        val notOne = """400 {"error":"That Pokémon is not one of the starters","code":"NOT_A_STARTER"}"""

        assertEquals(notOne, choose(ash, 25).describe())
        assertEquals(notOne, choose(ash, 2).describe())
        assertEquals(notOne, choose(ash, -1).describe())
        assertEquals(HttpStatusCode.BadRequest, postJson("/api/starter", "{}", ash).status)
        assertEquals("""401 {"error":"login required"}""", postJson("/api/starter", """{"pokemonId":1}""").describe())
        assertEquals("""401 {"error":"login required"}""", client.get("/api/starter").describe())
        assertEquals("""200 {"chosen":false,"options":$options}""", get("/api/starter", ash))
    }

    @Test
    fun `a wild battle can start with nothing but the starter`() = withApi {
        val ash = registerAndGetToken("ash")
        choose(ash, 498)

        val battle = postJson("/api/battles", """{"mode":"wild","zone":"pradera"}""", ash)

        assertEquals(HttpStatusCode.Created, battle.status)
    }

    @Test
    fun `an account an admin resets chooses again`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        choose(ash, 1)
        database.run("UPDATE users SET role = 'ADMIN'")
        postJson("/api/admin/confirm", """{"password":"${TEST_PASSWORD}"}""", ash)

        assertEquals(HttpStatusCode.NoContent, client.post("/api/admin/users/1/reset") { bearerAuth(ash) }.status)

        assertEquals("""200 {"chosen":false,"options":$options}""", get("/api/starter", ash))
        assertEquals(HttpStatusCode.Created, choose(ash, 4).status)
        assertEquals(listOf("4 team 0"), copiesOf(ash).copies().map { "${it.int("pokemonId")} team ${it.int("teamSlot")}" })
    }

    private suspend fun ApplicationTestBuilder.choose(token: String, pokemonId: Int) =
        postJson("/api/starter", """{"pokemonId":$pokemonId}""", token)

    private suspend fun ApplicationTestBuilder.release(token: String, vararg ids: Long) =
        postJson("/api/captures/copies/release", """{"copyIds":${ids.toList()}}""", token)

    private suspend fun ApplicationTestBuilder.get(path: String, token: String) =
        client.get(path) { bearerAuth(token) }.let { "${it.status.value} ${it.bodyAsText()}" }

    private suspend fun ApplicationTestBuilder.copiesOf(token: String) =
        client.get("/api/captures/copies") { bearerAuth(token) }.jsonObject()

    private suspend fun ApplicationTestBuilder.setTeam(token: String, ids: List<Long>) {
        val answer = client.put("/api/captures/team") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"copyIds":$ids}""")
        }
        assertEquals(HttpStatusCode.OK, answer.status)
    }

    private suspend fun ApplicationTestBuilder.move(token: String, id: Long, box: Int, slot: Int) =
        client.put("/api/captures/copies/$id/position") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"box":$box,"slot":$slot}""")
        }.status

    private fun DataSource.run(sql: String) {
        connection.use { connection -> connection.createStatement().use { it.execute(sql) } }
    }

    private fun DataSource.count(sql: String): Int = connection.use { connection ->
        connection.createStatement().use { statement ->
            statement.executeQuery(sql).use {
                it.next()
                it.getInt(1)
            }
        }
    }
}
