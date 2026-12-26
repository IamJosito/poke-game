package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Ability
import dev.pokegame.battle.BattleEvent.BarrierChanged
import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Fainted
import dev.pokegame.battle.BattleEvent.Heal
import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.Missed
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.battle.BattleEvent.StatusApplied
import dev.pokegame.battle.BattleEvent.StatusCured
import dev.pokegame.captures.NewPokemon
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val CHARIZARD = 6

private val ME = SideId.PLAYER
private val FOE = SideId.RIVAL

private fun with(ability: String, id: Int, vararg moves: String): NewPokemon =
    pokemon(id, 50, *moves).copy(ability = ability)

private fun plain(id: Int, vararg moves: String) = with(NO_ABILITY, id, *moves)

/** Charizard is faster than anybody else here, and Geodude slower */
class FoeEffectsTest {
    private fun teams(player: List<NewPokemon>, rival: List<NewPokemon>, rules: BattleRules = TRAINER) =
        BattleEngine.start(player, rival, rules, Unlucky()).state

    private fun duel(player: NewPokemon, rival: NewPokemon = plain(GEODUDE, "splash", "tackle")) =
        teams(listOf(player), listOf(rival))

    private fun BattleState.play(player: String, rival: String = "splash", random: Random = Unlucky()) =
        BattleEngine.playTurn(this, Action.UseMove(player), Action.UseMove(rival), random)

    /** Nobody moves but who is told, as Splash does nothing */
    private fun BattleState.pass(turns: Int = 1, move: String = "splash"): TurnResult {
        var result = play(move)
        repeat(turns - 1) { result = result.state.play(move) }
        return result
    }

    private fun TurnResult.failed(side: SideId = ME) = Message(MessageKey.FAILED, side) in events
    private fun TurnResult.tells(key: MessageKey, side: SideId, move: String? = null) =
        Message(key, side, move = move) in events
    private fun TurnResult.lostTo(source: DamageSource) = all<Damage>().filter { it.source == source }
    private fun BattleState.usable(side: SideId) = usableMoves(side).map { it.id }
    private val TurnResult.me get() = state.player.current
    private val TurnResult.foe get() = state.rival.current

    // Leech Seed

    @Test
    fun `Leech Seed takes an eighth each turn and gives it to who is in front`() {
        val state = duel(plain(CHARIZARD, "leech-seed", "splash")).withPlayer { it.copy(hp = 50) }
        val seeded = state.play("leech-seed", random = Lucky())
        val eighth = seeded.foe.stats.hp / 8

        assertTrue(seeded.tells(MessageKey.SEEDED, FOE))
        assertEquals(eighth, seeded.lostTo(DamageSource.LEECH_SEED).single().amount)
        assertEquals(Heal(ME, eighth, 50 + eighth, HealSource.LEECH_SEED), seeded.all<Heal>().single())
        assertEquals(seeded.foe.stats.hp - 2 * eighth, seeded.state.pass().foe.hp)
        assertTrue(seeded.state.play("leech-seed", random = Lucky()).failed())
    }

    @Test
    fun `Leech Seed does nothing to Grass types and may miss`() {
        val grass = duel(plain(CHARIZARD, "leech-seed"), plain(BULBASAUR, "splash")).play("leech-seed", random = Lucky())
        assertTrue(grass.tells(MessageKey.NO_EFFECT, FOE))
        assertFalse(grass.foe.seeded)

        val missed = duel(plain(CHARIZARD, "leech-seed")).play("leech-seed")
        assertEquals(1, missed.all<Missed>().size)
        assertFalse(missed.foe.seeded)
    }

    @Test
    fun `Leech Seed stays when who planted it leaves and goes when its target does`() {
        val state = teams(
            listOf(plain(CHARIZARD, "splash"), plain(RATTATA, "splash")),
            listOf(plain(GEODUDE, "splash"), plain(SQUIRTLE, "splash")),
        ).withRival { it.copy(seeded = true) }
        val left = BattleEngine.playTurn(state, Action.Switch(1), Action.UseMove("splash"), Unlucky())
        assertEquals(1, left.lostTo(DamageSource.LEECH_SEED).size)

        val gone = BattleEngine.playTurn(state, Action.UseMove("splash"), Action.Switch(1), Unlucky())
        assertTrue(gone.lostTo(DamageSource.LEECH_SEED).isEmpty())
        assertFalse(gone.state.rival.members[0].seeded)
    }

    @Test
    fun `Magic Guard ignores the seeds, Liquid Ooze hurts who they feed and Rapid Spin shakes them off`() {
        fun seeded(ability: String) = duel(plain(CHARIZARD, "splash"), with(ability, GEODUDE, "splash"))
            .withPlayer { it.copy(hp = 100) }.withRival { it.copy(seeded = true) }
        val guarded = seeded("magic-guard").pass()
        assertEquals(guarded.foe.stats.hp, guarded.foe.hp)
        assertEquals(100, guarded.me.hp)

        val oozing = seeded("liquid-ooze").pass()
        assertEquals(100 - oozing.foe.stats.hp / 8, oozing.me.hp)

        val spun = duel(plain(CHARIZARD, "rapid-spin")).withPlayer { it.copy(seeded = true) }.play("rapid-spin")
        assertTrue(spun.tells(MessageKey.SEED_GONE, ME))
        assertFalse(spun.me.seeded)
        assertTrue(spun.lostTo(DamageSource.LEECH_SEED).isEmpty())
    }

