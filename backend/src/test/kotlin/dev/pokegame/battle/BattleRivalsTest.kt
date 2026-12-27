package dev.pokegame.battle

import dev.pokegame.captures.NewPokemon
import dev.pokegame.captures.newPokemon
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.items.ItemRarity
import dev.pokegame.pokedex.Pokedex
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class BattleRivalsTest {
    private val random = Random(7)

    private fun team(level: Int, size: Int = 6) = List(size) { newPokemon(25, false, level, random) }

    @Test
    fun `the story difficulty rises with the level, the reputation and the streak`() {
        assertEquals(Difficulty.EASY, storyDifficulty(5, 0, 0))
        assertEquals(Difficulty.NORMAL, storyDifficulty(10, 0, 0))
        assertEquals(Difficulty.NORMAL, storyDifficulty(5, 100, 0))
        assertEquals(Difficulty.HARD, storyDifficulty(5, 0, 15))
        assertEquals(Difficulty.VERY_HARD, storyDifficulty(30, 50, 10))
        assertEquals(Difficulty.VERY_HARD, storyDifficulty(100, 500, 100))
    }

    @Test
    fun `the arcade difficulty only depends on the level`() {
        assertEquals(Difficulty.EASY, arcadeDifficulty(14))
        assertEquals(Difficulty.NORMAL, arcadeDifficulty(15))
        assertEquals(Difficulty.HARD, arcadeDifficulty(30))
        assertEquals(Difficulty.VERY_HARD, arcadeDifficulty(50))

        val plain = rivalFor(BattleMode.ARCADE, team(20), 0, 0, random)
        val famous = rivalFor(BattleMode.ARCADE, team(20), 500, 50, random)
        assertEquals(plain.rules, famous.rules)
    }

    @Test
    fun `a story rival is a trainer of the tier with at most the size of the team`() {
        val easy = rivalFor(BattleMode.STORY, team(5, 6), 0, 0, random)
        assertEquals(TrainerCategory.YOUNGSTER, easy.rules.trainer)
        assertEquals(OpponentKind.TRAINER, easy.rules.opponent)
        assertEquals(2, easy.team.size)
        assertFalse(easy.rules.canFlee)

        val small = rivalFor(BattleMode.STORY, team(40, 1), 0, 0, random)
        assertEquals(1, small.team.size)
        assertEquals(TrainerCategory.VETERAN, small.rules.trainer)
        assertEquals(Difficulty.VERY_HARD, small.rules.difficulty)

        val big = rivalFor(BattleMode.STORY, team(40, 6), 200, 10, random)
        assertEquals(6, big.team.size)
        // 40 + 200 / 20 + 10 / 5
        assertTrue(big.team.all { it.level == 52 })
    }

    @Test
    fun `an arcade rival is one wild Pokémon that can be fled`() {
        val rival = rivalFor(BattleMode.ARCADE, team(20), 0, 0, random)

        assertEquals(1, rival.team.size)
        assertEquals(OpponentKind.WILD, rival.rules.opponent)
        assertEquals(null, rival.rules.trainer)
        assertTrue(rival.rules.canFlee)
    }

    /** The rivals of many battles of a team of [size] at [level], with a different luck each */
    private fun rivals(mode: BattleMode, level: Int, size: Int = 6, reputation: Int = 0) =
        (1..150).map { rivalFor(mode, team(level, size), reputation, 0, Random(it)) }

    private fun Rival.items() = team.mapNotNull { it.heldItem }

    /** Those whose Klutz makes any item useless, so they hold none */
    private val Rival.clumsy get() = team.count { it.ability == KLUTZ }

    @Test
    fun `an easy rival holds nothing`() {
        val story = rivals(BattleMode.STORY, 5)
        assertEquals(setOf(Difficulty.EASY), story.map { it.rules.difficulty }.toSet())
        assertTrue((story + rivals(BattleMode.ARCADE, 5)).all { it.items().isEmpty() })
    }

    @Test
    fun `a normal rival brings some cheap berry in part of the team, and not always`() {
        val rivals = rivals(BattleMode.STORY, 12)
        assertEquals(setOf(Difficulty.NORMAL), rivals.map { it.rules.difficulty }.toSet())
        assertTrue(rivals.all { it.team.size == 3 })
        assertEquals(setOf(0, 1, 2), rivals.map { it.items().size }.toSet())
        val items = rivals.flatMap { it.items() }
        assertTrue(items.all { HeldItemCatalog.isBerry(it) && HeldItemCatalog.item(it)?.rarity == ItemRarity.COMMON })
    }

    @Test
    fun `half of a hard team holds something, rounded up, and nothing rare`() {
        for ((size, holders) in listOf(4 to 2, 3 to 2, 2 to 1, 1 to 1)) {
            val rivals = rivals(BattleMode.STORY, 25, size)
            assertEquals(setOf(Difficulty.HARD), rivals.map { it.rules.difficulty }.toSet())
            assertEquals(setOf(holders), rivals.filter { it.clumsy == 0 }.map { it.items().size }.toSet())
            assertTrue(rivals.all { it.items().size in holders - it.clumsy..holders })
            assertTrue(rivals.flatMap { it.items() }.none { it in HeldItemCatalog.RARE_IDS })
        }
    }

    @Test
    fun `a whole very hard team holds something, also the rare ones`() {
        val rivals = rivals(BattleMode.STORY, 40) + rivals(BattleMode.STORY, 90)
        assertEquals(setOf(Difficulty.VERY_HARD), rivals.map { it.rules.difficulty }.toSet())
        assertTrue(rivals.all { it.items().size == 6 - it.clumsy })
        assertTrue(rivals.flatMap { it.items() }.any { it in HeldItemCatalog.RARE_IDS })

        val boss = equipped(rivals.first().team.map { it.copy(heldItem = null) }, Difficulty.BOSS, wild = false, random)
        assertTrue(boss.all { it.heldItem != null || it.ability == KLUTZ })
    }

    @Test
    fun `no rival has the same item twice, nor one that does nothing or that is not for a battle`() {
        val rivals = listOf(12, 25, 40, 70, 100).flatMap { rivals(BattleMode.STORY, it) }
        for (rival in rivals) {
            assertEquals(rival.items().distinct(), rival.items())
            for (pokemon in rival.team) {
                val item = pokemon.heldItem ?: continue
                assertFalse(item in AWAITING_THEIR_POKEMON || item in REWARD_ITEMS, item)
                assertTrue(item in suitableItems(pokemon), "$item for $pokemon")
            }
        }
    }

    @Test
    fun `a wild one of the arcade only holds berries and common items`() {
        val chances = listOf(20 to Difficulty.NORMAL, 40 to Difficulty.HARD, 60 to Difficulty.VERY_HARD).associate { (level, difficulty) ->
            val rivals = rivals(BattleMode.ARCADE, level)
            assertEquals(setOf(difficulty), rivals.map { it.rules.difficulty }.toSet())
            val items = rivals.flatMap { it.items() }
            assertTrue(items.all { HeldItemCatalog.isBerry(it) || HeldItemCatalog.item(it)?.rarity == ItemRarity.COMMON })
            assertTrue(difficulty == Difficulty.NORMAL || items.size == 150 - rivals.sumOf { it.clumsy })
            difficulty to items
        }
        assertTrue(chances.getValue(Difficulty.NORMAL).size in 1..<150)
        assertTrue(chances.getValue(Difficulty.NORMAL).all(HeldItemCatalog::isBerry))
        // Not only berries
        assertFalse(chances.getValue(Difficulty.VERY_HARD).all(HeldItemCatalog::isBerry))
    }

    @Test
    fun `whatever the Pokemon, nothing that suits it is useless or a burden`() {
        for (species in Pokedex.species) for (level in listOf(20, 50, 100)) for (ability in species.abilities) {
            val pokemon = newPokemon(species.id, false, level, random).copy(ability = ability.id)
            val moves = pokemon.moves.map(Pokedex::move)
            val classes = moves.map { it.damageClass }.toSet()
            val items = suitableItems(pokemon)
            fun check(item: String, fits: Boolean) = assertTrue(item !in items || fits, "$item for $pokemon")

            assertTrue(items.keys.all { it in HELD_ITEMS }, "$pokemon")
            assertTrue(items.keys.none { it in REWARD_ITEMS || HELD_ITEMS.getValue(it).holders?.contains(species.id) == false })
            check("choice-band", classes == setOf("physical"))
            check("choice-specs", classes == setOf("special"))
            check("choice-scarf", "status" !in classes)
            check(ASSAULT_VEST, "status" !in classes)
            check("eviolite", species.id in STILL_EVOLVING)
            check("black-sludge", "poison" in species.types)
            check("flame-orb", ability.id in setOf("guts", "flare-boost") && "fire" !in species.types)
            check("toxic-orb", ability.id in setOf("poison-heal", "toxic-boost") && "poison" !in species.types)
            check(AIR_BALLOON, effectiveness("ground", species.types) > 1 && ability.id != "levitate")
            check("light-clay", moves.any { it.id == "reflect" || it.id == "light-screen" })
            BOOSTERS.forEach { (type, boosters) ->
                (boosters + "$type-gem").forEach { item -> check(item, moves.any { it.type == type && it.damageClass != "status" }) }
            }
            TYPE_BERRIES.forEach { (type, berry) -> check(berry, effectiveness(type, species.types) > 1) }
            // Even without the rare ones there is always enough for a whole team
            assertTrue(ability.id == KLUTZ || items.keys.count { it !in HeldItemCatalog.RARE_IDS } >= BattleConfig.TEAM_SIZE, "$pokemon")
        }
    }

    private fun rival(id: Int, ability: String, vararg moves: String, nature: String = "hardy") =
        NewPokemon(id, false, 50, nature, ability, null, moves.toList())

    private fun best(pokemon: NewPokemon) = suitableItems(pokemon).maxBy { it.value }.key

    @Test
    fun `each one gets what suits what it is and what it knows`() {
        // Its own species
        assertEquals("light-ball", best(rival(25, "static", "thunderbolt", "growl")))
        assertEquals("thick-club", best(rival(105, "rock-head", "bone-rush", "growl")))
        // With nothing to attack with, the club is a stick
        assertFalse("thick-club" in suitableItems(rival(105, "rock-head", "growl")))
        assertFalse("quick-powder" in suitableItems(rival(132, "imposter", "transform")))

        // Dodrio, Alakazam and a Machamp that wants to be burnt
        assertEquals("choice-band", best(rival(85, "early-bird", "drill-peck", "fury-attack")))
        assertEquals("choice-specs", best(rival(65, "inner-focus", "psychic", "psybeam")))
        assertEquals("flame-orb", best(rival(68, "guts", "cross-chop", "bulk-up")))
        // A single move of status is enough for no choice nor vest
        val mixed = suitableItems(rival(85, "early-bird", "drill-peck", "agility"))
        assertTrue(mixed.keys.none { it in CHOICE_ITEMS || it == ASSAULT_VEST })
        // Tied to it, it would fail for the rest of the battle
        assertFalse("choice-band" in suitableItems(rival(53, "limber", "slash", "fake-out")))

        // Porygon still evolves, and Muk eats sludge
        assertEquals("eviolite", best(rival(137, "download", "tri-attack", "recover")))
        assertEquals("black-sludge", best(rival(89, "stench", "sludge-bomb", "minimize")))
        // Rest is over with the berry
        assertEquals("chesto-berry", best(rival(143, "immunity", "rest", "body-slam")))
        assertFalse("pecha-berry" in suitableItems(rival(143, "immunity", "body-slam")))
        assertTrue(suitableItems(rival(103, "harvest", "psychic", "hypnosis")).getValue("sitrus-berry") > 55)
        // A timid one does not like the Figy Berry
        assertFalse("figy-berry" in suitableItems(rival(65, "inner-focus", "psychic", nature = "timid")))
        // Levitate leaves the balloon and the berry without use
        val gengar = suitableItems(rival(94, "levitate", "shadow-ball"))
        assertFalse(AIR_BALLOON in gengar || "shuca-berry" in gengar)
    }
}
