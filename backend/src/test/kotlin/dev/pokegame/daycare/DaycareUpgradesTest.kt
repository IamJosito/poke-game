package dev.pokegame.daycare

import dev.pokegame.captures.BOXES
import dev.pokegame.captures.BOX_SIZE
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.shinyshop.ShinyCatalog
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.TestClock
import dev.pokegame.support.bool
import dev.pokegame.support.describe
import dev.pokegame.support.int
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.string
import dev.pokegame.support.withApi
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import java.time.Duration
import java.time.Instant
import javax.sql.DataSource
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

private const val CHARMANDER = 4
private const val DITTO = 132

/** Every draw of a range gives [roll], as far as the range goes: 0 makes any chance happen */
private class Fixed(private val roll: Int) : Random() {
    override fun nextBits(bitCount: Int): Int = if (bitCount == 32) roll * 2 else 0
}

private fun refused(error: String, code: String) = """409 {"error":"$error","code":"$code"}"""

private val NOT_READY = refused("That egg is not ready yet", "EGG_NOT_READY")
private val NO_EGG = refused("There is no egg to take yet", "NO_MYSTERY_EGG")
private val NOT_OWNED = refused("The mystery egg is not yours", "NOT_OWNED")
private val FULL = refused("The Boxes are full", "BOXES_FULL")
private val NO_ROOM_FOR_TWINS = refused("They are twins and the Boxes need room for two", "NO_ROOM_FOR_TWINS")

/** As if the account had won that many battles */
private fun DataSource.wins(battles: Int, random: Random = Random.Default) {
    val users = strings("SELECT id FROM users").map { it.toLong() }
    repeat(battles) {
        transaction(Database.connect(this)) {
            users.forEach { advanceDaycare(it, random, ShinyCatalog.load()) }
        }
    }
}

private fun mystery(answer: String): String =
    checkNotNull(Regex(""""mysteryEgg":\{[^}]*\}""").find(answer)) { answer }.value

private fun egg(stage: String, wins: Int = 0, needed: Int = 0) =
    """"mysteryEgg":{"stage":"$stage","wins":$wins,"needed":$needed}"""

private suspend fun ApplicationTestBuilder.take(token: String?) =
    postJson("/api/daycare/mystery-egg", "", token).describe()

private suspend fun ApplicationTestBuilder.open(token: String?) =
    postJson("/api/daycare/mystery-egg/hatch", "", token).describe()

/** An account with a Charmander and a Ditto left as a couple; answers the token and the id of the couple */
private suspend fun ApplicationTestBuilder.couple(database: DataSource): Pair<String, String> {
    val ash = registerAndGetToken("ash")
    val (charmander, ditto) = give(ash, CHARMANDER, DITTO)
    assertTrue(leave(ash, charmander, ditto).startsWith("200 "))
    return ash to database.strings("SELECT id FROM daycare_pairs").single()
}

/** Makes the species of the held egg one that takes four battles */
private fun DataSource.holdCharmander() = run("UPDATE mystery_eggs SET species_id = $CHARMANDER")

class DaycareUpgradesTest {
    @Test
    fun `half the battles hatch an egg, rounding up, and as many leave it`() {
        val incubator = DaycarePerks(hatchPercent = 50)

        assertEquals(listOf(1, 1, 2, 2, 3, 4), listOf(1, 2, 3, 4, 5, 8).map(incubator::battlesToHatch))
        assertEquals(5, DaycarePerks().battlesToHatch(5))
        assertFalse(DaycarePerks().laysTwins(Fixed(0)))
        assertTrue(DaycarePerks(twinsPercent = 20).laysTwins(Fixed(19)))
        assertFalse(DaycarePerks(twinsPercent = 20).laysTwins(Fixed(20)))
    }

    @Test
    fun `the incubator halves the battles of an egg and not those to leave it`() = withApi { database ->
        couple(database)
        database.grant("incubator")

        database.wins(2)
        assertEquals(listOf("breeding 2/3"), database.progress())
        database.wins(3)

        val daycare = database.strings("SELECT wins || '/' || battles_needed FROM daycare_eggs")
        // The official ones stay saved, and two of them are enough
        assertEquals(listOf("2/4"), daycare)
    }

    @Test
    fun `the incubator bought with an egg on its way counts for it`() = withApi { database ->
        val (ash, id) = couple(database)
        database.wins(5)
        assertTrue(""""stage":"incubating","wins":2,"needed":4""" in daycare(ash))
        database.wins(1)
        assertEquals(NOT_READY, hatch(ash, id))

        database.grant("incubator")

        assertTrue(""""stage":"ready","wins":2,"needed":2""" in daycare(ash))
        assertTrue(hatch(ash, id).startsWith("200 "))
    }

    @Test
    fun `the upgrade bought with tokens gives three places`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        database.run("INSERT INTO wallets (user_id, shiny_tokens) SELECT id, 5 FROM users ON CONFLICT (user_id) DO UPDATE SET shiny_tokens = 5")
        assertTrue(""""slots":1,"maxSlots":3""" in daycare(ash))