    @Test
    fun `at the end of the turn come the seeds, the poison, the curse and what traps, for both sides`() {
        val ill: (Combatant) -> Combatant = {
            it.copy(seeded = true, status = Status.POISON, cursed = true, trapTurns = 3)
        }
        val turn = duel(plain(CHARIZARD, "splash")).withPlayer(ill).withRival(ill)
            .withPlayer { it.copy(hp = 140) }.withRival { it.copy(hp = 100) }.pass()

        assertEquals(
            listOf(
                DamageSource.LEECH_SEED, DamageSource.POISON, DamageSource.CURSE, DamageSource.TRAP,
            ).flatMap { listOf(ME to it, FOE to it) },
            turn.all<Damage>().map { it.side to it.source },
        )
    }

    // What blocks moves

    @Test
    fun `Disable keeps its target from the last move it used for four turns`() {
        val fast = duel(plain(CHARIZARD, "splash", "disable")).play("splash", "tackle").state.play("disable", "splash")
        assertEquals(Disabled("tackle", 3), fast.foe.disabled)
        assertTrue(fast.tells(MessageKey.DISABLED, FOE, "tackle"))
        assertEquals(listOf("splash"), fast.state.usable(FOE))
        assertEquals(Block(BlockReason.DISABLED, 3), fast.state.blockOf(FOE, "tackle"))
        assertFailsWith<IllegalArgumentException> { fast.state.play("splash", "tackle") }
        assertTrue(fast.state.play("disable").failed())

        val last = fast.state.pass(2)
        assertEquals(1, last.foe.disabled?.turns)
        val over = last.state.pass()
        assertNull(over.foe.disabled)
        assertTrue(over.tells(MessageKey.DISABLE_ENDED, FOE, "tackle"))

        // Against who has already moved it counts from the next turn on
        val slow = duel(plain(GEODUDE, "disable"), plain(CHARIZARD, "splash", "tackle")).play("disable", "tackle")
        assertEquals(Disabled("tackle", 4), slow.foe.disabled)
    }

    @Test
    fun `Disable stops the move already chosen and spends none of its PP`() {
        val state = duel(plain(CHARIZARD, "splash", "disable")).play("splash", "tackle").state
        val stopped = state.play("disable", "tackle")

        assertTrue(stopped.tells(MessageKey.DISABLED_STOPS, FOE, "tackle"))
        assertEquals(1, stopped.all<MoveUsed>().size)
        assertEquals(state.rival.current.moves, stopped.foe.moves)
        assertTrue(stopped.foe.lastFailed)
    }

    @Test
    fun `Disable, Encore and Spite need a last move with PP that is still known`() {
        for (move in listOf("disable", "encore", "spite")) {
            val state = duel(plain(CHARIZARD, move))
            assertTrue(state.play(move).failed(), "$move before it moves")
            assertTrue(state.withRival { it.copy(lastMove = BattleConfig.STRUGGLE) }.play(move).failed(), "$move Struggle")
            val empty = state.withRival { it.copy(lastMove = "tackle", moves = it.moves.map { m -> m.copy(pp = if (m.id == "tackle") 0 else m.pp) }) }
            assertTrue(empty.play(move).failed(), "$move without PP")
            assertTrue(state.withRival { it.copy(lastMove = "growl") }.play(move).failed(), "$move of somebody else")
        }
    }

    @Test
    fun `Encore makes its target repeat its last move for three turns, also in the one it is used in`() {
        val state = duel(plain(CHARIZARD, "splash", "encore")).play("splash", "splash").state
        val again = state.play("encore", "tackle")
        assertTrue(again.tells(MessageKey.ENCORED, FOE, "splash"))
        assertEquals(listOf("encore", "splash"), again.all<MoveUsed>().map { it.move })
        assertEquals(state.rival.current.moves.last(), again.foe.moves.last())
        assertEquals(Encored("splash", 2), again.foe.encored)
        assertEquals(listOf("splash"), again.state.usable(FOE))
        assertEquals(Block(BlockReason.ENCORED, 2, "splash"), again.state.blockOf(FOE, "tackle"))
        assertTrue(again.state.play("encore").failed())

        val over = again.state.pass(2)
        assertTrue(over.tells(MessageKey.ENCORE_ENDED, FOE))
        assertNull(over.foe.encored)

        val slow = duel(plain(GEODUDE, "encore"), plain(CHARIZARD, "splash", "tackle")).play("encore")
        assertEquals(Encored("splash", 3), slow.foe.encored)
    }

    @Test
    fun `Encore ends without PP, cannot repeat itself and leaves Struggle when its move is blocked`() {
        val state = duel(plain(CHARIZARD, "splash", "encore"))
        val spent = state.withRival { foe ->
            foe.copy(encored = Encored("splash", 3), moves = foe.moves.map { if (it.id == "splash") it.copy(pp = 1) else it })
        }.pass()
        assertTrue(spent.tells(MessageKey.ENCORE_ENDED, FOE))
        assertEquals(listOf("tackle"), spent.state.usable(FOE))

        val twins = duel(plain(CHARIZARD, "encore"), plain(GEODUDE, "encore")).withRival { it.copy(lastMove = "encore") }
        assertTrue(twins.play("encore", "encore").failed())

        val cornered = state.withRival { it.copy(encored = Encored("splash", 3), disabled = Disabled("splash", 3)) }
        assertTrue(cornered.usable(FOE).isEmpty())
        val struggling = cornered.play("splash", BattleConfig.STRUGGLE)
        assertEquals(listOf("splash", BattleConfig.STRUGGLE), struggling.all<MoveUsed>().map { it.move })
    }

