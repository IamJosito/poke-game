package dev.pokegame.captures

import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.TestClock
import dev.pokegame.support.bool
import dev.pokegame.support.copies
import dev.pokegame.support.describe
import dev.pokegame.support.importBody
import dev.pokegame.support.int
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.placements
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.string
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import java.time.Duration
import java.util.UUID
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

/** What a story capture pays by rarity, before the first capture bonus. */
private val CAPTURE_PAY = mapOf("common" to 300, "uncommon" to 900, "rare" to 1_800, "legendary" to 3_000)

class EncounterRoutesTest {
    @Test
    fun `an account meets a wild Pokémon and catches it, paid by its rarity`() = withApi {
        val ash = registerAndGetToken("ash")

        val met = meet(ash)
        // Level 1 of reputation
        assertEncounter(met, maxLevel = 5)
        assertTrue("token" !in met.keys, "an account gets no wallet token: $met")

        val caught = catch(ash, met.string("encounterId"))
        assertEquals(201, caught.status.value)
        val answer = caught.jsonObject()
        assertEquals(true, answer.bool("saved"))
        assertEquals(1, answer.int("quantity"))
        val copy = answer["copy"]!!.jsonObject
        assertEquals(met.int("pokemonId"), copy.int("pokemonId"))
        assertEquals(met.int("level"), copy.int("level"))
        assertEquals(met.bool("shiny"), copy.bool("shiny"))
        assertEquals(1, copy.int("box"))
        assertEquals(0, copy.int("slot"))
        assertEquals(false, copy.bool("protected"))
        assertEquals(false, copy.bool("working"))
        assertEquals(false, copy.bool("fromAdmin"))
        assertEquals("ash", copy.string("originalTrainer"))
        assertEquals(66, copy.int("freeStatPoints"))
        assertTrue(copy.string("nature").isNotEmpty())
        assertTrue(copy.string("ability").isNotEmpty())
        assertTrue(copy["stats"]!!.jsonObject.int("total") > 0)
        assertTrue(copy["moves"]!!.jsonArray.isNotEmpty())
        assertTrue("seal" !in copy.keys, "an account copy has no seal: $copy")

        val earned = assertEarned(answer, met, firstOfSpecies = true)
        assertEquals(earned, answer["wallet"]!!.jsonObject.long("pokedollars"))
        assertEquals(
            if (met.bool("shiny")) 1 else 0,
            answer["wallet"]!!.jsonObject.int("shinyTokens"),
        )

        // A second catch goes to the next slot and the wallet adds up
        val metAgain = meet(ash)
        val caughtAgain = catch(ash, metAgain.string("encounterId"))
        assertEquals(201, caughtAgain.status.value)
        val second = caughtAgain.jsonObject()
        assertEquals(true, second.bool("saved"))
        assertEquals(1, second["copy"]!!.jsonObject.int("slot"))
        val earnedAgain = assertEarned(
            second,
            metAgain,
            firstOfSpecies = metAgain.int("pokemonId") != met.int("pokemonId"),
        )
        assertEquals(earned + earnedAgain, second["wallet"]!!.jsonObject.long("pokedollars"))
        assertEquals(
            if (metAgain.int("pokemonId") == met.int("pokemonId")) 2 else 1,
            second.int("quantity"),
        )
    }

    @Test
    fun `a second encounter replaces the first, and one encounter is caught once`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")

        val first = meet(ash)
        val second = meet(ash)
        assertNotEquals(first.string("encounterId"), second.string("encounterId"))

        // The replaced one is gone, and another account cannot catch the waiting one
        assertEquals(
            """404 {"error":"That encounter does not exist"}""",
            catch(ash, first.string("encounterId")).describe(),
        )
        assertEquals(
            """404 {"error":"That encounter does not exist"}""",
            catch(misty, second.string("encounterId")).describe(),
        )

