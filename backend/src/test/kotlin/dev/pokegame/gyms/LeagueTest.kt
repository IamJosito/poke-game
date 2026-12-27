package dev.pokegame.gyms

import dev.pokegame.battle.Difficulty
import dev.pokegame.battle.LeagueMatch
import dev.pokegame.battle.TrainerCategory
import dev.pokegame.battle.leagueRival
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.items.ItemRarity
import dev.pokegame.support.string
import java.io.File
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.jsonObject

/** What a rival had in their games though it is of another type */
private val CLASSICS = setOf(
    "kanto/lorelei" to "slowbro", "kanto/bruno" to "onix", "johto/bruno" to "onix", "kanto/agatha" to "arbok",
    "kanto/agatha" to "golbat", "kanto/lance" to "gyarados", "kanto/lance" to "aerodactyl", "johto/koga" to "forretress",
    "johto/karen" to "vileplume", "johto/karen" to "gengar", "sinnoh/aaron" to "drapion", "sinnoh/flint" to "steelix",
    "hoenn/steven" to "claydol", "hoenn/steven" to "cradily", "hoenn/steven" to "armaldo", "johto/lance" to "gyarados",
    "johto/lance" to "aerodactyl", "johto/lance" to "charizard", "unova/iris" to "aggron", "unova/iris" to "lapras",
    "unova/iris" to "archeops",
)

class LeagueTest {
    private val gyms = Gyms.load()
    private val league = gyms.league
    private val all = league.eliteFour + league.champions

    @Test
    fun `there are the Elite Four and the Champion of the 5 regions, the same as in the frontend`() {
        val rivals = Json.parseToJsonElement(File("../frontend/src/app/Trainer/catalog/rivals.json").readText()).jsonObject
        fun keys(list: String) = (rivals[list] as JsonArray).map { it.jsonObject }.map { "${it.string("region")}/${it.string("id")}" }.toSet()

        assertEquals(keys("eliteFour"), league.eliteFour.map { it.key }.toSet())
        assertEquals(keys("champions"), league.champions.map { it.key }.toSet())
        assertEquals(20 to 5, league.eliteFour.size to league.champions.size)
    }

    @Test
    fun `each team has 6 different Pokemon that can be as they are, of the type of the rival if they have one`() {
        for (rival in all) {
            assertAllowed(rival.key, rival.team)
            assertEquals(6, rival.team.map { it.species }.toSet().size, rival.key)
            for (pokemon in rival.team) {
                val own = rival.type == null || rival.type in Gyms.speciesOf(pokemon).types
                assertTrue(own || (rival.key to pokemon.species) in CLASSICS, "${rival.key}: ${pokemon.species}")
            }
        }
        assertEquals(setOf("kanto/blue", "sinnoh/cynthia"), all.filter { it.type == null }.map { it.key }.toSet())
    }

    @Test
    fun `the levels are above those of the last medal, and the ace goes last`() {
        val lastMedal = gyms.leadersOf(MEDALS).maxOf { leader -> leader.team.map { it.level }.average() }
        for (rival in all) {
            val levels = rival.team.map { it.level }
            assertEquals(levels.sorted(), levels, rival.key)
            assertTrue(levels.last() > levels[4], rival.key)
            assertTrue(rival.averageLevel > lastMedal, rival.key)
        }
        fun bounds(rivals: List<LeagueRival>) = rivals.minOf { it.minLevel }..rivals.maxOf { it.team.last().level }
        assertEquals(50..57, bounds(league.eliteFour))
        assertEquals(55..62, bounds(league.champions))
        assertTrue(league.eliteFour.maxOf { it.averageLevel } < league.champions.minOf { it.averageLevel })
        assertEquals(50, league.requiredLevel)
    }

