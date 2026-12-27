package dev.pokegame.gyms

import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.items.ItemRarity
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.support.int
import dev.pokegame.support.string
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.jsonObject
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** The last species of generation 5 */
internal const val LAST_SPECIES = 649

/** What a leader had in their games though it is of another type */
private val CLASSICS = setOf("whitney" to "clefairy", "clair" to "gyarados")

/** Whether each one of the [team] of [who] can be as it is and know what it knows, and no item is repeated, as in any other team */
internal fun assertAllowed(who: String, team: List<LeaderPokemon>) {
    val natures = Pokedex.natures.map { it.id }
    for (pokemon in team) {
        val name = "$who: ${pokemon.species}"
        val species = Gyms.speciesOf(pokemon)
        assertTrue(species.id <= LAST_SPECIES && !species.legendary, name)
        assertTrue(pokemon.level >= Pokedex.minLevel(species.id), name)
        assertTrue(pokemon.ability in species.abilities.map { it.id }, name)
        assertTrue(pokemon.nature in natures, name)
        assertTrue(pokemon.heldItem?.let(HeldItemCatalog::item) != null || pokemon.heldItem == null, name)
        assertEquals(4, pokemon.moves.toSet().size, name)
        assertEquals(emptySet(), pokemon.moves.toSet() - Pokedex.learnableMoves(species.id, pokemon.level), name)
        assertTrue(pokemon.moves.any { Pokedex.move(it).damageClass != "status" }, name)
    }
    val held = team.mapNotNull { it.heldItem }
    assertEquals(held.toSet().size, held.size, who)
}

/** A table of the league that is well made */
internal val LEAGUE_REWARDS = LeagueRewards(listOf(1, 2, 3, 4), listOf(1, 1, 1, 1), ChampionReward(9, 9, "leftovers", 2))

class GymsTest {
    private val gyms = Gyms.load()

    private fun GymLeader.averageLevel() = team.map { it.level }.average()

    @Test
    fun `there are 5 leaders for each of the 8 medals, one of each region, the same as in the frontend`() {
        val rivals = Json.parseToJsonElement(File("../frontend/src/app/Trainer/catalog/rivals.json").readText()).jsonObject
        val expected = (rivals["leaders"] as JsonArray).map { it.jsonObject }
            .map { listOf(it.string("id"), it.int("medal"), it.string("type"), it.string("region")) }

        assertEquals(expected.toSet(), gyms.leaders.map { listOf(it.id, it.medal, it.type, it.region) }.toSet())
        assertEquals(40, gyms.leaders.size)
        for (medal in 1..MEDALS) {
            assertEquals(5, gyms.leadersOf(medal).map { it.region }.toSet().size)
        }
    }

    @Test
    fun `each team has 6 different Pokemon of the first 5 generations, none legendary and of the type of the leader`() {
        for (leader in gyms.leaders) {
            val species = leader.team.map(Gyms::speciesOf)
            assertEquals(6, species.map { it.id }.toSet().size, leader.id)
            for (one in species) {
                val name = "${leader.id}: ${one.name}"
                assertTrue(one.id <= LAST_SPECIES && !one.legendary, name)
                assertTrue(leader.type in one.types || (leader.id to one.name) in CLASSICS, name)
            }
        }
    }

    @Test
    fun `nobody is below the level its species can have, and what each one is and knows is allowed`() {
        for (leader in gyms.leaders) assertAllowed(leader.id, leader.team)
    }

    @Test
    fun `the ace goes last and is above the rest, and the levels only go up from a leader to the next`() {
        val bounds = listOf(10..15, 16..22, 22..28, 27..33, 32..38, 37..43, 41..47, 45..52)
        for (leader in gyms.leaders) {
            val levels = leader.team.map { it.level }
            assertEquals(levels.sorted(), levels, leader.id)
            assertTrue(levels.last() > levels[4], leader.id)
            assertEquals(levels.first(), gyms.requiredLevel(leader))
        }
        for (medal in 1..MEDALS) {
            val leaders = gyms.leadersOf(medal)
            assertEquals(bounds[medal - 1], leaders.minOf { it.minLevel }..leaders.maxOf { it.maxLevel })
        }
        assertTrue(gyms.leaders.zipWithNext().all { (one, next) -> one.averageLevel() < next.averageLevel() })
    }