    @Test
    fun `Taunt leaves only the moves that do damage for three turns`() {
        val taunted = duel(plain(CHARIZARD, "taunt", "splash")).play("taunt", "splash")
        assertTrue(taunted.tells(MessageKey.TAUNTED, FOE))
        assertTrue(taunted.tells(MessageKey.TAUNT_STOPS, FOE, "splash"))
        assertEquals(2, taunted.foe.tauntTurns)
        assertEquals(listOf("tackle"), taunted.state.usable(FOE))
        assertEquals(Block(BlockReason.TAUNTED, 2), taunted.state.blockOf(FOE, "splash"))
        assertTrue(taunted.state.play("taunt", "tackle").failed())

        val over = taunted.state.play("splash", "tackle").state.play("splash", "tackle")
        assertTrue(over.tells(MessageKey.TAUNT_ENDED, FOE))
        assertEquals(listOf("splash", "tackle"), over.state.usable(FOE))

        val slow = duel(plain(GEODUDE, "taunt"), plain(CHARIZARD, "splash", "tackle")).play("taunt")
        assertEquals(3, slow.foe.tauntTurns)
    }

    @Test
    fun `Taunt counts the turn its target comes out in, and Oblivious ignores it unless its breaker comes`() {
        val state = teams(listOf(plain(CHARIZARD, "taunt")), listOf(plain(GEODUDE, "splash"), plain(SQUIRTLE, "splash")))
        val arrived = BattleEngine.playTurn(state, Action.UseMove("taunt"), Action.Switch(1), Unlucky())
        assertEquals(2, arrived.foe.tauntTurns)

        val calm = duel(plain(CHARIZARD, "taunt"), with("oblivious", GEODUDE, "splash")).play("taunt")
        assertEquals("oblivious", calm.all<Ability>().single().ability)
        assertTrue(calm.tells(MessageKey.NO_EFFECT, FOE))
        assertEquals(0, calm.foe.tauntTurns)
        val broken = duel(with("mold-breaker", CHARIZARD, "taunt"), with("oblivious", GEODUDE, "splash")).play("taunt")
        assertTrue(broken.tells(MessageKey.TAUNTED, FOE))
    }

    @Test
    fun `with only status moves, Taunt leaves Struggle`() {
        val state = duel(plain(CHARIZARD, "taunt", "splash"), plain(GEODUDE, "splash", "growl")).play("taunt").state
        assertTrue(state.usable(FOE).isEmpty())
        // Whatever is asked
        val turn = state.play("splash", "growl")
        assertEquals(BattleConfig.STRUGGLE, turn.all<MoveUsed>().last().move)
        assertFalse(turn.tells(MessageKey.NO_PP, FOE))
    }

    @Test
    fun `Imprison seals the moves both know while its user is out`() {
        val state = teams(
            listOf(plain(CHARIZARD, "imprison", "tackle"), plain(RATTATA, "tackle")),
            listOf(plain(GEODUDE, "splash", "tackle")),
        )
        val sealed = state.play("imprison", "tackle")
        assertTrue(sealed.tells(MessageKey.SEALING, ME))
        assertTrue(sealed.tells(MessageKey.SEAL_STOPS, FOE, "tackle"))
        assertEquals(listOf("splash"), sealed.state.usable(FOE))
        assertEquals(Block(BlockReason.SEALED), sealed.state.blockOf(FOE, "tackle"))
        assertNull(sealed.state.blockOf(ME, "tackle"))
        assertTrue(sealed.state.play("imprison").failed())

        val gone = BattleEngine.playTurn(sealed.state, Action.Switch(1), Action.UseMove("splash"), Unlucky()).state
        assertEquals(listOf("splash", "tackle"), gone.usable(FOE))
        assertFalse(gone.player.members[0].sealing)
    }

    @Test
    fun `Pressure makes Imprison cost twice as much, but not a Curse on oneself`() {
        fun left(move: String) = duel(plain(CHARIZARD, move), with("pressure", GEODUDE, "splash")).play(move).me.moves.single().pp
        assertEquals(8, left("imprison"))
        assertEquals(9, left("curse"))
    }

    @Test
    fun `Spite takes four PP of the last move, which may leave it without any to use`() {
        val state = duel(plain(CHARIZARD, "spite", "splash")).withRival { it.copy(lastMove = "tackle") }
        val spited = state.play("spite")
        assertTrue(Message(MessageKey.SPITED, FOE, move = "tackle", amount = 4) in spited.events)
        assertEquals(state.rival.current.moves.last().pp - 4, spited.foe.moves.last().pp)

        val few = state.withRival { foe -> foe.copy(moves = foe.moves.map { if (it.id == "tackle") it.copy(pp = 2) else it }) }
        val emptied = few.play("spite", "tackle")
        assertTrue(Message(MessageKey.SPITED, FOE, move = "tackle", amount = 2) in emptied.events)
        assertTrue(emptied.tells(MessageKey.NO_PP_LEFT, FOE, "tackle"))
        assertEquals(listOf("spite"), emptied.all<MoveUsed>().map { it.move })
    }

    // Abilities and types

