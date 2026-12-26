package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.HazardChanged
import dev.pokegame.battle.BattleEvent.Heal
import dev.pokegame.battle.BattleEvent.StagesSet
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.battle.BattleEvent.SubstituteChanged
import dev.pokegame.captures.NewPokemon
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class StatMovesTest : DuelTest() {
    private fun NewPokemon.of(gender: String?) = copy(gender = gender)
    private fun NewPokemon.holding(item: String) = copy(heldItem = item)
    private fun BattleState.mine(change: (Combatant) -> Combatant) = withPlayer(change)
    private fun BattleState.theirs(change: (Combatant) -> Combatant) = withRival(change)
    private fun TurnResult.moved(side: SideId) = all<StatChanged>().filter { it.side == side && it.change != 0 }
        .associate { it.stat to it.change }

    private val everything = listOf(Stat.ATTACK, Stat.DEFENSE, Stat.SPECIAL_ATTACK, Stat.SPECIAL_DEFENSE, Stat.SPEED)

    // Its own stats

    @Test
    fun `Autotomize raises the Speed and takes away 100 kilos each time, but never the last bit`() {
        val snorlax = plain(SNORLAX, "autotomize", "splash")
        val other = duel(snorlax).rival.current
        val once = duel(snorlax).play("autotomize")
        assertEquals(mapOf(Stat.SPEED to 2), once.moved(me))
        assertTrue(MessageKey.WEIGHT_LOST in once.told(me))
        assertEquals(4600 - 1000, once.mine.weightFor(other))
        val light = duel(plain(GASTLY, "autotomize", "splash"))
        // It weighs 1 hectogram
        assertFalse(MessageKey.WEIGHT_LOST in light.play("autotomize").told(me))
        assertEquals(1, once.state.mine { it.copy(shed = 9000) }.player.current.fullWeight)
        val full = duel(snorlax).mine { it.copy(stages = mapOf(Stat.SPEED to 6)) }.play("autotomize")
        assertTrue(full.failed())
        assertEquals(0, full.mine.shed)
        assertKept(snorlax, once.mine)
    }

    @Test
    fun `Captivate lowers the Special Attack of the other sex by two`() {
        fun used(mine: String?, theirs: String?, ability: String = NO_ABILITY) =
            duel(plain(charizard, "captivate").of(mine), able(ability, SNORLAX, "splash").of(theirs)).play("captivate")
        assertEquals(mapOf(Stat.SPECIAL_ATTACK to -2), used("male", "female").moved(foe))
        for ((mine, theirs) in listOf("male" to "male", "male" to null, null to "female", null to null)) {
            val turn = used(mine, theirs)
            assertEquals(emptyMap(), turn.moved(foe))
            assertTrue(MessageKey.NO_EFFECT in turn.told(foe))
        }
        assertEquals(emptyMap(), used("male", "female", "oblivious").moved(foe))
    }

    @Test
    fun `Clangorous Soul and Fillet Away cost HP, and nothing if there are not enough or no stat goes up`() {
        for ((move, percent, raised) in listOf(
            Triple("clangorous-soul", 33, everything.associateWith { 1 }),
            Triple("fillet-away", 50, listOf(Stat.ATTACK, Stat.SPECIAL_ATTACK, Stat.SPEED).associateWith { 2 }),
        )) {
            val state = duel(plain(charizard, move, "splash"))
            val max = state.player.current.stats.hp
            val turn = state.play(move)
            assertEquals(raised, turn.moved(me), move)
            assertEquals(Damage(me, max * percent / 100, max - max * percent / 100, DamageSource.SACRIFICE), turn.all<Damage>().single())
            val poor = state.mine { it.copy(hp = max * percent / 100) }.play(move)
            assertTrue(poor.failed(), move)
            assertEquals(max * percent / 100, poor.mine.hp)
            val top = state.mine { it.copy(stages = everything.associateWith { 6 }) }.play(move)
            assertEquals(max, top.mine.hp)
        }
        // It is a sound, so a hurt throat cannot make it
        val hoarse = duel(plain(charizard, "clangorous-soul", "splash")).mine { it.copy(silenced = 2) }
        assertEquals(BlockReason.SILENCED, hoarse.blockOf(me, "clangorous-soul")?.reason)
    }

    @Test
    fun `No Retreat raises everything and keeps its user there, so it only works once`() {
        fun pair(id: Int) = teams(listOf(plain(id, "no-retreat", "splash"), plain(RATTATA)), listOf(plain(SNORLAX, "splash")))
        val turn = pair(charizard).play("no-retreat")
        assertEquals(everything.associateWith { 1 }, turn.moved(me))
        assertTrue(MessageKey.NO_RETREAT in turn.told(me))
        assertTrue(turn.state.trapped(me))
        assertTrue(turn.state.play("no-retreat").failed())
        // It could not leave already, and a Ghost always can
        val held = pair(charizard).mine { it.copy(held = true) }.play("no-retreat")
        assertEquals(everything.associateWith { 1 }, held.state.play("no-retreat").moved(me))
        val ghost = pair(GASTLY).play("no-retreat")
        assertFalse(ghost.state.trapped(me))
        assertFalse(ghost.state.play("no-retreat").failed())
    }

    @Test
    fun `Take Heart raises both special stats and cures any status`() {
        val state = duel(plain(charizard, "take-heart"))
        val turn = state.mine { it.copy(status = Status.PARALYSIS) }.play("take-heart")
        assertEquals(mapOf(Stat.SPECIAL_ATTACK to 1, Stat.SPECIAL_DEFENSE to 1), turn.moved(me))
        assertEquals(null, turn.mine.status)
        val top = state.mine { it.copy(stages = mapOf(Stat.SPECIAL_ATTACK to 6, Stat.SPECIAL_DEFENSE to 6)) }
        assertTrue(top.play("take-heart").failed())
        assertFalse(top.mine { it.copy(status = Status.POISON) }.play("take-heart").failed())
    }

    @Test
    fun `Tidy Up clears the hazards and the Substitutes of both sides`() {
        val state = duel(plain(charizard, "tidy-up", "splash"), plain(SNORLAX, "splash")).copy(
            sides = mapOf(
                me to SideState(hazards = mapOf(Hazard.SPIKES to 2)),
                foe to SideState(hazards = mapOf(Hazard.STEALTH_ROCK to 1, Hazard.TOXIC_SPIKES to 1)),
            ),
        ).theirs { it.copy(substitute = 30) }.mine { it.copy(substitute = 30) }
        val turn = state.play("tidy-up")
        assertEquals(3, turn.all<HazardChanged>().size)
        assertTrue(SideId.entries.all { turn.state.side(it).hazards.isEmpty() })
        assertEquals(listOf(SubstitutePhase.BROKEN, SubstitutePhase.BROKEN), turn.all<SubstituteChanged>().map { it.phase })
        assertEquals(mapOf(Stat.ATTACK to 1, Stat.SPEED to 1), turn.moved(me))
        assertTrue(MessageKey.TIDIED_UP in turn.told(me))
        val clean = turn.state.mine { it.copy(stages = mapOf(Stat.ATTACK to 6, Stat.SPEED to 6)) }.play("tidy-up")
        assertTrue(clean.failed())
        assertFalse(MessageKey.TIDIED_UP in clean.told(me))
    }

    // Those of a few

    @Test
    fun `Gear Up only works with Plus or Minus`() {
        for (ability in listOf("plus", "minus")) {
            assertEquals(
                mapOf(Stat.ATTACK to 1, Stat.SPECIAL_ATTACK to 1),
                duel(able(ability, charizard, "gear-up")).play("gear-up").moved(me),
            )
        }
        assertTrue(duel(plain(charizard, "gear-up")).play("gear-up").failed())
        val gone = duel(able("plus", charizard, "gear-up")).mine { it.copy(abilityGone = true) }
        assertTrue(gone.play("gear-up").failed())
    }

    @Test
    fun `Flower Shield raises the Defense of every Grass type that is out`() {
        fun used(mine: Int, theirs: Int) = duel(plain(mine, "flower-shield"), plain(theirs, "splash")).play("flower-shield")
        val both = used(BULBASAUR, BULBASAUR)
        assertEquals(mapOf(Stat.DEFENSE to 1), both.moved(me))
        assertEquals(mapOf(Stat.DEFENSE to 1), both.moved(foe))
        val theirs = used(charizard, BULBASAUR)
        assertEquals(emptyMap(), theirs.moved(me))
        assertEquals(mapOf(Stat.DEFENSE to 1), theirs.moved(foe))
        assertTrue(used(charizard, SNORLAX).failed())
        // Neither a Protect nor a Substitute are in its way
        val covered = duel(plain(charizard, "flower-shield"), plain(BULBASAUR, "splash")).theirs { it.copy(substitute = 20) }
        assertEquals(mapOf(Stat.DEFENSE to 1), covered.play("flower-shield").moved(foe))
    }

    @Test
    fun `Rototiller only reaches the Grass types that are on the ground`() {
        val raised = mapOf(Stat.ATTACK to 1, Stat.SPECIAL_ATTACK to 1)
        val both = duel(plain(BULBASAUR, "rototiller"), plain(BULBASAUR, "splash")).play("rototiller")
        assertEquals(raised, both.moved(me))
        assertEquals(raised, both.moved(foe))
        val floating = duel(plain(BULBASAUR, "rototiller"), able("levitate", BULBASAUR, "splash")).play("rototiller")
        assertEquals(emptyMap(), floating.moved(foe))
        assertTrue(MessageKey.NO_EFFECT in floating.told(foe))
        assertTrue(duel(plain(SNORLAX, "rototiller"), plain(SNORLAX, "splash")).play("rototiller").failed())
    }

    @Test
    fun `Venom Drench only weakens who is poisoned`() {
        val state = duel(plain(charizard, "venom-drench"), plain(SNORLAX, "splash"))
        for (status in listOf(Status.POISON, Status.BAD_POISON)) {
            assertEquals(
                mapOf(Stat.ATTACK to -1, Stat.SPECIAL_ATTACK to -1, Stat.SPEED to -1),
                state.theirs { it.copy(status = status) }.play("venom-drench").moved(foe),
            )
        }
        assertTrue(state.play("venom-drench").failed())
        assertTrue(state.theirs { it.copy(status = Status.BURN) }.play("venom-drench").failed())
    }

    // Stages

    @Test
    fun `Heart Swap swaps every change, also behind a Substitute`() {
        val turn = duel(plain(charizard, "heart-swap"), plain(SNORLAX, "splash"))
            .mine { it.copy(stages = mapOf(Stat.ATTACK to -2, Stat.EVASION to 1)) }
            .theirs { it.copy(stages = mapOf(Stat.ATTACK to 3, Stat.SPEED to 1), substitute = 20) }
            .play("heart-swap")
        assertEquals(mapOf(Stat.ATTACK to 3, Stat.SPEED to 1), turn.mine.stages)
        assertEquals(mapOf(Stat.ATTACK to -2, Stat.EVASION to 1), turn.theirs.stages)
        assertTrue(MessageKey.STATS_SWAPPED in turn.told(me))
    }

    @Test
    fun `Topsy-Turvy turns the changes of the target round`() {
        val state = duel(plain(charizard, "topsy-turvy"), plain(SNORLAX, "splash"))
        val turn = state.theirs { it.copy(stages = mapOf(Stat.ATTACK to 4, Stat.SPEED to -1)) }.play("topsy-turvy")
        assertEquals(StagesSet(foe, mapOf(Stat.ATTACK to -4, Stat.SPEED to 1)), turn.all<StagesSet>().single())
        assertTrue(state.play("topsy-turvy").failed())
        val covered = state.theirs { it.copy(stages = mapOf(Stat.ATTACK to 4), substitute = 20) }.play("topsy-turvy")
        assertTrue(covered.failed())
    }

    // The stats themselves

    @Test
    fun `Guard Split and Power Split leave both with the average`() {
        val state = duel(plain(charizard, "guard-split", "power-split", "splash"), plain(SNORLAX, "splash"))
        val (mine, theirs) = state.player.current.stats to state.rival.current.stats
        val guard = state.play("guard-split")
        for (one in listOf(guard.mine, guard.theirs)) {
            assertEquals((mine.defense + theirs.defense) / 2, one.stats.defense)
            assertEquals((mine.specialDefense + theirs.specialDefense) / 2, one.stats.specialDefense)
        }
        assertEquals(mine.attack, guard.mine.stats.attack)
        val power = guard.state.play("power-split")
        for (one in listOf(power.mine, power.theirs)) {
            assertEquals((mine.attack + theirs.attack) / 2, one.stats.attack)
            assertEquals((mine.specialAttack + theirs.specialAttack) / 2, one.stats.specialAttack)
        }
        assertEquals(mine, power.mine.recalled().stats)
        assertEquals(theirs, power.theirs.recalled().stats)
        assertKept(state.player.current.pokemon, power.mine)
        assertTrue(state.theirs { it.copy(substitute = 20) }.play("guard-split").failed())
    }

    @Test
    fun `Speed Swap swaps the Speed, not its changes, also behind a Substitute`() {
        val state = duel(plain(charizard, "speed-swap"), plain(SNORLAX, "splash"))
            .mine { it.copy(stages = mapOf(Stat.SPEED to 1)) }.theirs { it.copy(substitute = 20) }
        val turn = state.play("speed-swap")
        assertEquals(state.rival.current.stats.speed, turn.mine.stats.speed)
        assertEquals(state.player.current.stats.speed, turn.theirs.stats.speed)
        assertEquals(mapOf(Stat.SPEED to 1), turn.mine.stages)
    }

    @Test
    fun `Power Trick and Power Shift swap Attack and Defense, and back when used again`() {
        val state = duel(plain(charizard, "power-trick", "power-shift", "splash"))
        val own = state.player.current.stats
        for (move in listOf("power-trick", "power-shift")) {
            val once = state.play(move)
            assertEquals(own.defense to own.attack, once.mine.stats.run { attack to defense })
            assertTrue(Lasting.POWER_TRICK in once.mine.lasting)
            val twice = once.state.play(move)
            assertEquals(own, twice.mine.stats)
            assertFalse(Lasting.POWER_TRICK in twice.mine.lasting)
        }
    }

    @Test
    fun `who comes out with Baton Pass gets its own Attack and Defense swapped`() {
        val state = teams(
            listOf(plain(charizard, "power-trick", "baton-pass"), plain(SNORLAX, "splash")),
            listOf(plain(GEODUDE, "splash")),
        )
        val own = state.player.members[1].stats
        val passed = BattleEngine.replace(state.play("power-trick").state.play("baton-pass").state, 1, Unlucky()).state
        assertEquals(own.defense to own.attack, passed.player.current.stats.run { attack to defense })
        assertEquals(own, passed.player.current.recalled().stats)
        assertEquals(state.player.members[0].stats, passed.player.members[0].stats)
    }

    @Test
    fun `going up a level while its stats are shared changes its own ones`() {
        val state = teams(
            listOf(plain(charizard, "guard-split", "tackle").copy(level = 10)),
            listOf(plain(SNORLAX, "splash"), plain(SNORLAX, "splash")),
        ).play("guard-split").state
        val shared = state.player.current.stats.defense
        val grown = state.theirs { it.copy(hp = 1) }.play("tackle").mine
        assertTrue(grown.pokemon.level > 10)
        assertEquals(shared, grown.stats.defense)
        val own = Pokedex.stats(charizard, grown.pokemon.level, "hardy", grown.pokemon.points)
        assertEquals(own, grown.recalled().stats)
    }

    @Test
    fun `whoever transforms copies the shared stats and gets its own back when it leaves`() {
        val state = duel(plain(charizard, "guard-split", "transform"), plain(SNORLAX, "splash")).play("guard-split").state
        val own = state.player.current.ownStats
        val turned = state.play("transform")
        assertEquals(turned.theirs.stats.defense, turned.mine.stats.defense)
        assertEquals(own, turned.mine.recalled().stats)
    }

    // HP

    @Test
    fun `Pain Split leaves both with half of what they add up to, whatever stops healing`() {
        val state = duel(plain(charizard, "pain-split"), plain(SNORLAX, "splash")).mine { it.copy(hp = 11, healBlock = 3) }
        val turn = state.theirs { it.copy(hp = 100) }.play("pain-split")
        assertEquals(55, turn.mine.hp)
        assertEquals(55, turn.theirs.hp)
        assertEquals(Damage(foe, 45, 55, DamageSource.PAIN_SPLIT), turn.all<Damage>().single())
        assertEquals(Heal(me, 44, 55), turn.all<Heal>().single())
        // Never over the maximum
        val max = state.player.current.stats.hp
        val over = state.mine { it.copy(hp = max - 1) }.theirs { it.copy(hp = it.stats.hp) }.play("pain-split")
        assertEquals(max, over.mine.hp)
        assertTrue(state.theirs { it.copy(substitute = 20) }.play("pain-split").failed())
    }

    @Test
    fun `Strength Sap recovers the Attack of the target as its stages leave it, and lowers it`() {
        fun used(ability: String = NO_ABILITY, item: String? = null, change: (Combatant) -> Combatant = { it }) =
            duel(
                plain(charizard, "strength-sap").let { if (item == null) it else it.holding(item) },
                able(ability, SNORLAX, "splash"),
            ).mine { it.copy(hp = 1, stats = it.stats.copy(hp = 900)) }.theirs(change).play("strength-sap")
        val attack = duel(plain(SNORLAX)).player.current.stats.attack
        val turn = used()
        assertEquals(1 + attack, turn.mine.hp)
        assertEquals(mapOf(Stat.ATTACK to -1), turn.moved(foe))
        assertEquals(1 + attack * 2, used { it.copy(stages = mapOf(Stat.ATTACK to 2)) }.mine.hp)
        assertEquals(1 + attack * 5324 / 4096, used(item = "big-root").mine.hp)
        // Clear Body keeps its Attack, but not from being drunk
        assertEquals(1 + attack, used("clear-body").mine.hp)
        assertEquals(0, used("liquid-ooze").mine.hp)
        val lowest = used { it.copy(stages = mapOf(Stat.ATTACK to -6)) }
        assertTrue(lowest.failed())
        assertEquals(1, lowest.mine.hp)
        assertTrue(used { it.copy(substitute = 20) }.failed())
    }

    // The rest

    @Test
    fun `everything altered survives a reload and is told, without the numbers of the rival`() {
        val state = duel(plain(charizard, "power-split", "autotomize"), plain(SNORLAX, "splash"))
            .play("power-split").state.play("autotomize").state
        assertEquals(state, Json.decodeFromString<BattleState>(Json.encodeToString(state)))
        val own = state.player.toResponse(state, me).members.single()
        val other = state.rival.toResponse(state, foe).members.single()
        assertEquals(setOf(Stat.ATTACK, Stat.SPECIAL_ATTACK), own.altered.map { it.stat }.toSet())
        assertTrue(own.altered.all { it.from != null && it.to != null })
        assertTrue(other.altered.isNotEmpty() && other.altered.all { it.from == null && it.to == null })
        assertTrue(LastingResponse(Lasting.AUTOTOMIZE) in own.lasting)
    }

    @Test
    fun `Snatch steals them and Magic Coat gives them back`() {
        val stolen = duel(plain(charizard, "snatch"), plain(SNORLAX, "take-heart")).play("snatch", "take-heart")
        assertEquals(mapOf(Stat.SPECIAL_ATTACK to 1, Stat.SPECIAL_DEFENSE to 1), stolen.moved(me))
        assertEquals(emptyMap(), stolen.moved(foe))
        val back = duel(plain(charizard, "magic-coat"), plain(SNORLAX, "strength-sap"))
            .mine { it.copy(hp = 1) }.play("magic-coat", "strength-sap")
        assertEquals(mapOf(Stat.ATTACK to -1), back.moved(foe))
        assertTrue(back.mine.hp > 1)
    }

    // What the rival does with them

    private fun choices(state: BattleState): Set<String> = (0..60).map {
        (BattleAi.action(state, kotlin.random.Random(it)) as Action.UseMove).move
    }.toSet()

    private fun thinking(rival: NewPokemon, player: NewPokemon = plain(SNORLAX, "tackle", "splash")) =
        teams(listOf(player), listOf(rival), TRAINER.copy(difficulty = Difficulty.HARD))

    @Test
    fun `the rival does not use what can do nothing`() {
        val useless = listOf(
            "gear-up", "flower-shield", "rototiller", "heart-swap", "topsy-turvy", "venom-drench", "captivate", "speed-swap",
        )
        for (move in useless) {
            assertEquals(setOf("tackle"), choices(thinking(plain(charizard, move, "tackle"))), move)
        }
        val fewer = thinking(plain(charizard, "pain-split", "tackle")).mine { it.copy(hp = 90) }
        assertEquals(setOf("tackle"), choices(fewer))
        val cornered = thinking(plain(charizard, "no-retreat", "tackle"))
            .theirs { it.copy(volatiles = setOf(Volatile.CORNERED)) }
        assertEquals(setOf("tackle"), choices(cornered))
        val weak = thinking(plain(charizard, "clangorous-soul", "fillet-away", "tackle")).theirs { it.copy(hp = it.stats.hp / 4) }
        assertEquals(setOf("tackle"), choices(weak))
    }

    @Test
    fun `the rival uses them when they are worth a turn`() {
        fun wants(move: String, rival: NewPokemon = plain(charizard, move, "tackle"), change: (BattleState) -> BattleState = { it }) =
            assertTrue(move in choices(change(thinking(rival))), move)
        wants("no-retreat")
        wants("clangorous-soul")
        wants("take-heart")
        wants("tidy-up")
        wants("autotomize", plain(GEODUDE, "autotomize", "tackle"))
        wants("flower-shield", plain(BULBASAUR, "flower-shield", "tackle"))
        wants("gear-up", able("plus", charizard, "gear-up", "tackle"))
        wants("topsy-turvy") { state -> state.mine { it.copy(stages = mapOf(Stat.ATTACK to 2)) } }
        wants("heart-swap") { state -> state.mine { it.copy(stages = mapOf(Stat.ATTACK to 2)) } }
        wants("venom-drench") { state -> state.mine { it.copy(status = Status.POISON) } }
        wants("pain-split") { state -> state.theirs { it.copy(hp = 10) } }
        wants("strength-sap") { state -> state.theirs { it.copy(hp = 10) } }
        wants("power-trick", plain(95, "power-trick", "tackle"))
        wants("guard-split", plain(GASTLY, "guard-split", "tackle")) { state -> state.mine { it } }
        wants("speed-swap", plain(GEODUDE, "speed-swap", "tackle"))
        wants("power-split", plain(113, "power-split", "tackle"))
    }
}