    @Test
    fun `each medal pays more than the one before, and repeating a leader far less and nothing but money`() {
        val first = (1..MEDALS).map { gyms.reward(gyms.leadersOf(it).first(), firstWin = true) }
        val again = (1..MEDALS).map { gyms.reward(gyms.leadersOf(it).first(), firstWin = false) }

        assertTrue(first.zipWithNext().all { (one, next) -> one.money < next.money && one.reputation < next.reputation })
        assertTrue(again.zipWithNext().all { (one, next) -> one.money < next.money })
        assertTrue(first.zip(again).all { (one, repeated) -> repeated.money * 10 < one.money })
        assertTrue(again.all { it.reputation == 0 && it.itemId == null })
        // By what they cost, the rare ones, which are not sold, being the best
        val worth = gyms.leaders.map { leader ->
            val item = checkNotNull(HeldItemCatalog.item(checkNotNull(gyms.reward(leader, firstWin = true).itemId)))
            if (item.rarity == ItemRarity.RARE) Long.MAX_VALUE else checkNotNull(item.price)
        }
        assertEquals(worth.sorted(), worth)
        assertEquals(40, gyms.leaders.map { gyms.reward(it, firstWin = true).itemId }.toSet().size)
    }

    @Test
    fun `any leader of a medal gives it and opens the next one`() {
        assertEquals(emptySet(), gyms.medals(emptySet()))
        assertEquals(setOf(1, 2), gyms.medals(setOf("brock", "roxanne", "misty")))
        assertTrue(Gyms.isOpen(1, emptySet()))
        assertFalse(Gyms.isOpen(2, emptySet()))
        assertTrue(Gyms.isOpen(2, setOf(1)))
        assertFalse(Gyms.isOpen(3, setOf(1)))
        assertNull(gyms.leader("oak"))
    }

    @Test
    fun `a table with something missing is not loaded`() {
        val rewards = GymRewards((1..MEDALS).map { MedalReward(it, 10, 10, 1) }, gyms.leaders.associate { it.id to "hard-stone" }, LEAGUE_REWARDS)
        val rivals = LeagueRivals(gyms.league.eliteFour, gyms.league.champions)
        fun refused(leaders: List<GymLeader> = gyms.leaders, table: GymRewards = rewards) =
            assertFailsWith<IllegalArgumentException> { Gyms(leaders, table, rivals) }.message

        assertEquals("two leaders have the same id", refused(gyms.leaders + gyms.leaders.last()))
        assertEquals("the leaders must go by medal", refused(gyms.leaders.reversed()))
        assertEquals("there is a medal without leaders", refused(gyms.leaders.take(35)))
        assertEquals("each medal needs its reward, in order", refused(table = rewards.copy(medals = rewards.medals.drop(1))))
        assertEquals("a reward is empty", refused(table = rewards.copy(medals = rewards.medals.map { it.copy(money = 0) })))
        assertEquals("each leader needs an item", refused(table = rewards.copy(items = emptyMap())))
        assertEquals(
            "the item of falkner is unknown",
            refused(table = rewards.copy(items = rewards.items + ("falkner" to "great-ball"))),
        )
        val last = gyms.leaders.last()
        assertEquals("marlon has no team", refused(gyms.leaders.dropLast(1) + last.copy(team = emptyList())))
        val unknown = last.copy(team = last.team.map { it.copy(species = "missingno") })
        assertEquals("there is no missingno", refused(gyms.leaders.dropLast(1) + unknown))
    }
}