    @Test
    fun `Gastro Acid leaves its target without ability until it leaves`() {
        val state = teams(
            listOf(plain(CHARIZARD, "gastro-acid", "earthquake")),
            listOf(with("levitate", GASTLY, "splash"), plain(GEODUDE, "splash")),
        )
        assertEquals(0, state.play("earthquake").all<Damage>().size)
        val dissolved = state.play("gastro-acid")
        assertTrue(dissolved.tells(MessageKey.ABILITY_GONE, FOE))
        assertEquals(NO_ABILITY, dissolved.foe.ability)
        assertTrue(dissolved.state.play("gastro-acid").failed())
        assertTrue(dissolved.state.play("earthquake").all<Damage>().isNotEmpty())

        val left = BattleEngine.playTurn(dissolved.state, Action.UseMove("gastro-acid"), Action.Switch(1), Unlucky())
        assertEquals("levitate", left.state.rival.members[0].ability)
    }

    @Test
    fun `losing the ability also ends what it kept up`() {
        val sunny = duel(plain(CHARIZARD, "gastro-acid"), with("desolate-land", GEODUDE, "splash"))
        assertEquals(Weather.EXTREME_SUN, sunny.weather?.id)
        assertNull(sunny.play("gastro-acid").state.weather)

        val gas = duel(with("intimidate", CHARIZARD, "worry-seed"), with("neutralizing-gas", GEODUDE, "splash"))
        assertEquals(NO_ABILITY, gas.player.current.ability)
        val cleared = gas.play("worry-seed")
        assertTrue(cleared.tells(MessageKey.GAS_ENDED, FOE))
        assertEquals("intimidate", cleared.me.ability)
        assertEquals(-1, cleared.foe.stage(Stat.ATTACK))
    }

    @Test
    fun `Worry Seed gives Insomnia, which wakes up and keeps awake`() {
        val state = duel(plain(CHARIZARD, "worry-seed", "sleep-powder"), with("static", GEODUDE, "splash"))
            .withRival { it.copy(status = Status.SLEEP, statusTurns = 4) }
        val worried = state.play("worry-seed")
        assertTrue(worried.tells(MessageKey.WORRIED, FOE))
        assertEquals("insomnia", worried.foe.ability)
        assertEquals(StatusCured(FOE, Status.SLEEP), worried.all<StatusCured>().single())
        assertTrue(worried.state.play("worry-seed").failed())
        assertNull(worried.state.play("sleep-powder", random = Lucky()).foe.status)
    }

    @Test
    fun `Soak turns its target into a Water type until it leaves`() {
        val state = teams(
            listOf(plain(PIKACHU, "soak", "thunder-shock")),
            listOf(plain(GEODUDE, "splash"), plain(RATTATA, "splash")),
        )
        assertTrue(state.play("thunder-shock").all<Damage>().isEmpty())
        val soaked = state.play("soak")
        assertTrue(soaked.tells(MessageKey.SOAKED, FOE))
        assertEquals(listOf("water"), soaked.foe.types)
        assertEquals(2.0, soaked.state.play("thunder-shock").all<BattleEvent.Effectiveness>().single().multiplier)
        assertTrue(soaked.state.play("soak").failed())
        val left = BattleEngine.playTurn(soaked.state, Action.UseMove("soak"), Action.Switch(1), Unlucky())
        assertEquals(listOf("rock", "ground"), left.state.rival.members[0].types)

        val drinker = duel(plain(PIKACHU, "soak"), with("water-absorb", GEODUDE, "splash")).play("soak")
        assertEquals("water-absorb", drinker.all<Ability>().single().ability)
        assertNull(drinker.foe.typeOverride)
    }

    // Sleep, songs and curses

    @Test
    fun `Yawn puts its target to sleep at the end of the next turn, even behind a later Safeguard`() {
        val state = duel(plain(CHARIZARD, "yawn", "splash"))
        val drowsy = state.play("yawn")
        assertTrue(drowsy.tells(MessageKey.DROWSY, FOE))
        assertNull(drowsy.foe.status)
        assertTrue(drowsy.state.play("yawn").failed())

        val behind = drowsy.state.copy(sides = mapOf(FOE to SideState(mapOf(Barrier.SAFEGUARD to 5))))
        val asleep = behind.pass()
        assertEquals(StatusApplied(FOE, Status.SLEEP, yawned = true), asleep.all<StatusApplied>().single())
        assertEquals(0, asleep.foe.drowsy)
    }

    @Test
    fun `Yawn fails against statuses, abilities, Safeguard and Electric Terrain`() {
        val state = duel(plain(CHARIZARD, "yawn"))
        assertTrue(state.withRival { it.copy(status = Status.BURN) }.play("yawn").failed())
        assertTrue(state.copy(terrain = TerrainState(Terrain.ELECTRIC, 5)).play("yawn").failed())
        for (ability in listOf("insomnia", "vital-spirit")) {
            val kept = duel(plain(CHARIZARD, "yawn"), with(ability, GEODUDE, "splash")).play("yawn")
            assertEquals(ability, kept.all<Ability>().single().ability)
            assertEquals(0, kept.foe.drowsy)
        }
        val safe = state.copy(sides = mapOf(FOE to SideState(mapOf(Barrier.SAFEGUARD to 5)))).play("yawn")
        assertEquals(BarrierPhase.HOLD, safe.all<BarrierChanged>().single().phase)
        assertEquals(0, safe.foe.drowsy)

        val burnt = state.withRival { it.copy(drowsy = 1, status = Status.BURN) }.pass(move = "yawn")
        assertEquals(Status.BURN, burnt.foe.status)
        val misty = state.withRival { it.copy(drowsy = 1) }.copy(terrain = TerrainState(Terrain.MISTY, 5)).pass(move = "yawn")
        assertNull(misty.foe.status)
    }

