package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Critical
import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Item
import dev.pokegame.captures.NewPokemon
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.pokedex.StatBlock
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

private const val MEW = 151
private const val DITTO = 132

class SpeciesItemsTest : DuelTest() {
    private fun NewPokemon.holding(item: String?) = copy(heldItem = item)
    private fun TurnResult.dealt() = all<Damage>().first { it.side == foe && it.source == DamageSource.MOVE }.amount

    @Test
    fun `the 42 items of the family are all here or waiting for their Pokemon`() {
        val family = HeldItemCatalog.ITEMS.filter { it.family == "species" }.map { it.id }.toSet()
        assertEquals(42, family.size)
        assertEquals(22, SPECIES_ITEMS.size)
        assertEquals(20, AWAITING_THEIR_POKEMON.size)
        assertEquals(family, SPECIES_ITEMS.keys + AWAITING_THEIR_POKEMON)
        assertTrue(SPECIES_ITEMS.values.all { !it.holders.isNullOrEmpty() })
    }

    @Test
    fun `in the hands of another one they change nothing, nor do those that wait`() {
        for (move in listOf("tackle", "swift", "dragon-claw")) {
            fun turn(item: String?) = duel(plain(SNORLAX, move).holding(item), plain(MEW, move).holding(item)).play(move, move, Random(3))
            val plain = turn(null)
            (SPECIES_ITEMS.keys + AWAITING_THEIR_POKEMON).forEach {
                assertEquals(plain.events, turn(it).events, "$it $move")
                assertFalse(turn(it).mine.itemSeen, it)
            }
        }
    }

    /** What [id] deals with [move] holding [item], with its stats changed by [stats] */
    private fun hit(id: Int, move: String, item: String?, stats: (StatBlock) -> StatBlock = { it }) =
        duel(plain(id, move).holding(item), plain(MEW, "splash")).withPlayer { it.copy(stats = stats(it.stats)) }.play(move)

    @Test
    fun `Light Ball doubles both attacks of Pikachu and Thick Club the Attack of Cubone and Marowak`() {
        val physical = { it: StatBlock -> it.copy(attack = it.attack * 2) }
        val special = { it: StatBlock -> it.copy(specialAttack = it.specialAttack * 2) }
        assertEquals(hit(PIKACHU, "tackle", null, physical).events, hit(PIKACHU, "tackle", "light-ball").events)
        assertEquals(hit(PIKACHU, "swift", null, special).events, hit(PIKACHU, "swift", "light-ball").events)
        for (id in listOf(104, 105)) {
            assertEquals(hit(id, "tackle", null, physical).events, hit(id, "tackle", "thick-club").events)
            assertEquals(hit(id, "swift", null).events, hit(id, "swift", "thick-club").events)
        }
        // Raichu is another one
        assertEquals(hit(26, "tackle", null).events, hit(26, "tackle", "light-ball").events)
    }

    @Test
    fun `Leek and Lucky Punch bring the critical hits to one in two`() {
        for ((id, item) in listOf(83 to "stick", 113 to "lucky-punch")) {
            fun critical(id: Int, item: String?, odds: Int) =
                duel(plain(id, "tackle").holding(item), plain(MEW, "splash")).play("tackle", random = Draws(odds, 0)).all<Critical>().size
            assertEquals(1, critical(id, item, 2), item)
            assertEquals(0, critical(id, item, 24), item)
            assertEquals(1, critical(id, null, 24), item)
            assertEquals(1, critical(SNORLAX, item, 24), item)
        }
    }

    @Test
    fun `the powders are for a Ditto that has not transformed`() {
        val state = duel(plain(charizard, "slash", "flamethrower"), plain(DITTO, "transform").holding("metal-powder"))
        val bare = duel(plain(charizard, "slash", "flamethrower"), plain(DITTO, "transform"))
        val twice = bare.withRival { it.copy(stats = it.stats.copy(defense = it.stats.defense * 2)) }
        assertEquals(twice.play("slash", "transform").dealt(), state.play("slash", "transform").dealt())
        assertEquals(bare.play("flamethrower", "transform").dealt(), state.play("flamethrower", "transform").dealt())
        assertEquals(
            bare.play("flamethrower", "transform").state.play("slash", "slash").events,
            state.play("flamethrower", "transform").state.play("slash", "slash").events,
        )

        val quick = duel(plain(DITTO, "transform").holding("quick-powder"), plain(charizard, "splash"))
        assertEquals(quick.player.current.stats.speed * 2, quick.player.current.speed())
        val changed = quick.play("transform").mine
        assertEquals(changed.stats.speed, changed.speed())
        assertEquals(emptyList(), quick.play("transform").all<Item>())
    }

    @Test
    fun `those of the Pokemon still to come have their boosts ready`() {
        fun power(item: String, id: Int, type: String): Double {
            val rules = HELD_ITEMS.getValue(item)
            if (id !in checkNotNull(rules.holders)) return 1.0
            val move = Pokedex.move("tackle").copy(type = type)
            return checkNotNull(rules.power).invoke(BattleTurn(duel(plain(SNORLAX, "tackle")), Unlucky()), me, move)
        }
        val boosts = mapOf(
            "soul-dew" to (listOf(380, 381) to setOf("psychic", "dragon")),
            "adamant-orb" to (listOf(483) to setOf("steel", "dragon")),
            "adamant-crystal" to (listOf(483) to setOf("steel", "dragon")),
            "lustrous-orb" to (listOf(484) to setOf("water", "dragon")),
            "lustrous-globe" to (listOf(484) to setOf("water", "dragon")),
            "griseous-orb" to (listOf(487) to setOf("ghost", "dragon")),
            "griseous-core" to (listOf(487) to setOf("ghost", "dragon")),
            "wellspring-mask" to (listOf(1017) to TYPES.toSet()),
            "hearthflame-mask" to (listOf(1017) to TYPES.toSet()),
            "cornerstone-mask" to (listOf(1017) to TYPES.toSet()),
        )
        for ((item, expected) in boosts) {
            val (holders, types) = expected
            for (id in holders + 25) {
                for (type in TYPES) {
                    assertEquals(if (id in holders && type in types) 1.2 else 1.0, power(item, id, type), "$item $id $type")
                }
            }
        }
        val clamperl = setOf(366)
        assertEquals(clamperl, HELD_ITEMS.getValue("deep-sea-tooth").holders)
        assertEquals(clamperl, HELD_ITEMS.getValue("deep-sea-scale").holders)
        assertEquals(listOf(1.0, 2.0), listOf(true, false).map { HELD_ITEMS.getValue("deep-sea-tooth").attack!!(it) })
        val holder = duel(plain(SNORLAX, "tackle")).player.current
        assertEquals(listOf(1.0, 2.0), listOf(true, false).map { HELD_ITEMS.getValue("deep-sea-scale").defense!!(holder, it) })
    }

    @Test
    fun `each drive gives its type to the Techno Blast of Genesect`() {
        val types = mapOf("douse-drive" to "water", "shock-drive" to "electric", "burn-drive" to "fire", "chill-drive" to "ice")
        for ((drive, type) in types) {
            val genesect = duel(plain(649, "techno-blast").holding(drive)).player.current
            assertEquals(type, Pokedex.move("techno-blast").usedBy(genesect, genesect, Conditions()).type)
        }
    }
}