    @Test
    fun `a draw has four different ones from the weakest to the strongest and a Champion, and anybody can come out`() {
        val draws = List(2000) { league.draw(Random(it)) }

        for (rivals in draws) {
            assertEquals(5, rivals.map { it.id }.toSet().size)
            assertEquals(listOf(false, false, false, false, true), rivals.map { league.isChampion(it) })
            val levels = rivals.map { it.averageLevel }
            assertEquals(levels.sorted(), levels)
        }
        assertEquals(all.map { it.key }.toSet(), draws.flatten().map { it.key }.toSet())
        assertTrue(draws.any { rivals -> rivals.map { it.region }.toSet().size > 1 })
    }

    @Test
    fun `each rival fights with their team as a boss of their own class`() {
        val lorelei = league.rival("kanto/lorelei")
        val first = leagueRival(lorelei, 1, Random(1))
        val last = leagueRival(league.rival("sinnoh/cynthia"), 5, Random(1))

        assertEquals(lorelei.team.map { it.level }, first.team.map { it.level })
        assertEquals(lorelei.team.map { it.heldItem }, first.team.map { it.heldItem })
        assertEquals(TrainerCategory.ELITE_FOUR to TrainerCategory.CHAMPION, first.rules.trainer to last.rules.trainer)
        assertEquals(LeagueMatch("sinnoh/cynthia", 5), last.rules.league)
        assertEquals(Difficulty.BOSS, first.rules.difficulty)
        assertFalse(first.rules.canFlee)
    }

    @Test
    fun `the first wins pay more and more, and starting over and leaving pays less than a leader`() {
        val first = (1..LEAGUE_BATTLES).map { league.reward(it, firstWin = true) }
        val again = (1..LEAGUE_BATTLES).map { league.reward(it, firstWin = false) }
        val leader = gyms.leadersOf(MEDALS).first()

        assertTrue(first.zipWithNext().all { (one, next) -> one.money < next.money })
        assertTrue(again.zipWithNext().all { (one, next) -> one.money < next.money })
        assertTrue(first.last().money > gyms.reward(leader, firstWin = true).money)
        assertTrue(first.last().reputation > gyms.reward(leader, firstWin = true).reputation)
        assertEquals(ItemRarity.RARE, HeldItemCatalog.item(checkNotNull(first.last().itemId))?.rarity)
        assertTrue((first.dropLast(1) + again).all { it.reputation == 0 && it.itemId == null })
        // However many of the first battles are won before leaving, a leader of the last medal pays more for each one
        val repeated = gyms.reward(leader, firstWin = false).money
        for (battles in 1..ELITE_RIVALS) {
            assertTrue(again.take(battles).sumOf { it.money } <= repeated * battles, "$battles")
        }
    }

    @Test
    fun `a table with something missing is not loaded`() {
        val rivals = LeagueRivals(league.eliteFour, league.champions)
        fun refused(some: LeagueRivals = rivals, table: LeagueRewards = LEAGUE_REWARDS) =
            assertFailsWith<IllegalArgumentException> { League(some, table) }.message
        fun with(champion: LeagueRival) = rivals.copy(champions = listOf(champion))
        val blue = league.rival("kanto/blue")

        assertEquals("two rivals of the league are the same", refused(rivals.copy(champions = listOf(blue, blue))))
        assertEquals("the league has too few rivals", refused(rivals.copy(eliteFour = league.eliteFour.take(4))))
        assertEquals("the league has too few rivals", refused(rivals.copy(champions = emptyList())))
        assertEquals("kanto/blue has no team", refused(with(blue.copy(team = emptyList()))))
        assertEquals("there is no missingno", refused(with(blue.copy(team = listOf(blue.team.first().copy(species = "missingno"))))))
        assertEquals("each battle of the league needs its reward", refused(table = LEAGUE_REWARDS.copy(battles = listOf(1))))
        assertEquals("a reward of the league is empty", refused(table = LEAGUE_REWARDS.copy(repeatBattles = listOf(1, 1, 1, 0))))
        val wrong = LEAGUE_REWARDS.champion.copy(item = "great-ball")
        assertEquals("the item of the Champion is unknown", refused(table = LEAGUE_REWARDS.copy(champion = wrong)))
    }
}
