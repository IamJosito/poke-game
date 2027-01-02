package dev.pokegame.daycare

import dev.pokegame.captures.BOXES
import dev.pokegame.captures.BOX_SIZE
import dev.pokegame.support.TestClock
import dev.pokegame.support.bool
import dev.pokegame.support.describe
import dev.pokegame.support.int
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.string
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

private const val CHARMANDER = 4
private const val DITTO = 132
private const val EMPTY = """200 {"slots":1,"maxSlots":3,"pairs":[]}"""

private fun refused(status: Int, error: String, code: String) = """$status {"error":"$error","code":"$code"}"""

private val NO_PAIR = refused(404, "That couple is not at the daycare", "PAIR_NOT_FOUND")
private val NOT_READY = refused(409, "That egg is not ready yet", "EGG_NOT_READY")
private val BUSY = refused(409, "That Pokémon is busy", "COPY_WORKING")

private fun pairId(answer: String, index: Int = 0) =
    Regex(""""id":(\d+),"slot"""").findAll(answer).elementAt(index).groupValues[1]

/** As if the battles for its egg and to hatch it had been won */
private fun DataSource.readyAll() {
    run(
        """INSERT INTO daycare_eggs (pair_id, hatchling, wins, battles_needed)
        SELECT id, '{"pokemon":{"pokemonId":4,"shiny":false,"level":1,"nature":"bold","ability":"blaze","gender":"male","moves":["scratch","bite"]},"natureFrom":' || first_copy_id || ',"abilityFrom":null,"moves":[{"move":"bite","copyId":' || second_copy_id || '}]}', 4, 4
        FROM daycare_pairs""",
    )
}

class DaycareRoutesTest {
    @Test
    fun `the daycare needs a session`() = withApi {
        val expected = """401 {"error":"login required"}"""

        assertEquals(expected, daycare(null))
        assertEquals(expected, leave(null, 1, 2))
        assertEquals(expected, takeBack(null, "1"))
        assertEquals(expected, hatch(null, "1"))
    }

    @Test
    fun `a couple stays until it is taken back, and its egg is lost with it`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val (charmander, ditto) = give(ash, CHARMANDER, DITTO)
        assertEquals(EMPTY, daycare(ash))

        val left = leave(ash, charmander, ditto)
        val id = pairId(left)
        val gender = copiesOf(ash).first().string("gender")
        assertEquals(
            """200 {"slots":1,"maxSlots":3,"pairs":[{"id":$id,"slot":1,"parents":[""" +
                """{"copyId":$charmander,"pokemonId":4,"shiny":false,"gender":"$gender","nickname":null},""" +
                """{"copyId":$ditto,"pokemonId":132,"shiny":false,"gender":null,"nickname":null}],""" +
                """"stage":"breeding","wins":0,"needed":3}]}""",
            left,
        )
        assertEquals(left, daycare(ash))
        assertEquals(listOf(true, true), copiesOf(ash).map { it.bool("working") })
        assertEquals(listOf(true, true), copiesOf(ash).map { it.bool("atDaycare") })

        database.readyAll()
        assertTrue(""""stage":"ready","wins":4,"needed":4""" in daycare(ash))

        assertEquals(EMPTY, takeBack(ash, id))
        assertEquals(emptyList(), database.strings("SELECT pair_id FROM daycare_eggs"))
        assertEquals(NO_PAIR, takeBack(ash, id))
        assertEquals(NO_PAIR, takeBack(ash, "nope"))
        assertEquals(listOf(false, false), copiesOf(ash).map { it.bool("working") })
        assertEquals(listOf(false, false), copiesOf(ash).map { it.bool("atDaycare") })
    }

    @Test
    fun `who cannot be left, and why`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("brock")
        val (charmander, other, pikachu, mewtwo, ditto) = give(ash, CHARMANDER, CHARMANDER, 25, 150, DITTO)
        val (alien) = give(brock, DITTO)
        database.run("UPDATE pokemon_copies SET gender = 'male' WHERE pokemon_id IN (4, 25)")
        database.run("UPDATE pokemon_copies SET gender = 'female' WHERE id = $pikachu")

        val invalid = refused(400, "copyIds must be two different positive integers", "INVALID_PAIR")
        assertEquals(invalid, leave(ash, ditto))
        assertEquals(invalid, leave(ash, ditto, ditto))
        assertEquals(invalid, leave(ash, ditto, -1))
        val missing = refused(404, "That copy does not exist", "COPY_NOT_FOUND")
        assertEquals(missing, leave(ash, charmander, alien))
        assertEquals(missing, leave(ash, charmander, 999))

        val cannot = "Those two cannot breed"
        assertEquals(refused(409, cannot, "same-gender"), leave(ash, charmander, other))
        assertEquals(refused(409, cannot, "no-common-group"), leave(ash, charmander, pikachu))
        assertEquals(refused(409, cannot, "cannot-breed"), leave(ash, mewtwo, ditto))

        putInTeam(ash, ditto)
        assertEquals(refused(409, "A Pokémon of the team cannot stay", "COPY_IN_TEAM"), leave(ash, charmander, ditto))
        assertEquals(EMPTY, daycare(ash))
    }

    @Test
    fun `the parents are busy, as the workers of the farm`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("brock")
        val (charmander, ditto, second, worker) = give(ash, CHARMANDER, DITTO, CHARMANDER, DITTO)
        postJson("/api/idle/farm/workers", """{"copyIds":[$worker]}""", ash)
        assertEquals(BUSY, leave(ash, second, worker))
        val left = leave(ash, charmander, ditto)
        assertTrue(left.startsWith("200 "), left)

        assertEquals(BUSY, leave(ash, second, ditto))
        assertTrue(postJson("/api/idle/farm/workers", """{"copyIds":[$ditto]}""", ash).describe().startsWith("409 "))
        assertEquals(
            """409 {"error":"A Pokémon on the farm or at the daycare cannot join the team"}""",
            putInTeam(ash, ditto),
        )
        assertTrue(postJson("/api/captures/copies/release", """{"copyIds":[$ditto]}""", ash).describe().startsWith("409 "))
        postJson("/api/friends/requests", """{"username":"brock"}""", ash)
        postJson("/api/friends/requests", """{"username":"ash"}""", brock)
        val friend = database.strings("SELECT id FROM users WHERE username = 'brock'").single()
        val gift = postJson("/api/friends/$friend/gifts", """{"copyId":$ditto}""", ash).describe()
        assertTrue(gift.startsWith("409 "), gift)
        assertTrue(database.strings("SELECT id FROM friend_offers").isEmpty())
    }

    @Test
    fun `the farm does not take the parents for its workers`() = withApi(TestClock()) { database ->
        val ash = registerAndGetToken("ash")
        val ids = give(ash, CHARMANDER, DITTO, 150, 144, 145, 146, 151)
        val before = farm(ash)

        leave(ash, ids[0], ids[1])

        // No workers, and the trees take as long as they did
        assertEquals(before, farm(ash))
        assertTrue(""""workers":[]""" in before, before)
        // All five places are still free
        val hired = postJson("/api/idle/farm/workers", """{"copyIds":${ids.drop(2)}}""", ash).describe()
        assertTrue(hired.startsWith("200 "), hired)
        assertEquals(5, database.strings("SELECT copy_id FROM farm_workers").size)
    }

    @Test
    fun `there is one place, and three once the upgrade gives them`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val ids = give(ash, CHARMANDER, DITTO, CHARMANDER, DITTO, CHARMANDER, DITTO, CHARMANDER, DITTO)
        database.grant("daycare-slots")
        for (couple in 0..2) {
            assertTrue(leave(ash, ids[couple * 2], ids[couple * 2 + 1]).startsWith("200 "))
        }
        assertEquals(refused(409, "There is no free place in the daycare", "NO_FREE_SLOT"), leave(ash, ids[6], ids[7]))
        assertEquals(listOf("1", "2", "3"), database.strings("SELECT slot FROM daycare_pairs ORDER BY slot"))

        takeBack(ash, pairId(daycare(ash), 1))
        assertTrue(""""slot":2""" in leave(ash, ids[6], ids[7]))
    }

    @Test
    fun `a single place takes a single couple`() = withApi {
        val ash = registerAndGetToken("ash")
        val ids = give(ash, CHARMANDER, DITTO, CHARMANDER, DITTO)
        leave(ash, ids[0], ids[1])
        assertEquals(refused(409, "There is no free place in the daycare", "NO_FREE_SLOT"), leave(ash, ids[2], ids[3]))
    }

    @Test
    fun `couples left at once never share a place or a parent`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val ids = give(ash, CHARMANDER, DITTO, CHARMANDER, DITTO)

        val answers = coroutineScope {
            listOf(0, 2, 0, 2).map { async { leave(ash, ids[it], ids[it + 1]) } }.awaitAll()
        }

        assertEquals(1, answers.count { it.startsWith("200 ") })
        assertEquals(1, database.strings("SELECT id FROM daycare_pairs").size)
    }

    @Test
    fun `hatching gives the Pokemon, tells what it inherited and pays nothing`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val (gyarados, ditto) = give(ash, 130, DITTO)
        val id = pairId(leave(ash, gyarados, ditto))
        assertEquals(NOT_READY, hatch(ash, id))
        database.readyAll()
        assertEquals(NO_PAIR, hatch(registerAndGetToken("brock"), id))
        assertEquals(NO_PAIR, hatch(ash, "nope"))

        val answer = hatch(ash, id)

        assertTrue(answer.startsWith("200 {\"copy\":{"), answer)
        val inherited = """"newSpecies":true,"natureFrom":$gyarados,"abilityFrom":null,"eggMoves":[{"move":"bite","copyId":$ditto}],"""
        assertTrue(inherited in answer, answer)
        assertTrue(""""stage":"breeding","wins":0,"needed":3""" in answer, answer)
        val born = copiesOf(ash).single { it.int("pokemonId") == CHARMANDER }
        assertEquals(1 to "bold", born.int("level") to born.string("nature"))
        assertEquals("ash", born.string("originalTrainer"))
        assertEquals(1 to 3, born.int("box") to born.int("slot") + 1)
        assertEquals(
            listOf("false,true"),
            database.strings("SELECT concat_ws(',', counts_for_ranking::text, from_daycare::text) FROM pokemon_copies WHERE pokemon_id = 4"),
        )
        assertTrue(database.strings("SELECT pokedollars FROM wallets WHERE pokedollars > 0").isEmpty())
        assertTrue(database.strings("SELECT level FROM reputation WHERE points > 0").isEmpty())
        assertEquals(NOT_READY, hatch(ash, id))

        database.readyAll()
        assertTrue(""""newSpecies":false""" in hatch(ash, id))
    }

    @Test
    fun `an egg opened at once by several hatches only once`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val (charmander, ditto) = give(ash, CHARMANDER, DITTO)
        val id = pairId(leave(ash, charmander, ditto))
        database.readyAll()

        val answers = coroutineScope { List(4) { async { hatch(ash, id) } }.awaitAll() }

        assertEquals(1, answers.count { it.startsWith("200 ") })
        assertEquals(3, copiesOf(ash).size)
    }

    @Test
    fun `with the Boxes full the egg stays ready`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val (charmander, ditto) = give(ash, CHARMANDER, DITTO)
        give(ash, *IntArray(BOXES * BOX_SIZE - 2) { 25 })
        val id = pairId(leave(ash, charmander, ditto))
        database.readyAll()

        assertEquals(refused(409, "The Boxes are full", "BOXES_FULL"), hatch(ash, id))
        assertTrue(""""stage":"ready"""" in daycare(ash))
        assertEquals(BOXES * BOX_SIZE, copiesOf(ash).size)
    }

    @Test
    fun `a bred Phione repeats the one already owned, and only a bred Phione may`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        val (manaphy, ditto, _) = give(ash, 490, DITTO, 489)
        val id = pairId(leave(ash, manaphy, ditto))
        repeat(2) {
            database.readyAll()
            database.run("UPDATE daycare_eggs SET hatchling = replace(hatchling, '\"pokemonId\":4', '\"pokemonId\":489')")
            assertTrue(hatch(ash, id).startsWith("200 "))
        }

        assertEquals(3, copiesOf(ash).count { it.int("pokemonId") == 489 })
        val caughtTwice = runCatching {
            database.run("UPDATE pokemon_copies SET from_daycare = FALSE WHERE pokemon_id = 489")
        }
        assertTrue(caughtTwice.isFailure)
        val otherLegendary = runCatching {
            database.run("UPDATE pokemon_copies SET pokemon_id = 490, from_daycare = TRUE WHERE from_daycare")
        }
        assertTrue(otherLegendary.isFailure)
    }

    private suspend fun ApplicationTestBuilder.putInTeam(token: String, vararg copyIds: Long) =
        client.put("/api/captures/team") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"copyIds":${copyIds.toList()}}""")
        }.describe()

    private suspend fun ApplicationTestBuilder.farm(token: String) =
        client.get("/api/idle/farm") { bearerAuth(token) }.describe()
}
