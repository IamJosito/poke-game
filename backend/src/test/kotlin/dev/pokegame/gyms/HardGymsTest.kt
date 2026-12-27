package dev.pokegame.gyms

import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.items.ItemRarity
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotEquals
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

/** The least a capture pays */
private const val CAPTURE_MONEY = 300

/** What each one had in their games, or goes well with them, though it is of another type */
private val OTHER_TYPES = setOf(
    "whitney" to "clefable", "clair" to "gyarados", "kanto/lorelei" to "slowbro", "sinnoh/aaron" to "drapion",
    "johto/koga" to "forretress", "johto/karen" to "gengar", "kanto/agatha" to "crobat", "kanto/lance" to "gyarados",
    "kanto/lance" to "aerodactyl", "hoenn/steven" to "claydol", "hoenn/steven" to "cradily", "hoenn/steven" to "armaldo",
    "unova/iris" to "aggron", "unova/iris" to "lapras", "unova/iris" to "archeops", "johto/lance" to "gyarados",
    "johto/lance" to "aerodactyl", "johto/lance" to "charizard",
)

class HardGymsTest {
    private val all = GymLeagues.load()
    private val normal = all[GymDifficulty.NORMAL]
    private val hard = all[GymDifficulty.HARD]

    private fun rivals(gyms: Gyms) = gyms.league.run { eliteFour + champions }

    /** Every team, by who has it, with its type */
    private fun teams(gyms: Gyms): Map<String, Pair<String?, List<LeaderPokemon>>> =
        gyms.leaders.associate { it.id to (it.type to it.team) } + rivals(gyms).associate { it.key to (it.type to it.team) }

    @Test
    fun `there are the same leaders and the same league as in normal, with other teams`() {
        fun who(gyms: Gyms) = gyms.leaders.map { it.copy(team = emptyList()) } to
            gyms.league.run { listOf(eliteFour, champions) }.map { some -> some.map { it.copy(team = emptyList()) } }

        assertEquals(who(normal), who(hard))
        val before = teams(normal)
        for ((name, team) in teams(hard)) assertNotEquals(before.getValue(name), team, name)
    }

    @Test
    fun `each team has 6 different Pokemon at level 50 that can be as they are, almost all of the type of who has them`() {
        for ((name, typed) in teams(hard)) {
            val (type, team) = typed
            assertAllowed(name, team)
            assertEquals(6, team.map { it.species }.toSet().size, name)
            assertEquals(setOf(50), team.map { it.level }.toSet(), name)
            for (pokemon in team) {
                assertNotNull(pokemon.heldItem, name)
                val own = type == null || type in Gyms.speciesOf(pokemon).types
                assertTrue(own || (name to pokemon.species) in OTHER_TYPES, "$name: ${pokemon.species}")
            }
        }
    }

    @Test
    fun `no level is asked for`() {
        assertEquals(setOf(1), hard.leaders.map { hard.requiredLevel(it) }.toSet())
        assertEquals(1, hard.league.requiredLevel)
        assertEquals(50, normal.league.requiredLevel)
    }

    @Test
    fun `the first win pays far more than in normal, and repeating somewhat more but less than a capture`() {
        for ((leader, before) in hard.leaders.zip(normal.leaders)) {
            val first = hard.reward(leader, firstWin = true)
            val again = hard.reward(leader, firstWin = false)
            assertTrue(first.money >= normal.reward(before, firstWin = true).money * 2, leader.id)
            assertTrue(first.reputation > normal.reward(before, firstWin = true).reputation, leader.id)
            assertTrue(again.money > normal.reward(before, firstWin = false).money, leader.id)
            assertTrue(again.money < CAPTURE_MONEY, leader.id)
            assertEquals(0 to null, again.reputation to again.itemId)
        }
        fun items(gyms: Gyms) = gyms.leaders.map { checkNotNull(gyms.reward(it, firstWin = true).itemId) } +
            checkNotNull(gyms.league.reward(LEAGUE_BATTLES, firstWin = true).itemId)
        assertEquals(82, (items(normal) + items(hard)).toSet().size)
        val rarities = items(hard).map { HeldItemCatalog.item(it)?.rarity }
        assertTrue(rarities.none { it == ItemRarity.COMMON })
        assertEquals(List(6) { ItemRarity.RARE }, rarities.takeLast(6))
    }

    @Test
    fun `the league pays more than in normal, and starting over and leaving less than the last leaders`() {
        for (number in 1..LEAGUE_BATTLES) {
            for (firstWin in listOf(true, false)) {
                val money = hard.league.reward(number, firstWin).money
                assertTrue(money > normal.league.reward(number, firstWin).money, "$number $firstWin")
            }
        }
        val again = (1..LEAGUE_BATTLES).map { hard.league.reward(it, firstWin = false).money }
        val leader = hard.reward(hard.leadersOf(MEDALS).first(), firstWin = false).money
        for (battles in 1..ELITE_RIVALS) assertTrue(again.take(battles).sum() <= leader * battles, "$battles")
        assertTrue(again.sum() < CAPTURE_MONEY * LEAGUE_BATTLES)
    }

    @Test
    fun `the difficulties are found by the name they have in the API`() {
        assertEquals(GymDifficulty.HARD, GymDifficulty.of("hard"))
        assertEquals(GymDifficulty.NORMAL, GymDifficulty.of("normal"))
        assertEquals(null, GymDifficulty.of("random"))
    }
}