    @Test
    fun `Perish Song knocks out both sides after three more turns, unless they leave`() {
        val state = teams(
            listOf(plain(CHARIZARD, "perish-song", "splash"), plain(RATTATA, "splash")),
            listOf(plain(GEODUDE, "splash"), plain(SQUIRTLE, "splash")),
        )
        var turn = state.play("perish-song")
        assertTrue(turn.tells(MessageKey.PERISH_SONG, ME))
        for (left in 3 downTo 0) {
            assertEquals(
                listOf(ME, FOE).map { Message(MessageKey.PERISH_COUNT, it, amount = left) },
                turn.all<Message>().filter { it.key == MessageKey.PERISH_COUNT },
            )
            if (left > 0) turn = turn.state.pass()
        }
        assertEquals(listOf(ME, FOE), turn.all<Fainted>().map { it.side })
        assertEquals(1, turn.state.rival.active)
        assertEquals(Phase.REPLACING, turn.state.phase)

        val leaving = state.withPlayer { it.copy(perish = 1) }
        val gone = BattleEngine.playTurn(leaving, Action.Switch(1), Action.UseMove("splash"), Unlucky())
        assertTrue(gone.all<Fainted>().isEmpty())
        assertEquals(0, gone.state.player.members[0].perish)
    }

    @Test
    fun `when a Perish Song ends for the last two, the slower one wins`() {
        for (story in listOf(true, false)) {
            val rules = if (story) TRAINER else versusRules(false)
            fun end(player: Int, rival: Int): BattleState {
                val state = teams(listOf(plain(player, "splash")), listOf(plain(rival, "splash")), rules)
                    .withPlayer { it.copy(perish = 1) }.withRival { it.copy(perish = 1) }
                if (story) return state.pass().state
                val splash = Action.UseMove("splash")
                return BattleEngine.playVersus(state, mapOf(ME to splash, FOE to splash), Unlucky()).state
            }
            assertEquals(Outcome.LOST, end(CHARIZARD, GEODUDE).outcome)
            assertEquals(Outcome.WON, end(GEODUDE, CHARIZARD).outcome)
        }
    }

    @Test
    fun `Perish Song does not reach Soundproof, those who heard it or those underground`() {
        val deaf = duel(plain(CHARIZARD, "perish-song"), with("soundproof", GEODUDE, "splash")).play("perish-song")
        assertEquals("soundproof", deaf.all<Ability>().single().ability)
        assertEquals(3, deaf.me.perish)
        assertEquals(0, deaf.foe.perish)

        val again = duel(plain(CHARIZARD, "perish-song")).play("perish-song").state.play("perish-song")
        assertTrue(again.failed())
        assertEquals(2, again.foe.perish)

        val dug = duel(plain(CHARIZARD, "perish-song"), plain(GEODUDE, "dig"))
            .withRival { it.copy(lock = Lock(LockKind.CHARGE, "dig")) }.play("perish-song", "dig")
        assertEquals(0, dug.foe.perish)
        assertEquals(3, dug.me.perish)

        // Protect does not stop it, nor Magic Guard its end
        val guarded = duel(plain(CHARIZARD, "perish-song"), plain(GEODUDE, "protect")).play("perish-song", "protect")
        assertEquals(3, guarded.foe.perish)
        val magic = duel(plain(CHARIZARD, "splash"), with("magic-guard", GEODUDE, "splash"))
            .withRival { it.copy(perish = 1) }.pass()
        assertEquals(Outcome.WON, magic.state.outcome)
    }

    @Test
    fun `the Curse of a Ghost costs half its HP and takes a quarter each turn`() {
        val state = duel(plain(GASTLY, "curse", "splash"))
        val cursed = state.play("curse")
        val quarter = cursed.foe.stats.hp / 4
        assertTrue(cursed.tells(MessageKey.CURSED, FOE))
        assertEquals(cursed.me.stats.hp / 2, cursed.lostTo(DamageSource.SACRIFICE).single().amount)
        assertEquals(quarter, cursed.lostTo(DamageSource.CURSE).single().amount)
        assertEquals(cursed.foe.stats.hp - 2 * quarter, cursed.state.pass().foe.hp)
        val again = cursed.state.play("curse")
        assertTrue(again.failed())
        assertTrue(again.lostTo(DamageSource.SACRIFICE).isEmpty())

        val fatal = state.withPlayer { it.copy(hp = 10) }.play("curse")
        assertEquals(Outcome.LOST, fatal.state.outcome)
        assertTrue(fatal.foe.cursed)
        // Protect does not stop it
        assertTrue(duel(plain(GASTLY, "curse"), plain(GEODUDE, "protect")).play("curse", "protect").foe.cursed)
    }

