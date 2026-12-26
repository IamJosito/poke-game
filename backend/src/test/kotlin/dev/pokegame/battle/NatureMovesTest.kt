package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Ability
import dev.pokegame.battle.BattleEvent.Item
import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.battle.BattleEvent.StatusCured
import dev.pokegame.captures.NewPokemon
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class NatureMovesTest : DuelTest() {
    private fun BattleState.mine(change: (Combatant) -> Combatant) = withPlayer(change)
    private fun BattleState.theirs(change: (Combatant) -> Combatant) = withRival(change)
    private fun NewPokemon.holding(item: String) = copy(heldItem = item)

    // Types

    @Test
    fun `Camouflage takes the type of the terrain, and Normal without one`() {
        val state = duel(plain(charizard, "camouflage", "splash"))
        for ((terrain, type) in listOf(
            null to "normal",
            Terrain.ELECTRIC to "electric",
            Terrain.GRASSY to "grass",
            Terrain.MISTY to "fairy",
            Terrain.PSYCHIC to "psychic",
        )) {
            val turn = state.copy(terrain = terrain?.let { TerrainState(it, 5) }).play("camouflage")
            assertEquals(listOf(type), turn.mine.types)
            assertTrue(Message(MessageKey.TYPE_CHANGED, me, pokemonType = type) in turn.events)
            assertTrue(turn.state.play("camouflage").failed())
            assertKept(state.player.current.pokemon, turn.mine)
        }
    }

    @Test
    fun `Magic Powder makes who is in front Psychic, unless it does not notice powders`() {
        fun used(rival: NewPokemon) = duel(plain(charizard, "magic-powder", "splash"), rival).play("magic-powder")
        val turn = used(plain(SNORLAX, "splash"))
        assertEquals(listOf("psychic"), turn.theirs.types)
        assertTrue(turn.state.play("magic-powder").failed())
        assertEquals(listOf("grass", "poison"), used(plain(BULBASAUR, "splash")).theirs.types)
        assertEquals(listOf("normal"), used(able("overcoat", SNORLAX, "splash")).theirs.types)
        assertEquals(listOf("normal"), used(plain(SNORLAX, "splash").holding("safety-goggles")).theirs.types)
    }

    @Test
    fun `Forest's Curse and Trick-or-Treat add a type, the last one in place of the other`() {
        val state = duel(plain(charizard, "forests-curse", "trick-or-treat", "soak", "ember"), plain(SNORLAX, "splash"))
        val cursed = state.play("forests-curse")
        assertEquals(listOf("normal", "grass"), cursed.theirs.types)
        assertTrue(Message(MessageKey.TYPE_ADDED, foe, pokemonType = "grass") in cursed.events)
        assertTrue(cursed.state.play("forests-curse").failed())
        val burnt = cursed.state.play("ember").lostTo(DamageSource.MOVE).single().amount
        assertTrue(burnt > state.play("ember").lostTo(DamageSource.MOVE).single().amount)
        val treated = cursed.state.play("trick-or-treat")
        assertEquals(listOf("normal", "ghost"), treated.theirs.types)
        assertEquals(listOf("water"), treated.state.play("soak").theirs.types)
        assertEquals(listOf("normal"), treated.theirs.recalled().types)
    }

    @Test
    fun `an added type is copied by Reflect Type and Transform`() {
        for (move in listOf("reflect-type", "transform")) {
            val turn = duel(plain(charizard, move), plain(SNORLAX, "splash")).theirs { it.copy(addedType = "ghost") }.play(move)
            assertEquals(listOf("normal", "ghost"), turn.mine.types)
        }
    }

    // Abilities

    @Test
    fun `Doodle copies the ability in front, which goes off, also through a Protect`() {
        val turn = duel(plain(charizard, "doodle"), able("intimidate", SNORLAX, "splash")).play("doodle")
        assertEquals("intimidate", turn.mine.ability)
        assertTrue(Message(MessageKey.ABILITY_CHANGED, me, ability = "intimidate") in turn.events)
        assertTrue(Ability(me, charizard, "intimidate") in turn.events)
        assertKept(plain(charizard, "doodle"), turn.mine)
        val slow = duel(plain(GEODUDE, "doodle"), able("blaze", charizard, "protect")).play("doodle", "protect")
        assertEquals("blaze", slow.mine.ability)
        for (ability in listOf("trace", "imposter", "neutralizing-gas")) {
            val kept = duel(plain(charizard, "doodle")).theirs { it.copy(abilityOverride = ability) }.play("doodle")
            assertTrue(kept.failed(), ability)
            assertEquals(NO_ABILITY, kept.mine.baseAbility)
        }
        assertTrue(duel(able("blaze", charizard, "doodle"), able("blaze", SNORLAX, "splash")).play("doodle").failed())
    }

    @Test
    fun `Entrainment gives its own ability to who is in front`() {
        fun used(mine: String, theirs: NewPokemon) = duel(able(mine, charizard, "entrainment"), theirs).play("entrainment")
        val turn = used("blaze", able("sturdy", SNORLAX, "splash"))
        assertEquals("blaze", turn.theirs.ability)
        assertEquals("blaze", turn.mine.ability)
        assertTrue(used("trace", able("neutralizing-gas", SNORLAX, "splash")).failed())
        assertTrue(used("blaze", able("blaze", SNORLAX, "splash")).failed())
        val shielded = used("blaze", able("sturdy", SNORLAX, "splash").holding("ability-shield"))
        assertEquals("sturdy", shielded.theirs.ability)
        assertFalse(shielded.failed())
        assertTrue(Item(foe, SNORLAX, "ability-shield", spent = false) in shielded.events)
    }

    @Test
    fun `a new ability cures what it does not allow`() {
        val turn = duel(able("insomnia", charizard, "entrainment"), able("sturdy", SNORLAX, "splash"))
            .theirs { it.copy(status = Status.SLEEP, statusTurns = 4) }.play("entrainment")
        assertEquals(StatusCured(foe, Status.SLEEP), turn.all<StatusCured>().single())
        val calm = duel(able("own-tempo", charizard, "entrainment"), able("sturdy", SNORLAX, "splash"))
            .theirs { it.copy(confusion = 4) }.play("entrainment")
        assertEquals(0, calm.theirs.confusion)
        val cold = duel(able("oblivious", charizard, "entrainment"), able("sturdy", SNORLAX, "splash"))
            .theirs { it.copy(infatuated = true, tauntTurns = 3) }.play("entrainment")
        assertFalse(cold.theirs.infatuated)
        assertEquals(0, cold.theirs.tauntTurns)
    }

    @Test
    fun `Simple Beam gives Simple, which doubles what its stats move`() {
        val state = duel(plain(charizard, "simple-beam", "growl", "splash"), able("sturdy", SNORLAX, "swords-dance"))
        val turn = state.play("simple-beam", "swords-dance")
        assertEquals("simple", turn.theirs.ability)
        assertEquals(StatChanged(foe, Stat.ATTACK, 4, 4), turn.all<StatChanged>().single())
        assertTrue(turn.state.play("simple-beam", "swords-dance").failed())
        assertEquals(-2, turn.state.theirs { it.copy(stages = emptyMap()) }.play("growl", "swords-dance").all<StatChanged>().first().change)
    }

    @Test
    fun `Skill Swap swaps both abilities, which go off, first that of the target`() {
        val state = duel(able("pressure", charizard, "skill-swap", "splash"), able("intimidate", SNORLAX, "splash"))
        val turn = state.play("skill-swap")
        assertEquals("intimidate" to "pressure", turn.mine.ability to turn.theirs.ability)
        assertEquals(
            listOf(
                Message(MessageKey.ABILITIES_SWAPPED, me),
                Message(MessageKey.ABILITY_CHANGED, me, ability = "intimidate"),
                Message(MessageKey.ABILITY_CHANGED, foe, ability = "pressure"),
                Ability(foe, SNORLAX, "pressure"),
                Message(MessageKey.PRESSURE, foe),
                Ability(me, charizard, "intimidate"),
                StatChanged(foe, Stat.ATTACK, -1, state.rival.current.stage(Stat.ATTACK) - 1),
            ),
            turn.events.drop(1).take(7),
        )
        assertKept(state.player.current.pokemon, turn.mine)
        assertKept(state.rival.current.pokemon, turn.theirs)
        val own = turn.state.player.toResponse(turn.state, me).members.single()
        assertEquals("intimidate", own.ability)
        // Also behind a Substitute
        assertEquals("pressure", state.theirs { it.copy(substitute = 20) }.play("skill-swap").theirs.ability)
    }

    @Test
    fun `Skill Swap fails with Neutralizing Gas, and an Ability Shield of either stops it`() {
        val gas = duel(able("blaze", charizard, "skill-swap"), able("neutralizing-gas", SNORLAX, "splash")).play("skill-swap")
        assertTrue(gas.failed())
        for ((mine, theirs) in listOf("ability-shield" to null, null to "ability-shield")) {
            val turn = duel(
                able("blaze", charizard, "skill-swap").copy(heldItem = mine),
                able("sturdy", SNORLAX, "splash").copy(heldItem = theirs),
            ).play("skill-swap")
            assertEquals("blaze" to "sturdy", turn.mine.ability to turn.theirs.ability)
        }
    }

    @Test
    fun `an Imposter that comes with a Skill Swap does not turn into anybody`() {
        val turn = duel(able("blaze", charizard, "skill-swap"), able("imposter", SNORLAX, "splash"))
            .theirs { it.copy(transformed = null, stats = it.ownStats, moves = listOf(BattleMove("splash", 40, 40))) }
            .play("skill-swap")
        assertEquals("imposter", turn.mine.baseAbility)
        assertEquals(null, turn.mine.transformed)
    }

    @Test
    fun `what is changed survives a reload`() {
        val state = duel(able("blaze", charizard, "skill-swap", "trick-or-treat"), able("sturdy", SNORLAX, "splash"))
            .play("skill-swap").state.play("trick-or-treat").state
        assertEquals(state, Json.decodeFromString<BattleState>(Json.encodeToString(state)))
    }

    // What the rival does with them

    private fun choices(rival: NewPokemon, player: NewPokemon, change: (BattleState) -> BattleState = { it }): Set<String> {
        val state = change(teams(listOf(player), listOf(rival), TRAINER.copy(difficulty = Difficulty.HARD)))
        return (0..60).map { (BattleAi.action(state.read(), Random(it)) as Action.UseMove).move }.toSet()
    }

    @Test
    fun `the rival only uses them when they do it some good`() {
        val sturdy = able("sturdy", SNORLAX, "tackle")
        assertTrue("simple-beam" in choices(plain(charizard, "simple-beam", "tackle"), sturdy))
        assertFalse("simple-beam" in choices(plain(charizard, "simple-beam", "tackle"), able("simple", SNORLAX, "tackle")))
        // Its own does nothing here
        for (move in listOf("skill-swap", "doodle")) {
            assertTrue(move in choices(able("healer", charizard, move, "tackle"), sturdy), move)
            assertFalse(move in choices(able("blaze", charizard, move, "tackle"), sturdy), move)
        }
        assertTrue("entrainment" in choices(able("healer", charizard, "entrainment", "tackle"), sturdy))
        // It makes its fire better, and nothing if there is no fire
        assertTrue("forests-curse" in choices(plain(charizard, "forests-curse", "ember"), sturdy))
        assertFalse("forests-curse" in choices(plain(charizard, "forests-curse", "tackle"), sturdy))
        assertFalse("magic-powder" in choices(plain(charizard, "magic-powder", "ember"), sturdy))
        assertTrue("camouflage" in choices(plain(charizard, "camouflage", "tackle"), plain(GEODUDE, "tackle")))
        assertFalse("camouflage" in choices(plain(charizard, "camouflage", "tackle"), sturdy))
    }
}