        assertEquals(201, catch(ash, second.string("encounterId")).status.value)
        assertEquals(
            """409 {"error":"That Pokémon was already caught"}""",
            catch(ash, second.string("encounterId")).describe(),
        )
    }

    @Test
    fun `two encounters met at the same time both answer and only one is left waiting`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")

        val answers = coroutineScope {
            List(2) { async { postJson("/api/encounters", "{}", ash) } }.awaitAll()
        }

        assertEquals(listOf(201, 201), answers.map { it.status.value })
        val ids = answers.map { it.jsonObject().string("encounterId") }
        assertEquals(2, ids.toSet().size)
        // One waits at a time, whichever of the two came last
        assertEquals(
            "1",
            query(dataSource, "SELECT count(*) FROM encounters WHERE used_at IS NULL"),
        )
        val catches = ids.map { catch(ash, it).status.value }
        assertEquals(listOf(201, 404), catches.sorted())
    }

    @Test
    fun `catching needs an encounter that exists and a valid session`() = withApi {
        val ash = registerAndGetToken("ash")

        assertEquals(
            """404 {"error":"That encounter does not exist"}""",
            catch(ash, UUID.randomUUID().toString()).describe(),
        )
        assertEquals(
            """404 {"error":"That encounter does not exist"}""",
            catch(ash, "pikachu").describe(),
        )
        assertEquals(
            """401 {"error":"login required"}""",
            postJson("/api/encounters", "{}", "not-a-token").describe(),
        )
        assertEquals(
            """401 {"error":"login required"}""",
            catch("not-a-token", UUID.randomUUID().toString()).describe(),
        )
    }

    @Test
    fun `an encounter that waits too long is gone`() {
        val clock = TestClock()
        withApi(clock) {
            val ash = registerAndGetToken("ash")
            val met = meet(ash)

            clock.advance(Duration.ofMinutes(30))

            assertEquals(
                """410 {"error":"That Pokémon is gone"}""",
                catch(ash, met.string("encounterId")).describe(),
            )
            // And a new one can be met and caught right away
            val fresh = meet(ash)
            assertEquals(201, catch(ash, fresh.string("encounterId")).status.value)
        }
    }

    @Test
    fun `a visitor meets and catches without an account, and imports the sealed copy later`() = withApi {
        val metResponse = postJson("/api/encounters", "{}")
        assertEquals(201, metResponse.status.value)
        val met = metResponse.jsonObject()
        assertEncounter(met, maxLevel = 10)
        val walletToken = met.string("token")
        assertTrue(walletToken.isNotEmpty())

        val caught = catchGuest(walletToken, met.string("encounterId"))
        assertEquals(201, caught.status.value)
        val answer = caught.jsonObject()
        assertEquals(true, answer.bool("saved"))
        assertEquals(JsonNull, answer["quantity"]!!)
        val copy = answer["copy"]!!.jsonObject
        assertEquals(met.int("pokemonId"), copy.int("pokemonId"))
        assertEquals(met.int("level"), copy.int("level"))
        assertEquals(met.bool("shiny"), copy.bool("shiny"))
        assertTrue(copy.string("seal").isNotEmpty())
        assertTrue(copy["stats"]!!.jsonObject.int("total") > 0)
        assertTrue(copy["moves"]!!.jsonArray.isNotEmpty())
        val earned = assertEarned(answer, met, firstOfSpecies = true)
        assertEquals(earned, answer["wallet"]!!.jsonObject.long("pokedollars"))
        val nextToken = answer.string("token")
        assertTrue(nextToken.isNotEmpty())
        assertNotEquals(walletToken, nextToken)

        // The same encounter cannot be caught twice, also as a visitor
        assertEquals(
            """409 {"error":"That Pokémon was already caught"}""",
            catchGuest(nextToken, met.string("encounterId")).describe(),
        )

        // Importing the seal into an account keeps the very same Pokémon, with its stats
        val ash = registerAndGetToken("ash")
        val imported = postJson(
            "/api/captures/import",
            """{"copies":[{"seal":"${copy.string("seal")}","protected":true}]}""",
            ash,
        )
        assertEquals(200, imported.status.value)
        val answer2 = imported.jsonObject()
        assertEquals(0, answer2.int("notStored"))
        assertEquals(40, answer2.int("boxes"))
        val stored = answer2.copies().single()
        assertEquals(copy.int("pokemonId"), stored.int("pokemonId"))
        assertEquals(copy.int("level"), stored.int("level"))
        assertEquals(copy.bool("shiny"), stored.bool("shiny"))
        assertEquals(copy.string("nature"), stored.string("nature"))
        assertEquals(copy.string("ability"), stored.string("ability"))
        assertEquals(copy["gender"]!!, stored["gender"]!!)
        assertEquals(copy["moves"]!!, stored["moves"]!!)
        assertEquals(copy["stats"]!!, stored["stats"]!!)
        assertEquals(copy.string("capturedAt"), stored.string("capturedAt"))
        assertEquals(true, stored.bool("protected"))
        assertEquals(false, stored.bool("fromAdmin"))
        assertEquals("ash", stored.string("originalTrainer"))
        assertEquals(listOf("1:${copy.int("pokemonId")}:1:0"), answer2.placements())
    }

    @Test
    fun `a visitor needs the wallet the encounter belongs to`() = withApi {
        assertEquals(
            """400 {"error":"token is not a wallet signed by this server"}""",
            postJson("/api/encounters", """{"token":"made-up"}""").describe(),
        )

        val met = postJson("/api/encounters", "{}").jsonObject()
        val encounterId = met.string("encounterId")
        // No wallet at all, and a wallet that is not this server's
        assertEquals(
            """400 {"error":"token is not a wallet signed by this server"}""",
            catchGuest(null, encounterId).describe(),
        )
        assertEquals(
            """400 {"error":"token is not a wallet signed by this server"}""",
            catchGuest("made-up", encounterId).describe(),
        )
        // Another visitor's wallet does not own the encounter
        val other = postJson("/api/encounters", "{}").jsonObject()
        assertEquals(
            """404 {"error":"That encounter does not exist"}""",
            catchGuest(other.string("token"), encounterId).describe(),
        )
        // The owner's still works after those tries
        assertEquals(201, catchGuest(met.string("token"), encounterId).status.value)
    }

    @Test
    fun `with the Boxes full a catch is paid but not kept, and an import says what did not fit`() = withApi {
        val ash = registerAndGetToken("ash")
        val full = postJson("/api/captures/import", importBody(List(BOXES * BOX_SIZE) { 25 }), ash)
        assertEquals(200, full.status.value)
        val seeded = full.jsonObject()
        assertEquals(0, seeded.int("notStored"))
        assertEquals(BOXES * BOX_SIZE, seeded.copies().size)
        assertEquals("1200:25:40:29", seeded.placements().last())

        val met = meet(ash)
        val caught = catch(ash, met.string("encounterId"))
        assertEquals(200, caught.status.value)
        val answer = caught.jsonObject()
        assertEquals(false, answer.bool("saved"))
        assertEquals(JsonNull, answer["copy"]!!)
        assertEquals(if (met.int("pokemonId") == 25) BOXES * BOX_SIZE else 0, answer.int("quantity"))
        // Imported copies record no bonus, so it is paid even when the wild one is another Pikachu
        val earned = assertEarned(answer, met, firstOfSpecies = true)
        assertEquals(earned, answer["wallet"]!!.jsonObject.long("pokedollars"))

        val imported = postJson("/api/captures/import", importBody(listOf(1, 4)), ash)
        assertEquals(200, imported.status.value)
        val answer2 = imported.jsonObject()
        assertEquals(2, answer2.int("notStored"))
        assertEquals(BOXES * BOX_SIZE, answer2.copies().size)

        // Releasing one makes room again
        val released = client.delete("/api/captures/copies/1") { bearerAuth(ash) }
        assertEquals(200, released.status.value)
        val room = postJson("/api/captures/import", importBody(listOf(1)), ash).jsonObject()
        assertEquals(0, room.int("notStored"))
        assertEquals("1201:1:1:0", room.placements().first())
    }

    @Test
    fun `an admin with always shiny meets a shiny Pokémon`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        promoteLocalAdmins(dataSource, "ash")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", ash)
        val enabled = client.put("/api/admin/me/always-shiny") {
            bearerAuth(ash)
            contentType(ContentType.Application.Json)
            setBody("""{"enabled":true}""")
        }
        assertEquals(204, enabled.status.value)

        val met = meet(ash)
        assertEquals(true, met.bool("shiny"))
        val caught = catch(ash, met.string("encounterId"))
        assertEquals(201, caught.status.value)
        val answer = caught.jsonObject()
        assertEquals(true, answer["copy"]!!.jsonObject.bool("shiny"))
        assertEquals(1, answer["earned"]!!.jsonObject.int("shinyTokens"))
        assertEquals(1, answer["wallet"]!!.jsonObject.int("shinyTokens"))
    }

    private fun assertEncounter(met: JsonObject, maxLevel: Int) {
        UUID.fromString(met.string("encounterId"))
        assertTrue(met.int("pokemonId") in 1..151, "pokemonId in ${met.int("pokemonId")}")
        assertTrue(met.int("level") in 2..maxLevel, "level ${met.int("level")} over $maxLevel")
        assertTrue(met.string("rarity") in CAPTURE_PAY.keys, "rarity ${met.string("rarity")}")
        val types = met["types"]!!.jsonArray
        assertTrue(types.isNotEmpty())
        assertTrue(types.all { it.toString().trim('"').isNotEmpty() })
    }

    /** The pokédollars earned, checked against the rarity and the first capture bonus. */
    private fun assertEarned(answer: JsonObject, met: JsonObject, firstOfSpecies: Boolean): Long {
        val earned = answer["earned"]!!.jsonObject
        assertEquals(met.string("rarity"), earned.string("rarity"))
        assertEquals(if (firstOfSpecies) 500 else 0, earned.int("firstCaptureBonus"))
        assertEquals(0, earned.int("berryBonus"))
        assertEquals(false, earned.bool("arcade"))
        assertEquals(if (met.bool("shiny")) 1 else 0, earned.int("shinyTokens"))
        val pokedollars = CAPTURE_PAY.getValue(met.string("rarity")) + earned.int("firstCaptureBonus")
        assertEquals(pokedollars.toLong(), earned.long("pokedollars"))
        return earned.long("pokedollars")
    }

    private suspend fun ApplicationTestBuilder.meet(token: String): JsonObject {
        val response = postJson("/api/encounters", "{}", token)
        assertEquals(201, response.status.value)
        return response.jsonObject()
    }

    private suspend fun ApplicationTestBuilder.catch(token: String, encounterId: String): HttpResponse =
        client.put("/api/captures/encounter/$encounterId") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.catchGuest(token: String?, encounterId: String): HttpResponse =
        client.put("/api/captures/encounter/$encounterId") {
            contentType(ContentType.Application.Json)
            setBody(if (token == null) "{}" else """{"token":"$token"}""")
        }

    private fun query(dataSource: DataSource, sql: String): String = dataSource.connection.use { connection ->
        connection.createStatement().executeQuery(sql).use {
            generateSequence { if (it.next()) it.getString(1) else null }.toList()
        }
    }.joinToString()
}