    @Test
    fun `for the others Curse trades Speed for Attack and Defense`() {
        val result = duel(plain(CHARIZARD, "curse")).play("curse")
        assertEquals(
            listOf(Stat.SPEED to -1, Stat.ATTACK to 1, Stat.DEFENSE to 1),
            result.all<StatChanged>().map { it.stat to it.change },
        )
        assertFalse(result.foe.cursed)
        assertTrue(result.all<Damage>().isEmpty())
        // A Ghost made of water is no longer one
        val soaked = duel(plain(GASTLY, "curse")).withPlayer { it.copy(typeOverride = listOf("water")) }.play("curse")
        assertEquals(1, soaked.me.stage(Stat.ATTACK))
    }

    @Test
    fun `Destiny Bond takes along who knocks out its user before it moves again`() {
        val state = teams(
            listOf(plain(GASTLY, "destiny-bond", "splash"), plain(RATTATA, "splash")),
            listOf(plain(GEODUDE, "earthquake"), plain(SQUIRTLE, "splash")),
        ).withPlayer { it.copy(hp = 1) }
        val taken = state.play("destiny-bond", "earthquake")
        assertTrue(taken.tells(MessageKey.BOND_READY, ME))
        assertTrue(taken.tells(MessageKey.BOND_TAKES, ME))
        assertEquals(listOf(ME, FOE), taken.all<Fainted>().map { it.side })
        assertEquals(DamageSource.DESTINY_BOND, taken.all<Damage>().last().source)

        // Using anything else ends it, and it cannot be used twice in a row
        val bound = state.withPlayer { it.copy(bonded = true) }
        assertEquals(1, bound.play("splash", "earthquake").all<Fainted>().size)
        val twice = bound.play("destiny-bond", "earthquake")
        assertTrue(twice.failed())
        assertEquals(1, twice.all<Fainted>().size)
    }

    @Test
    fun `Destiny Bond only answers a move, and its user loses if they were the last two`() {
        val bound = duel(plain(GEODUDE, "destiny-bond"), plain(CHARIZARD, "surf", "splash"))
            .withPlayer { it.copy(hp = 1, bonded = true) }
        assertEquals(Outcome.LOST, bound.play("destiny-bond", "surf").state.outcome)
        assertEquals(2, bound.play("destiny-bond", "surf").all<Fainted>().size)
        val beaten = duel(plain(CHARIZARD, "surf"), plain(GEODUDE, "destiny-bond"))
            .withRival { it.copy(hp = 1, bonded = true) }.play("surf", "destiny-bond")
        assertEquals(Outcome.WON, beaten.state.outcome)

        val ill = duel(plain(GEODUDE, "destiny-bond"), plain(SQUIRTLE, "splash"))
            .withPlayer { it.copy(hp = 1, status = Status.POISON) }.play("destiny-bond")
        assertEquals(1, ill.all<Fainted>().size)
        val foreseen = duel(plain(GEODUDE, "destiny-bond"), plain(SQUIRTLE, "splash"))
            .withPlayer { it.copy(hp = 1) }.copy(futures = mapOf(ME to FutureSight(1, 0))).play("destiny-bond")
        assertEquals(1, foreseen.all<Fainted>().size)
    }

    // Not leaving

    @Test
    fun `Mean Look and Block keep their target there while their user is`() {
        for (move in listOf("mean-look", "block")) {
            val state = teams(
                listOf(plain(CHARIZARD, move, "splash"), plain(RATTATA, "splash")),
                listOf(plain(GEODUDE, "splash", "baton-pass"), plain(SQUIRTLE, "splash")),
            )
            val held = state.play(move)
            assertTrue(held.tells(MessageKey.CANNOT_LEAVE, FOE))
            assertTrue(held.state.trapped(FOE))
            assertFailsWith<IllegalArgumentException> {
                BattleEngine.playTurn(held.state, Action.UseMove("splash"), Action.Switch(1), Unlucky())
            }
            assertTrue(held.state.play(move).failed())
            val alone = BattleEngine.playTurn(held.state, Action.Switch(1), Action.UseMove("splash"), Unlucky())
            assertFalse(alone.state.trapped(FOE))
            // It can still pass the baton, and is no longer held
            val passed = held.state.play("splash", "baton-pass").state
            assertEquals(1, passed.rival.active)
            assertFalse(passed.trapped(FOE))
        }
        val ghost = duel(plain(CHARIZARD, "mean-look"), plain(GASTLY, "splash")).play("mean-look")
        assertTrue(ghost.tells(MessageKey.NO_EFFECT, FOE))
        assertFalse(ghost.foe.held)
    }

    @Test
    fun `nobody flees from a Mean Look but with Run Away`() {
        val wild = BattleRules(OpponentKind.WILD, canFlee = true)
        fun held(ability: String) = teams(listOf(with(ability, RATTATA, "splash")), listOf(plain(GEODUDE, "mean-look")), wild)
            .play("splash", "mean-look").state
        assertTrue(held(NO_ABILITY).fleeBlocked())
        assertFalse(held("run-away").fleeBlocked())
    }

    // Baton Pass, Transform and what is saved