        assertTrue(postJson("/api/shiny-shop/daycare-slots/buy", "", ash).describe().startsWith("200 "))

        assertTrue(""""slots":3,"maxSlots":3""" in daycare(ash))
    }

    @Test
    fun `without the upgrade no egg brings twins, and one already left does not change`() =
        withApi(random = Fixed(0)) { database ->
            val (ash, id) = couple(database)
            database.wins(3, Fixed(0))
            database.grant("twins")
            database.wins(4, Fixed(0))

            assertEquals(listOf(""), database.strings("SELECT twin FROM daycare_eggs"))
            assertFalse(""""twin":""" in hatch(ash, id))
        }

    @Test
    fun `twins need room for the two, and stay the same until there is`() = withApi(random = Fixed(0)) { database ->
        val (ash, id) = couple(database)
        database.grant("twins")
        give(ash, *IntArray(BOXES * BOX_SIZE - 3) { 25 })
        database.wins(7, Fixed(0))
        val drawn = database.strings("SELECT hatchling || twin FROM daycare_eggs").single()
        assertTrue(""""stage":"ready"""" in daycare(ash))

        // Only one place is free
        assertEquals(NO_ROOM_FOR_TWINS, hatch(ash, id))
        assertEquals(drawn, database.strings("SELECT hatchling || twin FROM daycare_eggs").single())
        assertEquals(BOXES * BOX_SIZE - 1, copiesOf(ash).size)

        database.run("DELETE FROM pokemon_copies WHERE id = (SELECT max(id) FROM pokemon_copies)")
        val answer = hatch(ash, id)

        assertTrue(""""twin":{"copy":""" in answer, answer)
        val born = copiesOf(ash).filter { it.int("pokemonId") == CHARMANDER && it.int("level") == 1 }
        assertEquals(2, born.size)
        assertEquals(listOf(true, true), born.map { it.bool("shiny") })
        assertTrue(database.strings("SELECT shiny_tokens FROM wallets WHERE shiny_tokens > 0").isEmpty())
    }

    @Test
    fun `twins opened at once by several hatch only once`() = withApi { database ->
        val (ash, id) = couple(database)
        database.grant("twins")
        database.wins(7, Fixed(0))

        val answers = coroutineScope { List(4) { async { hatch(ash, id) } }.awaitAll() }

        assertEquals(1, answers.count { it.startsWith("200 ") })
        assertEquals(4, copiesOf(ash).size)
    }

    @Test
    fun `there is no mystery egg without the upgrade`() = withApi { database ->
        val ash = registerAndGetToken("ash")

        assertFalse("mysteryEgg" in daycare(ash))
        assertEquals(NOT_OWNED, take(ash))
        assertEquals(NOT_READY, open(ash))
        assertTrue(take(null).startsWith("401 "))
        assertTrue(open(null).startsWith("401 "))
        database.wins(1)
        assertTrue(database.strings("SELECT user_id FROM mystery_eggs").isEmpty())
    }

    @Test
    fun `the mystery egg hatches a missing species that stays unknown until then`() =
        withApi(random = Fixed(0)) { database ->
            val ash = registerAndGetToken("ash")
            database.grant("mystery-egg")
            assertEquals(egg("available"), mystery(daycare(ash)))

            val taken = take(ash)
            database.holdCharmander()

            assertFalse("pokemonId" in taken, taken)
            assertEquals(egg("incubating", 0, 4), mystery(daycare(ash)))
            assertEquals(NO_EGG, take(ash))
            assertEquals(NOT_READY, open(ash))
            database.wins(6)
            assertEquals(egg("ready", 4, 4), mystery(daycare(ash)))

            val answer = open(ash)

            val inherited = """"newSpecies":true,"natureFrom":null,"abilityFrom":null,"eggMoves":[]"""
            assertTrue(inherited in answer, answer)
            val born = copiesOf(ash).single()
            assertEquals(CHARMANDER to 1, born.int("pokemonId") to born.int("level"))
            assertTrue(born.bool("shiny"))
            assertTrue(database.strings("SELECT shiny_tokens FROM wallets WHERE shiny_tokens > 0").isEmpty())
            assertEquals(egg("waiting"), mystery(daycare(ash)))
            assertEquals(NOT_READY, open(ash))
            assertEquals(NO_EGG, take(ash))
        }

    @Test
    fun `it is not of a couple, brings no twins and the incubator halves it too`() = withApi { database ->
        val (ash, _) = couple(database)
        database.grant("mystery-egg", "incubator", "twins")
        take(ash)
        database.holdCharmander()

        assertTrue(""""slots":1,""" in daycare(ash))
        assertEquals(egg("incubating", 0, 2), mystery(daycare(ash)))
        database.wins(2, Fixed(0))
        val answer = open(ash)

        assertFalse(""""twin":""" in answer, answer)
        assertEquals(3, copiesOf(ash).size)
    }

    @Test
    fun `the next one comes on Monday at midnight in Spain, and they do not pile up`() {
        val clock = TestClock(Instant.parse("2027-03-22T10:00:00Z"))
        assertEquals("2027-03-22", mysteryWeek(clock).toString())
        // Winter time: Monday starts at 23:00 UTC of Sunday
        assertEquals("2027-03-15", mysteryWeek(TestClock(Instant.parse("2027-03-21T22:59:59Z"))).toString())
        assertEquals("2027-03-22", mysteryWeek(TestClock(Instant.parse("2027-03-21T23:00:00Z"))).toString())
        // Summer time started on the 28th: at 22:00 UTC
        assertEquals("2027-03-22", mysteryWeek(TestClock(Instant.parse("2027-03-28T21:59:59Z"))).toString())
        assertEquals("2027-03-29", mysteryWeek(TestClock(Instant.parse("2027-03-28T22:00:00Z"))).toString())

        withApi(clock) { database ->
            val ash = registerAndGetToken("ash")
            database.grant("mystery-egg")
            take(ash)
            database.holdCharmander()

            // Two weeks later the egg is still the one held, and no other is taken
            clock.advance(Duration.ofDays(14))
            assertEquals(NO_EGG, take(ash))
            database.wins(4)
            assertTrue(open(ash).startsWith("200 "))
            assertEquals(egg("available"), mystery(daycare(ash)))
            take(ash)
            database.holdCharmander()
            database.wins(4)
            assertTrue(open(ash).startsWith("200 "))
            assertEquals(egg("waiting"), mystery(daycare(ash)))
        }
    }

    @Test
    fun `several asking at once take a single egg`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        database.grant("mystery-egg")

        val answers = coroutineScope { List(4) { async { take(ash) } }.awaitAll() }

        assertEquals(1, answers.count { it.startsWith("200 ") })
        assertEquals(listOf("1"), database.strings("SELECT taken FROM mystery_eggs"))
    }

    @Test
    fun `with the Boxes full the mystery egg stays ready`() = withApi { database ->
        val ash = registerAndGetToken("ash")
        database.grant("mystery-egg")
        take(ash)
        database.holdCharmander()
        database.wins(4)
        give(ash, *IntArray(BOXES * BOX_SIZE) { 25 })

        assertEquals(FULL, open(ash))
        assertEquals(egg("ready", 4, 4), mystery(daycare(ash)))
    }

    @Test
    fun `only species that an egg gives and the user is missing may come, and with all of them none does`() =
        withApi { database ->
            val pool = EGG_SPECIES
            assertTrue(CHARMANDER in pool && 172 in pool && 29 in pool && 32 in pool)
            // No evolution, Ditto, Unown, legendary or mythical
            assertTrue(listOf(5, 25, DITTO, 201, 150, 151, 489).none { it in pool })
            assertTrue(pool.none { Pokedex.species(it).legendary })

            val ash = registerAndGetToken("ash")
            database.grant("mystery-egg")
            val missing = pool.last()
            give(ash, *(pool - missing).toIntArray())
            take(ash)
            assertEquals(listOf("$missing"), database.strings("SELECT species_id FROM mystery_eggs"))
            // The Pokédex completed with the egg on its way: it keeps the species it already had
            give(ash, missing)
            database.wins(hatchBattles(missing))
            assertTrue(open(ash).startsWith("200 "))

            database.run("DELETE FROM mystery_eggs")
            assertEquals(egg("complete"), mystery(daycare(ash)))
            assertEquals(refused("No species of an egg is missing", "NOTHING_MISSING"), take(ash))
        }

    @Test
    fun `the reset of an account takes the mystery egg and the twins with it`() = withApi { database ->
        val (ash, _) = couple(database)
        database.grant("mystery-egg", "twins")
        take(ash)
        database.wins(3, Fixed(0))
        promoteLocalAdmins(database, "ash")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", ash)
        val id = database.strings("SELECT id FROM users").single()

        assertTrue(postJson("/api/admin/users/$id/reset", "", ash).describe().startsWith("204"))

        assertTrue(database.strings("SELECT user_id FROM mystery_eggs").isEmpty())
        assertTrue(database.strings("SELECT pair_id FROM daycare_eggs").isEmpty())
    }

    @Test
    fun `the mystery egg and one of twins count one egg each for the mission and the Pokedex`() =
        withApi(random = Fixed(0)) { database ->
            val (ash, id) = couple(database)
            database.grant("mystery-egg", "twins")
            // With Ditto and what the mystery egg holds, one hundred species
            give(ash, *(1..99).filter { it != CHARMANDER }.toIntArray())
            take(ash)
            database.holdCharmander()
            database.wins(7, Fixed(0))

            assertTrue(""""twin":""" in hatch(ash, id))
            assertEquals(listOf("1"), database.eggsOfTheWeek())
            assertTrue(open(ash).startsWith("200 "))
            assertEquals(listOf("2"), database.eggsOfTheWeek())
            assertEquals(
                listOf("species-100"),
                database.strings("SELECT source FROM shiny_token_claims WHERE source LIKE 'species-%'"),
            )
        }
}

private fun DataSource.eggsOfTheWeek() =
    strings("SELECT progress FROM weekly_mission_progress WHERE mission = 'hatch-eggs'")
