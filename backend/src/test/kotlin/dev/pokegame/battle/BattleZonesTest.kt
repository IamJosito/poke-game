package dev.pokegame.battle

import kotlinx.serialization.json.Json
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class BattleZonesTest {
    private val table = BattleZones.load()

    @Test
    fun `the zones are the ones of the design`() {
        val expected = listOf(
            "1 pradera 2-8 rep 1 normal,grass,flying",
            "2 bosque 9-17 rep 8 bug,grass,poison",
            "3 costa 18-26 rep 20 water,flying,electric",
            "4 cueva 27-35 rep 33 rock,ground,fighting",
            "5 ruinas 36-44 rep 45 ghost,psychic,dark",
            "6 nieve 45-54 rep 58 ice,steel,water",
            "7 volcan 55-64 rep 72 fire,rock,ground",
            "8 dragon 65-75 rep 86 dragon,flying,dark",
        )

        assertEquals(
            expected,
            table.zones.map {
                "${it.number} ${it.id} ${it.minLevel}-${it.maxLevel} rep ${it.reputation} ${it.types.joinToString(",")}"
            },
        )
    }

    @Test
    fun `the trainers, their team and the difficulty grow every two zones`() {
        val early = listOf("YOUNGSTER", "BUG_CATCHER", "HIKER")
        val middle = listOf("YOUNGSTER", "BUG_CATCHER", "BLACK_BELT", "EXPERT")
        val late = listOf("HIKER", "BLACK_BELT", "POLICEMAN", "ROUGHNECK")
        val last = listOf("VETERAN", "RISING_STAR", "BURGLAR")

        assertEquals(listOf(early, early, middle, middle, late, late, last, last), table.zones.map { it.trainers })
        assertEquals(listOf(3, 3, 4, 4, 5, 5, 6, 6), table.zones.map { it.maxPokemon })
        assertEquals(
            listOf(Difficulty.EASY, Difficulty.NORMAL, Difficulty.HARD, Difficulty.VERY_HARD).flatMap { listOf(it, it) },
            table.zones.map { it.difficulty },
        )
    }

    @Test
    fun `the legendaries come out from the fifth zone`() {
        assertEquals(listOf(5, 6, 7, 8), table.zones.filter { table.hasLegendaries(it) }.map { it.number })
    }

    @Test
    fun `a zone opens at its reputation and is found by its id`() {
        val cave = checkNotNull(table.zone("cueva"))

        assertFalse(cave.isOpenAt(32))
        assertTrue(cave.isOpenAt(33))
        assertTrue(cave.isOpenAt(100))
        assertNull(table.zone("jungla"))
    }

    @Test
    fun `each win in a row adds five percent up to fifty`() {
        assertEquals(
            listOf(0, 5, 10, 45, 50, 50, 50),
            listOf(0, 1, 2, 9, 10, 11, Int.MAX_VALUE).map(table.streak::of),
        )
    }

    @Test
    fun `an invalid table is refused`() {
        val zone = table.zones.first()
        val second = table.zones[1]

        refuses("the zones must be listed in order, from 1", emptyList())
        refuses("the zones must be listed in order, from 1", listOf(second))
        refuses("two zones have the same id", listOf(zone, second.copy(id = zone.id)))
        refuses("the first zone must be open from the start", listOf(zone.copy(reputation = 2)))
        refuses(
            "a zone cannot open before the previous one",
            listOf(zone, second, table.zones[2].copy(reputation = 5)),
        )
        refuses("there is no zone 5", listOf(zone))
        refuses("pradera has invalid levels", listOf(zone.copy(minLevel = 9)), legendariesFrom = 1)
        refuses("pradera has invalid levels", listOf(zone.copy(maxLevel = 101)), legendariesFrom = 1)
        refuses("bosque can never be opened", listOf(zone, second.copy(reputation = 101)), legendariesFrom = 1)
        refuses("pradera has an unknown type", listOf(zone.copy(types = listOf("light"))), legendariesFrom = 1)
        refuses("pradera has no trainers", listOf(zone.copy(trainers = emptyList())), legendariesFrom = 1)
        refuses("pradera has an unknown trainer", listOf(zone.copy(trainers = listOf("ACE"))), legendariesFrom = 1)
        refuses("pradera has an invalid team", listOf(zone.copy(maxPokemon = 7)), legendariesFrom = 1)
    }

    private fun refuses(message: String, zones: List<BattleZone>, legendariesFrom: Int = 5) {
        val json = Json.encodeToString(
            BattleZones.serializer(),
            table.copy(zones = zones, legendariesFrom = legendariesFrom),
        )
        assertEquals(message, assertFailsWith<IllegalArgumentException> { BattleZones.parse(json) }.message)
    }
}