    @Test
    fun `Baton Pass leaves the seeds, the song, the curse, the acid and the Taunt, and nothing else`() {
        val state = teams(
            listOf(plain(CHARIZARD, "baton-pass"), with("static", RATTATA, "splash", "tackle")),
            listOf(plain(GEODUDE, "splash")),
        ).withPlayer {
            it.copy(
                seeded = true, perish = 3, cursed = true, abilityGone = true, drowsy = 2, held = true, bonded = true,
                encored = Encored("baton-pass", 3), disabled = Disabled("splash", 3), typeOverride = listOf("water"),
                sealing = true,
            )
        }
        val out = BattleEngine.replace(state.play("baton-pass").state, 1, Unlucky())
        val next = out.me
        assertTrue(next.seeded && next.cursed && next.abilityGone)
        assertEquals(NO_ABILITY, next.ability)
        assertEquals(2, next.perish)
        assertEquals(1, out.lostTo(DamageSource.LEECH_SEED).size)
        assertFalse(next.held || next.bonded || next.sealing)
        assertEquals(0, next.drowsy)
        assertNull(next.encored)
        assertNull(next.disabled)
        assertNull(next.typeOverride)
        assertEquals(1, state.player.members[1].receiving(state.player.current.copy(tauntTurns = 1)).tauntTurns)
    }

    @Test
    fun `Transform copies the types a Soak has left and forgets an Encore on a move it no longer has`() {
        val state = duel(plain(CHARIZARD, "transform"), plain(GEODUDE, "splash", "tackle"))
            .withRival { it.copy(typeOverride = listOf("water")) }
            .withPlayer { it.copy(encored = Encored("transform", 3)) }
        val into = state.play("transform")
        assertEquals(listOf("water"), into.me.types)
        assertNull(into.state.blockOf(ME, "tackle"))
        assertNull(into.me.encored)
    }

    @Test
    fun `a battle saved before goes on, and one with all of this comes back the same`() {
        val state = duel(plain(CHARIZARD, "splash"))
        val old = Json.encodeToString(state)
        for (name in listOf("lastMove", "encored", "tauntTurns", "perish", "typeOverride")) assertFalse(name in old)
        assertEquals(state, Json.decodeFromString(old))

        val full = state.withPlayer {
            it.copy(
                lastMove = "splash", encored = Encored("splash", 2), tauntTurns = 1, sealing = true, seeded = true,
                cursed = true, drowsy = 1, perish = 2, bonded = true, held = true, abilityGone = true,
                typeOverride = listOf("water"),
            )
        }
        assertEquals(full, Json.decodeFromString(Json.encodeToString(full)))
    }

    @Test
    fun `a friend is told what blocks their own moves and nothing of those of the other one`() {
        val state = teams(
            listOf(plain(CHARIZARD, "splash", "tackle")), listOf(plain(GEODUDE, "growl", "tackle")), versusRules(false),
        ).withRival { it.copy(disabled = Disabled("growl", 2), perish = 3, lastMove = "growl") }
        assertEquals(listOf("growl"), state.viewFor(FOE).player.members[0].moves.filter { it.disabled }.map { it.id })
        val told = Json.encodeToString(state.viewFor(ME))
        assertFalse("growl" in told || "DISABLED" in told)
        assertFalse(BattleEngine.allows(state, FOE, Action.UseMove("growl")))
        assertTrue(BattleEngine.allows(state, FOE, Action.UseMove("tackle")))
        assertEquals(Action.UseMove("tackle"), state.randomAction(FOE, Random(1)))
        val cornered = state.withRival { it.copy(moves = listOf(BattleMove("growl", 9, 9))) }
        assertEquals(Action.UseMove(BattleConfig.STRUGGLE), cornered.randomAction(FOE, Random(1)))
        val turn = BattleEngine.playVersus(
            cornered, mapOf(ME to Action.UseMove("splash"), FOE to Action.UseMove(BattleConfig.STRUGGLE)), Unlucky(),
        )
        assertEquals(BattleConfig.STRUGGLE, turn.all<MoveUsed>().last().move)
    }

    // The rival

    private fun thinker(difficulty: Difficulty, vararg moves: String, bench: Int = 1) = teams(
        listOf(plain(GEODUDE, "splash", "growl", "tackle"), plain(RATTATA, "tackle")),
        List(1 + bench) { plain(GASTLY, *moves) },
        BattleRules(OpponentKind.TRAINER, difficulty),
    )

    @Test
    fun `a rival never repeats what is already there`() {
        val done: Map<String, (BattleState) -> BattleState> = mapOf(
            "leech-seed" to { s -> s.withPlayer { it.copy(seeded = true) } },
            "taunt" to { s -> s.withPlayer { it.copy(tauntTurns = 2) } },
            "yawn" to { s -> s.withPlayer { it.copy(status = Status.BURN) } },
            "disable" to { s -> s.withPlayer { it.copy(lastMove = "growl", disabled = Disabled("growl", 2)) } },
            "encore" to { s -> s.withPlayer { it.copy(lastMove = "growl", encored = Encored("growl", 2)) } },
            "spite" to { s -> s },
            "gastro-acid" to { s -> s.withPlayer { it.copy(abilityGone = true) } },
            "worry-seed" to { s -> s.withPlayer { it.copy(abilityOverride = "insomnia") } },
            "soak" to { s -> s.withPlayer { it.copy(typeOverride = listOf("water")) } },
            "mean-look" to { s -> s.withPlayer { it.copy(held = true) } },
            "block" to { s -> s.withPlayer { it.copy(held = true) } },
            "curse" to { s -> s.withPlayer { it.copy(cursed = true) } },
            "perish-song" to { s -> s.withPlayer { it.copy(perish = 2) } },
            "destiny-bond" to { s -> s.withRival { it.copy(bonded = true) } },
            "imprison" to { s -> s.withRival { it.copy(sealing = true) } },
        )
        assertEquals(FOE_EFFECT_MOVES, done.keys)
        for ((move, set) in done) for (difficulty in listOf(Difficulty.EASY, Difficulty.HARD)) {
            val state = set(thinker(difficulty, move, "lick"))
            repeat(20) { assertEquals(Action.UseMove("lick"), BattleAi.action(state, Random(it)), "$move $difficulty") }
        }
    }

