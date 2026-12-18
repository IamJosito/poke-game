package dev.pokegame.captures

import dev.pokegame.support.bool
import dev.pokegame.support.copies
import dev.pokegame.support.describe
import dev.pokegame.support.importBody
import dev.pokegame.support.int
import dev.pokegame.support.jsonObject
import dev.pokegame.support.placements
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.string
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class CaptureRoutesTest {
    @Test
    fun `every copy is placed in the first free slot and a full Box starts the next one`() = withApi {
        val ash = registerAndGetToken("ash")
        seed(ash, List(BOX_SIZE - 1) { 25 })

        val thirtieth = seed(ash, listOf(1))
        assertEquals(0, thirtieth.int("notStored"))
        assertEquals("30:1:1:29", thirtieth.placements().last())

        val thirtyFirst = seed(ash, listOf(4))
        assertEquals(0, thirtyFirst.int("notStored"))
        assertEquals(
            (1..BOX_SIZE - 1).map { "$it:25:1:${it - 1}" } + listOf("30:1:1:29", "31:4:2:0"),
            thirtyFirst.placements(),
        )

        // Every seeded copy is level 5 with its own stats, and the Boxes are all there from the start
        assertEquals(BOX_SIZE, thirtyFirst.int("boxSize"))
        assertEquals(40, thirtyFirst.int("boxes"))
        for (copy in thirtyFirst.copies()) {
            assertEquals(5, copy.int("level"))
            assertEquals(0, copy.int("experience"))
            assertTrue(copy.int("experienceToNext") > 0)
            assertEquals(false, copy.bool("protected"))
            assertEquals(false, copy.bool("shiny"))
            assertEquals(false, copy.bool("working"))
            assertEquals(false, copy.bool("fromAdmin"))
            assertEquals("ash", copy.string("originalTrainer"))
            assertEquals("ash", copy.string("currentTrainer"))
            assertEquals(66, copy.int("freeStatPoints"))
            assertTrue(copy.string("nature").isNotEmpty())
            assertTrue(copy.string("ability").isNotEmpty())
            val stats = copy["stats"]!!.jsonObject
            assertTrue(stats.int("hp") > 0)
            assertTrue(stats.int("total") > stats.int("hp"))
            val points = copy["statPoints"]!!.jsonObject
            assertEquals(0, points.int("hp") + points.int("attack") + points.int("speed"))
            assertTrue(copy["moves"]!!.jsonArray.isNotEmpty())
        }
    }

    @Test
    fun `releasing a copy leaves its slot free for the next capture`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        seed(ash, listOf(25, 1, 25))
        seed(misty, listOf(4))

        assertEquals("""200 {"pokemonId":1,"quantity":0}""", releaseCopy(ash, "2").describe())
        assertEquals("""404 {"error":"That copy does not exist"}""", releaseCopy(ash, "2").describe())
        assertEquals("""404 {"error":"That copy does not exist"}""", releaseCopy(ash, "4").describe())
        assertEquals(listOf("1:25:1:0", "3:25:1:2"), copies(ash).placements())

        val imported = seed(ash, listOf(7))
        assertEquals(0, imported.int("notStored"))
        assertEquals(listOf("1:25:1:0", "5:7:1:1", "3:25:1:2"), imported.placements())
        assertEquals(listOf("4:4:1:0"), copies(misty).placements())
    }

    @Test
    fun `releasing a copy needs a valid session and id`() = withApi {
        val ash = registerAndGetToken("ash")
        val exchanges = listOf(
            "list without token" to client.get("/api/captures/copies"),
            "release without token" to client.delete("/api/captures/copies/1"),
            "list with unknown token" to client.get("/api/captures/copies") { bearerAuth("not-a-token") },
            "release with unknown token" to releaseCopy("not-a-token", "1"),
            "release 0" to releaseCopy(ash, "0"),
            "release pikachu" to releaseCopy(ash, "pikachu"),
            "release one that does not exist" to releaseCopy(ash, "999"),
        )

        assertEquals("""
            list without token -> 401 {"error":"login required"}
            release without token -> 401 {"error":"login required"}
            list with unknown token -> 401 {"error":"login required"}
            release with unknown token -> 401 {"error":"login required"}
            release 0 -> 400 {"error":"copyId must be a positive integer"}
            release pikachu -> 400 {"error":"copyId must be a positive integer"}
            release one that does not exist -> 404 {"error":"That copy does not exist"}
        """.trimIndent(), describe(exchanges))

        val empty = copies(ash)
        assertEquals(emptyList<String>(), empty.placements())
        assertEquals(BOX_SIZE, empty.int("boxSize"))
        assertEquals(40, empty.int("boxes"))
    }

    @Test
    fun `a copy moves to a free slot, swaps with the one in its place or goes to another Box`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        seed(ash, List(BOX_SIZE) { 25 } + listOf(7, 1))

        // Copy 31 (7) to a free slot of the second Box
        var moved = moveCopy(ash, "31", """{"box":2,"slot":10}""")
        assertEquals(200, moved.status.value)
        assertEquals(
            (1..BOX_SIZE).map { "$it:25:1:${it - 1}" } + listOf("32:1:2:1", "31:7:2:10"),
            moved.jsonObject().placements(),
        )

        // Copy 1 onto copy 2: they swap
        moved = moveCopy(ash, "1", """{"box":1,"slot":1}""")
        assertEquals(listOf("2:25:1:0", "1:25:1:1"), moved.jsonObject().placements().take(2))

        // Copy 2 to the second Box, onto copy 32: they swap across Boxes
        moved = moveCopy(ash, "2", """{"box":2,"slot":1}""")
        var placements = moved.jsonObject().placements()
        assertEquals("32:1:1:0", placements.first())
        assertEquals(listOf("2:25:2:1", "31:7:2:10"), placements.takeLast(2))

        // Copy 3 where it already is: nothing changes
        moved = moveCopy(ash, "3", """{"box":1,"slot":2}""")
        assertEquals(placements, moved.jsonObject().placements())

        // Copy 31 to the first Box, onto copy 5
        moved = moveCopy(ash, "31", """{"box":1,"slot":4}""")
        placements = moved.jsonObject().placements()
        assertEquals("31:7:1:4", placements[4])
        assertEquals(listOf("2:25:2:1", "5:25:2:10"), placements.takeLast(2))
        assertEquals(placements, copies(ash).placements())
        assertEquals(emptyList<String>(), copies(misty).placements())
    }

    @Test
    fun `moving a copy needs a valid session, copy and place`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        seed(ash, listOf(25))
        seed(misty, listOf(4))
        val exchanges = listOf(
            "move without token" to client.put("/api/captures/copies/1/position"),
            "move with unknown token" to moveCopy("not-a-token", "1", """{"box":1,"slot":3}"""),
            "move copy 0" to moveCopy(ash, "0", """{"box":1,"slot":3}"""),
            "move copy pikachu" to moveCopy(ash, "pikachu", """{"box":1,"slot":3}"""),
            "move a copy that does not exist" to moveCopy(ash, "999", """{"box":1,"slot":3}"""),
            "move a copy of misty" to moveCopy(ash, "2", """{"box":1,"slot":3}"""),
            "move to Box 0" to moveCopy(ash, "1", """{"box":0,"slot":3}"""),
            "move to slot -1" to moveCopy(ash, "1", """{"box":1,"slot":-1}"""),
            "move to slot 30" to moveCopy(ash, "1", """{"box":1,"slot":30}"""),
            "move to Box 41" to moveCopy(ash, "1", """{"box":41,"slot":0}"""),
        )

        assertEquals("""
            move without token -> 401 {"error":"login required"}
            move with unknown token -> 401 {"error":"login required"}
            move copy 0 -> 400 {"error":"copyId must be a positive integer"}
            move copy pikachu -> 400 {"error":"copyId must be a positive integer"}
            move a copy that does not exist -> 404 {"error":"That copy does not exist"}
            move a copy of misty -> 404 {"error":"That copy does not exist"}
            move to Box 0 -> 400 {"error":"box must be at least 1 and slot between 0 and 29"}
            move to slot -1 -> 400 {"error":"box must be at least 1 and slot between 0 and 29"}
            move to slot 30 -> 400 {"error":"box must be at least 1 and slot between 0 and 29"}
            move to Box 41 -> 400 {"error":"That Box does not exist"}
        """.trimIndent(), describe(exchanges))
        assertEquals(listOf("1:25:1:0"), copies(ash).placements())

        // Every one of the 40 Boxes is there from the start, empty or not
        val moved = moveCopy(ash, "1", """{"box":40,"slot":29}""")
        assertEquals(200, moved.status.value)
        assertEquals(listOf("1:25:40:29"), moved.jsonObject().placements())
    }

    @Test
    fun `sorting packs the copies by Pokédex number, one Box or all of them`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        seed(ash, listOf(25, 7, 25, 1, 4))
        seed(misty, listOf(150))
        seed(ash, List(BOX_SIZE - 2) { 25 } + listOf(133, 1, 52))

        assertEquals("""200 {"pokemonId":7,"quantity":0}""", releaseCopy(ash, "2").describe())

        // Only the second Box is sorted; the gap in the first one stays
        var sorted = sortCopies(ash, """{"box":2}""")
        assertEquals(200, sorted.status.value)
        var placements = sorted.jsonObject().placements()
        assertEquals(
            listOf("36:1:2:0", "32:25:2:1", "33:25:2:2", "34:25:2:3", "37:52:2:4", "35:133:2:5"),
            placements.takeLast(6),
        )
        assertEquals(listOf("1:25:1:0", "3:25:1:2", "4:1:1:3"), placements.take(3))
        assertEquals(placements, copies(ash).placements())

        // Only the first Box: packed from its first slot, the second one untouched
        sorted = sortCopies(ash, """{"box":1}""")
        placements = sorted.jsonObject().placements()
        val firstBox = listOf(4, 5, 1, 3) + (7..31).toList()
        assertEquals(
            firstBox.mapIndexed { slot, id -> "$id:${if (id == 4) 1 else if (id == 5) 4 else 25}:1:$slot" },
            placements.dropLast(6),
        )
        assertEquals("36:1:2:0", placements[placements.size - 6])

        // Everything: packed from the first slot of the first Box
        sorted = sortCopies(ash, "{}")
        placements = sorted.jsonObject().placements()
        val all = listOf(4, 36, 5, 1, 3) + (7..34).toList() + listOf(37, 35)
        val species = mapOf(4 to 1, 36 to 1, 5 to 4, 37 to 52, 35 to 133)
        assertEquals(
            all.mapIndexed { index, id ->
                "$id:${species[id] ?: 25}:${index / BOX_SIZE + 1}:${index % BOX_SIZE}"
            },
            placements,
        )
        assertEquals(listOf("6:150:1:0"), copies(misty).placements())
    }

    @Test
    fun `sorting needs a valid session and an existing Box`() = withApi {
        val ash = registerAndGetToken("ash")
        seed(ash, listOf(25, 1))
        val exchanges = listOf(
            "sort without token" to client.post("/api/captures/copies/sort"),
            "sort with unknown token" to sortCopies("not-a-token", "{}"),
            "sort box 0" to sortCopies(ash, """{"box":0}"""),
            "sort box 41" to sortCopies(ash, """{"box":41}"""),
        )

        assertEquals("""
            sort without token -> 401 {"error":"login required"}
            sort with unknown token -> 401 {"error":"login required"}
            sort box 0 -> 400 {"error":"box must be at least 1"}
            sort box 41 -> 400 {"error":"That Box does not exist"}
        """.trimIndent(), describe(exchanges))

        // An empty Box of the 40 sorts to nothing, and sorting changes nothing else
        val misty = registerAndGetToken("misty")
        val empty = sortCopies(misty, """{"box":1}""")
        assertEquals(200, empty.status.value)
        assertEquals(emptyList<String>(), empty.jsonObject().placements())
        val untouched = sortCopies(ash, """{"box":40}""")
        assertEquals(200, untouched.status.value)
        assertEquals(listOf("1:25:1:0", "2:1:1:1"), untouched.jsonObject().placements())
    }

    @Test
    fun `captures need a valid session`() = withApi {
        val ash = registerAndGetToken("ash")
        seed(ash, listOf(25, 1, 25))
        val exchanges = listOf(
            "list without token" to client.get("/api/captures"),
            "list with unknown token" to list("not-a-token"),
            "list" to list(ash),
        )

        assertEquals("""
            list without token -> 401 {"error":"login required"}
            list with unknown token -> 401 {"error":"login required"}
            list -> 200 {"captures":[{"pokemonId":1,"quantity":1},{"pokemonId":25,"quantity":2}]}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `a protected copy cannot be released until the protection is taken off`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        seed(ash, listOf(25, 25, 1))
        seed(misty, listOf(4))

        var answer = protect(ash, "2", true)
        assertEquals(200, answer.status.value)
        assertEquals(listOf(false, true, false), answer.jsonObject().copies().map { it.bool("protected") })
        answer = protect(ash, "3", true)
        assertEquals(listOf(false, true, true), answer.jsonObject().copies().map { it.bool("protected") })

        assertEquals(
            """409 {"error":"A protected copy cannot be released"}""",
            releaseCopy(ash, "2").describe(),
        )
        assertEquals(
            """409 {"error":"A protected copy cannot be released"}""",
            releaseMany(ash, """{"copyIds":[2,3]}""").describe(),
        )
        // The unprotected copy of the same species goes, the protected ones stay
        assertEquals("""200 {"pokemonId":25,"quantity":1}""", releaseCopy(ash, "1").describe())
        assertEquals(
            """409 {"error":"A protected copy cannot be released"}""",
            releaseMany(ash, """{"copyIds":[2,3]}""").describe(),
        )

        answer = protect(ash, "2", false)
        val unprotected = answer.jsonObject()
        assertEquals(listOf("2:25:1:1", "3:1:1:2"), unprotected.placements())
        assertEquals(listOf(false, true), unprotected.copies().map { it.bool("protected") })
        assertEquals("""200 {"pokemonId":25,"quantity":0}""", releaseCopy(ash, "2").describe())

        assertEquals("""404 {"error":"That copy does not exist"}""", protect(ash, "4", true).describe())
        assertEquals(
            """401 {"error":"login required"}""",
            client.put("/api/captures/copies/3/protected").describe(),
        )
        assertEquals(
            """400 {"error":"copyId must be a positive integer"}""",
            protect(ash, "0", true).describe(),
        )
        val left = copies(ash)
        assertEquals(listOf("3:1:1:2"), left.placements())
        assertEquals(listOf(true), left.copies().map { it.bool("protected") })
        assertEquals(listOf("4:4:1:0"), copies(misty).placements())
    }

    @Test
    fun `several copies are released together, or none of them`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        seed(ash, listOf(25, 7, 1, 4))
        seed(misty, listOf(150))
        val exchanges = listOf(
            "release without token" to client.post("/api/captures/copies/release"),
            "release no copies" to releaseMany(ash, """{"copyIds":[]}"""),
            "release copy 0" to releaseMany(ash, """{"copyIds":[1,0]}"""),
            "release a copy of misty with one of ash" to releaseMany(ash, """{"copyIds":[1,5]}"""),
        )

        assertEquals("""
            release without token -> 401 {"error":"login required"}
            release no copies -> 400 {"error":"copyIds must be from 1 to 3000 positive integers"}
            release copy 0 -> 400 {"error":"copyIds must be from 1 to 3000 positive integers"}
            release a copy of misty with one of ash -> 404 {"error":"That copy does not exist"}
        """.trimIndent(), describe(exchanges))
        assertEquals(4, copies(ash).copies().size)

        val released = releaseMany(ash, """{"copyIds":[1,3,3]}""")
        assertEquals(200, released.status.value)
        assertEquals(listOf("2:7:1:1", "4:4:1:3"), released.jsonObject().placements())
        assertEquals(
            """200 {"captures":[{"pokemonId":4,"quantity":1},{"pokemonId":7,"quantity":1}]}""",
            list(ash).describe(),
        )
        assertEquals(listOf("5:150:1:0"), copies(misty).placements())
    }

    @Test
    fun `several copies move together to the free slots of a Box`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        seed(ash, List(BOX_SIZE) { 25 } + listOf(7, 1, 4))
        seed(misty, listOf(150))
        val exchanges = listOf(
            "move without token" to client.post("/api/captures/copies/move"),
            "move no copies" to moveMany(ash, """{"copyIds":[],"box":2,"slot":0}"""),
            "move to Box 0" to moveMany(ash, """{"copyIds":[1],"box":0,"slot":0}"""),
            "move to slot 30" to moveMany(ash, """{"copyIds":[1],"box":2,"slot":30}"""),
            "move a copy of misty" to moveMany(ash, """{"copyIds":[1,34],"box":2,"slot":0}"""),
            "move to Box 41" to moveMany(ash, """{"copyIds":[1],"box":41,"slot":0}"""),
            "move two copies of the second Box to the full first one" to
                moveMany(ash, """{"copyIds":[31,32],"box":1,"slot":0}"""),
        )

        assertEquals("""
            move without token -> 401 {"error":"login required"}
            move no copies -> 400 {"error":"copyIds must be from 1 to 3000 positive integers"}
            move to Box 0 -> 400 {"error":"box must be at least 1 and slot between 0 and 29"}
            move to slot 30 -> 400 {"error":"box must be at least 1 and slot between 0 and 29"}
            move a copy of misty -> 404 {"error":"That copy does not exist"}
            move to Box 41 -> 400 {"error":"That Box does not exist"}
            move two copies of the second Box to the full first one -> 409 {"error":"Those copies do not fit in that Box"}
        """.trimIndent(), describe(exchanges))

        // From slot 28 of the second Box, wrapping to its first free slots, keeping their order
        var moved = moveMany(ash, """{"copyIds":[1,2,3],"box":2,"slot":28}""")
        assertEquals(200, moved.status.value)
        var placements = moved.jsonObject().placements()
        assertEquals((4..BOX_SIZE).map { "$it:25:1:${it - 1}" }, placements.take(BOX_SIZE - 3))
        assertEquals(
            listOf("31:7:2:0", "32:1:2:1", "33:4:2:2", "3:25:2:3", "1:25:2:28", "2:25:2:29"),
            placements.takeLast(6),
        )
        assertEquals(placements, copies(ash).placements())

        moved = moveMany(ash, """{"copyIds":[31,1],"box":1,"slot":0}""")
        assertEquals(200, moved.status.value)
        placements = moved.jsonObject().placements()
        assertEquals(listOf("31:7:1:0", "1:25:1:1"), placements.take(2))
        assertEquals(
            listOf("32:1:2:1", "33:4:2:2", "3:25:2:3", "2:25:2:29"),
            placements.takeLast(4),
        )
        assertEquals(placements, copies(ash).placements())
    }

    @Test
    fun `importing needs a session and a seal of this server, and keeps the protection`() = withApi {
        val ash = registerAndGetToken("ash")
        val tooMany = (1..MAX_IMPORT + 1).joinToString(",", """{"copies":[""", "]}") { """{"seal":"x"}""" }
        val exchanges = listOf(
            "without a session" to postJson("/api/captures/import", importBody(listOf(25))),
            "with an unknown session" to postJson("/api/captures/import", importBody(listOf(25)), "not-a-token"),
            "a seal nobody signed" to postJson("/api/captures/import", """{"copies":[{"seal":"made-up"}]}""", ash),
            "too many" to postJson("/api/captures/import", tooMany, ash),
        )

        assertEquals("""
            without a session -> 401 {"error":"login required"}
            with an unknown session -> 401 {"error":"login required"}
            a seal nobody signed -> 400 {"error":"seal is not a Pokémon signed by this server"}
            too many -> 400 {"error":"copies must be at most 3000"}
        """.trimIndent(), describe(exchanges))
        assertEquals(emptyList<String>(), copies(ash).placements())

        val nothing = postJson("/api/captures/import", """{"copies":[]}""", ash)
        assertEquals(200, nothing.status.value)
        assertEquals(0, nothing.jsonObject().int("notStored"))

        // The protection the visitor had on it comes with the copy
        val protectedBody = importBody(listOf(25)).replace("}]}", ""","protected":true}]}""")
        val imported = postJson("/api/captures/import", protectedBody, ash)
        assertEquals(200, imported.status.value)
        val copy = imported.jsonObject().copies().single()
        assertEquals(25, copy.int("pokemonId"))
        assertEquals(true, copy.bool("protected"))
        assertEquals(5, copy.int("level"))

        // A unique Pokémon comes in once, however many times it is sent
        val uniques = seed(ash, listOf(150, 150, 151))
        assertEquals(listOf("1:25:1:0", "2:150:1:1", "3:151:1:2"), uniques.placements())
    }

    @Test
    fun `importing the same seals twice does not duplicate the copies, in any account`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        val body = importBody(listOf(25, 1))

        val first = import(ash, body)
        assertEquals(0, first.int("notStored"))
        assertEquals(emptyList<String>(), first.notStoredSeals())
        assertEquals(listOf("1:25:1:0", "2:1:1:1"), first.placements())

        // Already imported: skipped in silence, neither stored again nor told as not stored
        val again = import(ash, body)
        assertEquals(0, again.int("notStored"))
        assertEquals(emptyList<String>(), again.notStoredSeals())
        assertEquals(listOf("1:25:1:0", "2:1:1:1"), again.placements())

        // Nor does another account get them: a seal is imported once, whoever sends it
        val other = import(misty, body)
        assertEquals(0, other.int("notStored"))
        assertEquals(emptyList<String>(), other.notStoredSeals())
        assertEquals(emptyList<String>(), other.placements())
        assertEquals(listOf("1:25:1:0", "2:1:1:1"), copies(ash).placements())
    }

    @Test
    fun `a repeated unique Pokémon is told as not stored and imports once there is room for it`() = withApi {
        val ash = registerAndGetToken("ash")
        val body = importBody(listOf(150, 150))
        val seals = sealsOf(body)

        val first = import(ash, body)
        assertEquals(1, first.int("notStored"))
        assertEquals(listOf(seals[1]), first.notStoredSeals())
        assertEquals(listOf("1:150:1:0"), first.placements())

        // The stored one is skipped in silence and the repeated one is told again
        val again = import(ash, body)
        assertEquals(1, again.int("notStored"))
        assertEquals(listOf(seals[1]), again.notStoredSeals())
        assertEquals(listOf("1:150:1:0"), again.placements())

        // Releasing the stored one does not free its seal, but the one never stored now fits:
        // its uid was not spent by being told as not stored
        assertEquals(200, releaseCopy(ash, "1").status.value)
        val freed = import(ash, body)
        assertEquals(0, freed.int("notStored"))
        assertEquals(emptyList<String>(), freed.notStoredSeals())
        assertEquals(listOf("2:150:1:0"), freed.placements())
    }

    @Test
    fun `with the Boxes full the seals not stored come back and import once there is room`() = withApi {
        val ash = registerAndGetToken("ash")
        val full = seed(ash, List(BOXES * BOX_SIZE) { 25 })
        assertEquals(0, full.int("notStored"))
        assertEquals(emptyList<String>(), full.notStoredSeals())
        assertEquals(BOXES * BOX_SIZE, full.copies().size)

        val body = importBody(listOf(1, 4))
        val leftOut = import(ash, body)
        assertEquals(2, leftOut.int("notStored"))
        assertEquals(sealsOf(body), leftOut.notStoredSeals())
        assertEquals(BOXES * BOX_SIZE, leftOut.copies().size)

        // Their uids were not spent: making room and sending the same seals stores them
        assertEquals(200, releaseCopy(ash, "1").status.value)
        assertEquals(200, releaseCopy(ash, "2").status.value)
        val stored = import(ash, body)
        assertEquals(0, stored.int("notStored"))
        assertEquals(emptyList<String>(), stored.notStoredSeals())
        assertEquals(BOXES * BOX_SIZE, stored.copies().size)
        assertEquals(
            listOf("${BOXES * BOX_SIZE + 1}:1:1:0", "${BOXES * BOX_SIZE + 2}:4:1:1"),
            stored.placements().take(2),
        )
    }

    /** Imports that body of sealed copies and answers the import. */
    private suspend fun ApplicationTestBuilder.import(token: String, body: String): JsonObject {
        val response = postJson("/api/captures/import", body, token)
        assertEquals(200, response.status.value)
        return response.jsonObject()
    }

    /** The seals an import body sends, in order. */
    private fun sealsOf(body: String): List<String> =
        Regex(""""seal":"([^"]+)"""").findAll(body).map { it.groupValues[1] }.toList()

    /** The seals an import answer says it could not store, in order. */
    private fun JsonObject.notStoredSeals(): List<String> =
        this["notStoredSeals"]!!.jsonArray.map { it.jsonPrimitive.content }

    /** Imports sealed level 5 copies of those species, in order, and answers the import. */
    private suspend fun ApplicationTestBuilder.seed(token: String, pokemonIds: List<Int>): JsonObject {
        val response = postJson("/api/captures/import", importBody(pokemonIds), token)
        assertEquals(200, response.status.value)
        return response.jsonObject()
    }

    private suspend fun ApplicationTestBuilder.copies(token: String): JsonObject {
        val response = client.get("/api/captures/copies") { bearerAuth(token) }
        assertEquals(200, response.status.value)
        val answer = response.jsonObject()
        assertEquals(BOX_SIZE, answer.int("boxSize"))
        assertEquals(40, answer.int("boxes"))
        return answer
    }

    private suspend fun ApplicationTestBuilder.protect(token: String, id: String, protect: Boolean) =
        client.put("/api/captures/copies/$id/protected") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"protected":$protect}""")
        }

    private suspend fun ApplicationTestBuilder.releaseMany(token: String, body: String) =
        postJson("/api/captures/copies/release", body, token)

    private suspend fun ApplicationTestBuilder.moveMany(token: String, body: String) =
        postJson("/api/captures/copies/move", body, token)

    private suspend fun ApplicationTestBuilder.list(token: String) =
        client.get("/api/captures") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.releaseCopy(token: String, id: String) =
        client.delete("/api/captures/copies/$id") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.moveCopy(token: String, id: String, body: String) =
        client.put("/api/captures/copies/$id/position") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(body)
        }

    private suspend fun ApplicationTestBuilder.sortCopies(token: String, body: String) =
        client.post("/api/captures/copies/sort") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(body)
        }

    private suspend fun describe(exchanges: List<Pair<String, HttpResponse>>) =
        exchanges.map { (name, response) -> "$name -> ${response.describe()}" }.joinToString("\n")
}
