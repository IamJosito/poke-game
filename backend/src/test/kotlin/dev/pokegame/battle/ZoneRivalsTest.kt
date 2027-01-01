package dev.pokegame.battle

import dev.pokegame.captures.WildMeeting
import dev.pokegame.captures.WildPlace
import dev.pokegame.captures.generateWild
import dev.pokegame.captures.newPokemon
import dev.pokegame.captures.wildLimits
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.pokedex.Species
import dev.pokegame.wallet.Berry
import dev.pokegame.wallet.BerryEffect
import dev.pokegame.wallet.Rarity
import dev.pokegame.wallet.rarityOf
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class ZoneRivalsTest {
    private val table = BattleZones.load()

    private fun zone(id: String) = checkNotNull(table.zone(id))

    private fun team(level: Int, size: Int = 6) = List(size) { newPokemon(25, false, level, Random(1)) }

    private fun trainers(zone: BattleZone, times: Int = 300, size: Int = 6) = Random(5).let { random ->
        List(times) { zoneTrainer(zone, team(60, size), 0, random) }
    }

    private fun wilds(zone: BattleZone, reputation: Int = 100, times: Int = 1500) = Random(9).let { random ->
        List(times) {
            zoneWild(zone, table.hasLegendaries(zone), random) { level, place ->
                WildMeeting(generateWild(wildLimits(reputation), emptyList(), random = random, level = level, place = place), true, null)
            }
        }
    }

    @Test
    fun `the rivals have any level of the zone, whatever the team is like`() {
        for ((id, levels) in listOf("pradera" to 2..8, "dragon" to 65..75)) {
            assertEquals(levels.toSet(), trainers(zone(id)).flatMap { it.team }.map { it.level }.toSet())
            assertEquals(levels.toSet(), wilds(zone(id)).map { it.team.single().level }.toSet())
        }
    }

    @Test
    fun `nobody is of a level its species cannot have, and everybody knows some move`() {
        val rivals = table.zones.flatMap { trainers(it, 60) + wilds(it, times = 200) }.flatMap { it.team }

        assertTrue(rivals.all { it.level >= Pokedex.minLevel(it.pokemonId) && it.moves.isNotEmpty() })
    }

    @Test
    fun `a trainer is of any class of the zone and as hard as it, with no more Pokemon than it says nor than the team`() {
        for (zone in table.zones) {
            val rivals = trainers(zone)
            assertEquals(zone.trainers.toSet(), rivals.map { it.rules.trainer!!.name }.toSet())
            assertEquals(setOf(zone.difficulty), rivals.map { it.rules.difficulty }.toSet())
            assertEquals(setOf(zone.maxPokemon), rivals.map { it.team.size }.toSet())
            assertEquals(setOf(2), trainers(zone, 10, size = 2).map { it.team.size }.toSet())
            assertTrue(rivals.all { it.rules.opponent == OpponentKind.TRAINER && it.rules.zone == zone.id && !it.rules.canFlee })
        }
        assertEquals(35, zoneTrainer(zone("costa"), team(5), 35, Random(1)).rules.moneyBonus)
    }

    @Test
    fun `a wild one can be caught and fled, and is as hard as the zone`() {
        val rules = wilds(zone("nieve"), times = 1).single().rules

        val expected = BattleRules(
            OpponentKind.WILD,
            Difficulty.HARD,
            canFlee = true,
            catching = CatchRules(true),
            zone = "nieve",
        )
        assertEquals(expected, rules)
        assertNull(rules.trainer)
    }

    @Test
    fun `there are wild legendaries from the fifth zone on, and trainers never bring them`() {
        for (zone in table.zones) {
            val legendaries = wilds(zone).count { rarityOf(it.team.single().pokemonId) == Rarity.LEGENDARY }
            assertEquals(zone.number >= 5, legendaries > 0, zone.id)
            assertFalse(trainers(zone).flatMap { it.team }.any { rarityOf(it.pokemonId) == Rarity.LEGENDARY }, zone.id)
        }
    }

    /** How much of [species] is of the [types] once those count twice, times [berry] for the ones of its type */
    private fun share(species: List<Species>, types: List<String>, berry: Berry? = null): Double {
        fun weight(one: Species) = (if (one.types.any(types::contains)) 2 else 1) * (if (berry?.type in one.types) 4 else 1)
        return species.filter { it.types.any(types::contains) }.sumOf(::weight).toDouble() / species.sumOf(::weight)
    }

    @Test
    fun `the types of the zone come out twice as often among the trainers`() {
        for (zone in table.zones) {
            val rivals = trainers(zone, 1500).flatMap { it.team }
            val expected = (zone.minLevel..zone.maxLevel).map { level ->
                val fit = Pokedex.species.filter {
                    rarityOf(it.id) != Rarity.LEGENDARY && Pokedex.minLevel(it.id) <= level &&
                        Pokedex.movesAt(it.id, level).isNotEmpty()
                }
                share(fit, zone.types)
            }.average()

            val seen = rivals.count { Pokedex.species(it.pokemonId).types.any(zone.types::contains) }.toDouble() / rivals.size
            assertEquals(expected, seen, 0.03, zone.id)
        }
    }

    @Test
    fun `and among the wild ones of each rarity, multiplied by the berry of a type`() {
        val zone = zone("cueva")
        val level = 30
        val commons = Pokedex.species.filter {
            rarityOf(it.id) == Rarity.COMMON && Pokedex.minLevel(it.id) <= level && Pokedex.movesAt(it.id, level).isNotEmpty()
        }
        val ofAType = Berry("shuca-berry", 600, BerryEffect.MORE_OF_A_TYPE, "ground")
        for (berry in listOf(null, ofAType)) {
            val random = Random(3)
            val met = List(6000) {
                generateWild(wildLimits(1), listOfNotNull(berry), random = random, level = level, place = WildPlace(zone.types))
            }.map { Pokedex.species(it.pokemonId) }.filter { rarityOf(it.id) == Rarity.COMMON }

            val seen = met.count { it.types.any(zone.types::contains) }.toDouble() / met.size
            assertEquals(share(commons, zone.types, berry), seen, 0.03, "$berry")
        }
    }

    @Test
    fun `the reputation still decides how rare the wild ones are`() {
        fun rares(reputation: Int) =
            wilds(zone("pradera"), reputation).count { rarityOf(it.team.single().pokemonId) == Rarity.RARE }

        assertTrue(rares(100) > rares(1) * 3, "${rares(1)} and ${rares(100)}")
    }
}