    @Test
    fun `a rival that thinks uses each one when it is worth it`() {
        fun picks(state: BattleState) = (BattleAi.action(state, Lucky()) as? Action.UseMove)?.move
        fun BattleState.last(move: String) = withPlayer { it.copy(lastMove = move) }
        val hard = Difficulty.HARD
        for (move in listOf("leech-seed", "yawn", "curse", "taunt")) assertEquals(move, picks(thinker(hard, move, "lick")))
        assertEquals("encore", picks(thinker(hard, "encore", "lick").last("growl")))
        assertEquals("lick", picks(thinker(hard, "encore", "lick").last("tackle")))
        assertEquals("disable", picks(thinker(hard, "disable", "lick").last("tackle")))
        assertEquals("lick", picks(thinker(hard, "spite", "lick").last("tackle")))
        assertEquals("soak", picks(thinker(hard, "soak", "thunder-shock")))
        assertEquals("lick", picks(thinker(hard, "mean-look", "lick")))
        assertEquals("mean-look", picks(thinker(hard, "mean-look", "lick").withPlayer { it.copy(seeded = true) }))
        assertEquals("perish-song", picks(thinker(hard, "perish-song", "lick", bench = 3)))
        assertEquals("lick", picks(thinker(hard, "perish-song", "lick", bench = 0)))
        assertEquals("tackle", picks(thinker(hard, "imprison", "tackle").withPlayer { it.copy(moves = it.moves.take(2)) }))
        assertEquals("imprison", picks(thinker(hard, "imprison", "tackle")))
        assertEquals("destiny-bond", picks(thinker(hard, "destiny-bond", "lick").withRival { it.copy(hp = 1) }))
        assertEquals("lick", picks(thinker(hard, "destiny-bond", "lick")))
        val able = thinker(hard, "gastro-acid", "lick").withPlayer { it.copy(abilityOverride = "sturdy") }.read()
        assertEquals("gastro-acid", picks(able))
        assertEquals("worry-seed", picks(thinker(hard, "worry-seed", "lick").withPlayer { it.copy(abilityOverride = "sturdy") }.read()))
    }

    @Test
    fun `a leader leaves before a Perish Song ends, and a blocked rival uses what it can`() {
        val state = thinker(Difficulty.BOSS, "lick").withRival { it.copy(perish = 1) }
        assertEquals(Action.Switch(1), BattleAi.action(state, Random(1)))
        assertEquals(Action.UseMove("lick"), BattleAi.action(state.withRival { it.copy(perish = 2) }, Random(1)))

        val taunted = thinker(Difficulty.EASY, "yawn", "lick").withRival { it.copy(tauntTurns = 2) }
        repeat(20) { assertEquals(Action.UseMove("lick"), BattleAi.action(taunted, Random(it))) }
        val cornered = thinker(Difficulty.HARD, "yawn").withRival { it.copy(tauntTurns = 2) }
        assertEquals(Action.UseMove(BattleConfig.STRUGGLE), BattleAi.action(cornered, Random(1)))
    }

    @Test
    fun `none of them is disabled any more`() {
        assertEquals(15, FOE_EFFECT_MOVES.size)
        assertTrue(FOE_EFFECT_MOVES.none { it in Pokedex.disabledMoves })
    }

    @Test
    fun `whole battles with all these moves always end`() {
        val pool = FOE_EFFECT_MOVES.toList() +
            listOf("baton-pass", "roar", "transform", "protect", "outrage", "dig", "rapid-spin", "growl", "tackle", "hyper-beam")
        val abilities = listOf("oblivious", "insomnia", "soundproof", "liquid-ooze", "neutralizing-gas", "static")
        val species = listOf(RATTATA, GEODUDE, CHARIZARD, BULBASAUR, SQUIRTLE, GASTLY)
        repeat(150) { seed ->
            val random = Random(seed)
            fun team() = List(4) {
                with(abilities.random(random), species.random(random), *pool.shuffled(random).take(4).toTypedArray())
            }
            var state = BattleEngine.start(team(), team(), versusRules(false), random).state
            var steps = 0
            while (state.phase != Phase.ENDED && steps++ < 2000) {
                val actions = state.awaiting.associateWith { state.randomAction(it, random) }
                assertTrue(actions.all { (side, action) -> BattleEngine.allows(state, side, action) })
                state = BattleEngine.playVersus(state, actions, random).state
            }
            assertEquals(Phase.ENDED, state.phase, "seed $seed")

            var story = teams(team(), team(), BattleRules(OpponentKind.TRAINER, Difficulty.BOSS))
            steps = 0
            while (story.phase != Phase.ENDED && steps++ < 2000) {
                story = if (story.phase == Phase.REPLACING) {
                    BattleEngine.replace(story, story.player.bench.random(random), random).state
                } else {
                    val own = story.usableMoves(ME).randomOrNull(random)?.id ?: BattleConfig.STRUGGLE
                    BattleEngine.playTurn(story, Action.UseMove(own), BattleAi.action(story, random), random).state
                }
            }
            assertEquals(Phase.ENDED, story.phase, "seed $seed")
        }
    }
}
