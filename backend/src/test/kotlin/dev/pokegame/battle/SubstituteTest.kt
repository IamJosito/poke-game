package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Item
import dev.pokegame.battle.BattleEvent.StatusApplied
import dev.pokegame.battle.BattleEvent.SubstituteChanged
import dev.pokegame.captures.NewPokemon
import kotlinx.serialization.json.Json
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val CHANSEY = 113

class SubstituteTest : DuelTest() {
    private fun NewPokemon.holding(item: String) = copy(heldItem = item)

    /** The rival, slower, is behind a Substitute of [hp] when the player uses [move] on it */
    private fun behind(
        move: String,
        player: NewPokemon = plain(charizard, move),
        rival: NewPokemon = plain(SNORLAX, "splash"),
        hp: Int = 60,
        random: Random = Unlucky(),
        change: (BattleState) -> BattleState = { it },
    ) = change(teams(listOf(player), listOf(rival, plain(RATTATA, "splash"))))
        .withPlayer { it.copy(lockTurns = 5) }.withRival { it.copy(substitute = hp) }
        .play(move, rival.moves.first(), random)

    private val TurnResult.phases get() = all<SubstituteChanged>().filter { it.side == foe }.map { it.phase }

    @Test
    fun `it costs a quarter of the HP, and fails without them or with another one`() {
        val made = duel(plain(SNORLAX, "substitute")).play("substitute")
        val max = made.mine.stats.hp
        assertEquals(max - max / 4, made.mine.hp)
        assertEquals(max / 4, made.mine.substitute)
        assertEquals(listOf(SubstitutePhase.START), made.all<SubstituteChanged>().map { it.phase })
        val again = made.state.play("substitute")
        assertTrue(again.failed())
        assertEquals(made.mine.hp, again.mine.hp)
        fun with(hp: Int) = duel(plain(SNORLAX, "substitute")).withPlayer { it.copy(hp = hp) }.play("substitute")
        assertTrue(with(max / 4).failed())
        assertEquals(1, with(max / 4 + 1).mine.hp)
    }

    @Test
    fun `it takes the hits until it breaks, and what is left of the last one is lost`() {
        val held = behind("tackle", hp = 200)
        assertEquals(listOf(SubstitutePhase.HIT), held.phases)
        assertEquals(held.theirs.stats.hp, held.theirs.hp)
        assertTrue(held.theirs.substitute in 1..199)
        val broken = behind("tackle", hp = 1)
        assertEquals(listOf(SubstitutePhase.BROKEN), broken.phases)
        assertEquals(broken.theirs.stats.hp, broken.theirs.hp)
        assertEquals(0, broken.theirs.substitute)
        assertEquals(1, broken.state.play("tackle").lostTo(DamageSource.MOVE).size)
    }

    @Test
    fun `it does not count as having been hit`() {
        val turn = behind("tackle", rival = plain(SNORLAX, "focus-punch"))
        assertFalse(MessageKey.LOST_FOCUS in turn.told(foe))
        assertEquals(0, turn.theirs.timesHit)
        assertTrue(behind("tackle", rival = plain(SNORLAX, "counter")).failed(foe))
        assertTrue(behind("tackle", rival = plain(SNORLAX, "metal-burst")).failed(foe))
    }

    @Test
    fun `the hits after the one that breaks it get to who is behind`() {
        val turn = behind("double-kick", hp = 1)
        assertEquals(listOf(SubstitutePhase.BROKEN), turn.phases)
        assertEquals(1, turn.lostTo(DamageSource.MOVE).size)
        assertEquals(1, turn.theirs.timesHit)
    }

    @Test
    fun `the damage that is always the same and the knockouts only break it`() {
        assertEquals(listOf(SubstitutePhase.HIT), behind("dragon-rage").phases)
        assertEquals(20, behind("dragon-rage").theirs.substitute)
        val knocked = behind("fissure")
        assertEquals(listOf(SubstitutePhase.BROKEN), knocked.phases)
        assertEquals(knocked.theirs.stats.hp, knocked.theirs.hp)
        // Nor does it leave it with 1 HP, as it does with who is behind
        assertEquals(listOf(SubstitutePhase.BROKEN), behind("false-swipe", hp = 1).phases)
    }

    @Test
    fun `no status from the other side gets past it, whatever the move`() {
        for (move in listOf("thunder-wave", "toxic", "will-o-wisp", "spore", "confuse-ray", "yawn")) {
            val turn = behind(move, random = Lucky())
            assertTrue(turn.failed(), move)
            assertNull(turn.theirs.status, move)
            assertEquals(0, turn.theirs.confusion + turn.theirs.drowsy, move)
        }
        for (move in listOf("scald", "dynamic-punch", "poison-fang", "tri-attack", "dire-claw")) {
            assertEquals(emptyList(), behind(move, random = Lucky()).all<StatusApplied>(), move)
        }
        // Its own go on
        val own = duel(plain(SNORLAX, "splash").holding("flame-orb")).withPlayer { it.copy(substitute = 60) }.play("splash")
        assertEquals(Status.BURN, own.mine.status)
    }

    @Test
    fun `nobody lowers its stats, but it can still raise and lower its own`() {
        for (move in listOf("leer", "charm", "string-shot", "memento", "crunch", "icy-wind")) {
            assertEquals(emptyMap(), behind(move, random = Lucky()).theirs.stages, move)
        }
        // Memento has failed, so its user is still there
        assertFalse(behind("memento").mine.fainted)
        assertEquals(mapOf(Stat.ATTACK to 2), behind("tackle", rival = plain(SNORLAX, "swords-dance")).theirs.stages)
        // What the attack does to its own user still happens
        assertEquals(mapOf(Stat.ATTACK to 1), behind("power-up-punch").mine.stages)
        assertEquals(mapOf(Stat.DEFENSE to -1, Stat.SPECIAL_DEFENSE to -1), behind("close-combat").mine.stages)
        assertTrue(MessageKey.RECHARGING in behind("hyper-beam").told(me))
    }

    @Test
    fun `it is not trapped, seeded, held nor made to flinch`() {
        val wrapped = behind("fire-spin")
        assertEquals(0, wrapped.theirs.trapTurns)
        assertFalse(behind("leech-seed").theirs.seeded)
        assertFalse(behind("mean-look").theirs.held)
        assertFalse(behind("block").theirs.held)
        assertFalse(behind("anchor-shot").theirs.held)
        assertFalse(behind("jaw-lock").run { theirs.held || mine.held })
        assertFalse(MessageKey.FLINCHED in behind("bite", random = Lucky()).told(foe))
        assertFalse(MessageKey.FLINCHED in behind("tackle", plain(charizard, "tackle").holding("kings-rock"), random = Lucky()).told(foe))
        // Making one also gets it out of what trapped it
        val free = duel(plain(SNORLAX, "substitute")).withPlayer { it.copy(trapTurns = 4) }.play("substitute")
        assertEquals(0, free.mine.trapTurns)
        assertEquals(emptyList(), free.lostTo(DamageSource.TRAP))
        // What it already had goes on
        val drained = duel(plain(SNORLAX, "substitute")).withPlayer { it.copy(seeded = true) }.play("substitute")
        assertEquals(1, drained.lostTo(DamageSource.LEECH_SEED).size)
    }

    @Test
    fun `what the newer attacks leave does not get past it, but what is for their user or the field does`() {
        assertFalse(behind("salt-cure").theirs.salted)
        assertEquals(0, behind("syrup-bomb").theirs.syrup)
        assertEquals(0, behind("throat-chop").theirs.silenced)
        assertFalse(behind("sappy-seed").theirs.seeded)
        assertEquals(emptySet(), behind("smack-down", rival = plain(charizard, "splash")).theirs.volatiles - Volatile.LOWERED)
        assertEquals(mapOf(Stat.ATTACK to 2), behind("clear-smog", change = { s -> s.withRival { it.copy(stages = mapOf(Stat.ATTACK to 2)) } }).theirs.stages)
        assertEquals(mapOf(Stat.ATTACK to 2), behind("freezy-frost", change = { s -> s.withRival { it.copy(stages = mapOf(Stat.ATTACK to 2)) } }).theirs.stages)
        // A sound
        assertTrue(behind("psychic-noise").theirs.healBlock > 0)
        assertEquals(mapOf(Hazard.STEALTH_ROCK to 1), behind("stone-axe").state.side(foe).hazards)
        assertEquals(mapOf(Hazard.SPIKES to 1), behind("ceaseless-edge").state.side(foe).hazards)
        assertTrue(Barrier.REFLECT in behind("baddy-bad").state.side(me).barriers)
        assertTrue(Volatile.EXPOSED in behind("glaive-rush").mine.volatiles)
        assertTrue(MessageKey.ION_DELUGE in behind("plasma-fists").told(me))
        assertNull(behind("ice-spinner", change = { it.copy(terrain = TerrainState(Terrain.MISTY, 5)) }).state.terrain)
        assertTrue(behind("rapid-spin", change = { it.copy(sides = mapOf(me to SideState(hazards = mapOf(Hazard.SPIKES to 1)))) })
            .state.side(me).hazards.isEmpty())
        assertTrue(MessageKey.BURNT_OUT in behind("burn-up").told(me))
        val late = behind("core-enforcer", rival = able("sturdy", SNORLAX, "splash"), change = { s -> s.withPlayer { it.copy(stats = it.stats.copy(speed = 1)) } })
        assertTrue(late.theirs.abilityGone)
    }

    @Test
    fun `sounds and a few others go past it`() {
        for (move in listOf("hyper-voice", "bug-buzz", "boomburst", "snarl")) {
            val turn = behind(move)
            assertEquals(emptyList(), turn.phases, move)
            assertEquals(1, turn.lostTo(DamageSource.MOVE).size, move)
            assertEquals(60, turn.theirs.substitute, move)
        }
        assertEquals(mapOf(Stat.ATTACK to -1), behind("growl").theirs.stages)
        assertTrue(behind("taunt").theirs.tauntTurns > 0)
        assertTrue(behind("curse", plain(GASTLY, "curse")).theirs.cursed)
        assertEquals(1, behind("roar").state.rival.active)
        assertEquals(mapOf(Stat.ATTACK to 2), behind("psych-up", change = { s -> s.withRival { it.copy(stages = mapOf(Stat.ATTACK to 2)) } }).mine.stages)
        // Haze is for everybody
        assertEquals(emptyMap(), behind("haze", change = { s -> s.withRival { it.copy(stages = mapOf(Stat.ATTACK to 2)) } }).theirs.stages)
    }

    @Test
    fun `an Infiltrator goes past it too, but cannot turn into who is behind`() {
        assertEquals(1, behind("tackle", able("infiltrator", charizard, "tackle")).lostTo(DamageSource.MOVE).size)
        assertEquals(Status.POISON, behind("poison-gas", able("infiltrator", charizard, "poison-gas")).theirs.status)
        val turned = behind("transform", able("infiltrator", charizard, "transform"))
        assertTrue(turned.failed())
        assertNull(turned.mine.transformed)
    }

    @Test
    fun `neither an Intimidate nor an Imposter get to it, nor do its abilities answer to a hit`() {
        val state = teams(listOf(plain(RATTATA, "splash"), able("intimidate", SNORLAX, "splash"), able("imposter", 132, "transform")), listOf(plain(SNORLAX, "splash")))
            .withRival { it.copy(substitute = 60) }
        fun entering(index: Int) = BattleEngine.playTurn(state, Action.Switch(index), Action.UseMove("splash"), Unlucky())
        assertEquals(emptyMap(), entering(1).theirs.stages)
        assertTrue(MessageKey.NO_EFFECT in entering(1).told(foe))
        assertNull(entering(2).mine.transformed)
        for (ability in listOf("static", "flame-body", "effect-spore", "rattled", "weak-armor", "cursed-body")) {
            val turn = behind("tackle", rival = able(ability, SNORLAX, "splash"), random = Lucky())
            assertNull(turn.mine.status, ability)
            assertNull(turn.mine.disabled, ability)
            assertEquals(emptyMap(), turn.theirs.stages, ability)
        }
        // Those that take the move before it gets there still do
        assertEquals(emptyList(), behind("surf", rival = able("water-absorb", SNORLAX, "splash")).phases)
    }

    @Test
    fun `its items neither answer to the hit nor soften it, but a balloon bursts`() {
        for (item in listOf("rocky-helmet", "jaboca-berry", "chilan-berry", "weakness-policy", "focus-sash", "red-card", "eject-button", "sticky-barb")) {
            val turn = behind("tackle", rival = plain(CHANSEY, "splash").holding(item))
            assertEquals(item, turn.theirs.heldItem, item)
            assertEquals(turn.mine.stats.hp, turn.mine.hp, item)
            assertEquals(0, turn.state.rival.active, item)
        }
        val balloon = behind("tackle", rival = plain(SNORLAX, "splash").holding("air-balloon"))
        assertNull(balloon.theirs.heldItem)
        // Those of the attacker count: Life Orb takes its part, and Shell Bell has nothing to give back
        assertTrue(behind("tackle", plain(charizard, "tackle").holding("life-orb")).run { mine.hp < mine.stats.hp })
        val bell = behind("tackle", plain(charizard, "tackle").holding("shell-bell"), change = { s -> s.withPlayer { it.copy(hp = 50) } })
        assertEquals(50, bell.mine.hp)
        assertEquals(emptyList(), bell.all<Item>())
    }

    @Test
    fun `nobody takes away what it holds`() {
        for (move in listOf("knock-off", "thief", "covet", "trick", "switcheroo", "corrosive-gas", "pluck", "bug-bite", "incinerate", "embargo")) {
            val turn = behind(move, rival = plain(SNORLAX, "splash").holding("leppa-berry"))
            assertEquals("leppa-berry", turn.theirs.heldItem, move)
            assertNull(turn.mine.heldItem, move)
            assertEquals(0, turn.theirs.embargo, move)
        }
        // What is thrown at it is lost and does nothing else
        val thrown = behind("fling", plain(charizard, "fling").holding("toxic-orb"))
        assertNull(thrown.mine.heldItem)
        assertNull(thrown.theirs.status)
        assertEquals(listOf(SubstitutePhase.HIT), thrown.phases)
    }

    @Test
    fun `the attacker drains, recoils and leaves as if it had hit`() {
        val fed = behind("giga-drain", change = { s -> s.withPlayer { it.copy(hp = 10) } })
        assertTrue(fed.mine.hp > 10)
        assertTrue(behind("double-edge").lostTo(DamageSource.RECOIL).single().amount > 0)
        val gone = teams(listOf(plain(charizard, "u-turn"), plain(RATTATA, "tackle")), listOf(plain(SNORLAX, "splash")))
            .withRival { it.copy(substitute = 60) }.play("u-turn")
        assertEquals(Phase.REPLACING, gone.state.phase)
        // But it drags nobody out
        for (move in listOf("dragon-tail", "circle-throw")) assertEquals(0, behind(move).state.rival.active, move)
    }

    @Test
    fun `Struggle and a Future Sight hit it as well`() {
        val struggling = duel(plain(charizard, "tackle"), plain(SNORLAX, "splash")).withRival { it.copy(substitute = 60) }
            .withPlayer { user -> user.copy(moves = user.moves.map { it.copy(pp = 0) }) }.play(BattleConfig.STRUGGLE)
        assertEquals(listOf(SubstitutePhase.HIT), struggling.phases)
        assertEquals(1, struggling.lostTo(DamageSource.RECOIL).size)
        val seen = duel(plain(charizard, "splash"), plain(SNORLAX, "splash")).withRival { it.copy(substitute = 1) }
            .copy(futures = mapOf(foe to FutureSight(1, 0))).play("splash")
        assertEquals(listOf(SubstitutePhase.BROKEN), seen.phases)
        assertEquals(emptyList(), seen.lostTo(DamageSource.MOVE))
    }

    @Test
    fun `what hurts at the end of the turn and its own confusion go past it`() {
        val poisoned = duel(plain(SNORLAX, "splash")).withPlayer { it.copy(substitute = 60, status = Status.POISON, cursed = true) }.play("splash")
        assertEquals(1, poisoned.lostTo(DamageSource.POISON).size)
        assertEquals(1, poisoned.lostTo(DamageSource.CURSE).size)
        val confused = duel(plain(SNORLAX, "splash")).withPlayer { it.copy(substitute = 60, confusion = 3) }.play("splash", random = Lucky())
        assertEquals(1, confused.lostTo(DamageSource.CONFUSION).size)
        assertEquals(60, confused.mine.substitute)
    }

    @Test
    fun `Baton Pass leaves it to who comes out, and nothing else does`() {
        val state = teams(listOf(plain(charizard, "baton-pass", "teleport"), plain(RATTATA, "tackle")), listOf(plain(SNORLAX, "splash")))
            .withPlayer { it.copy(substitute = 30) }
        val passed = BattleEngine.replace(state.play("baton-pass").state, 1, Unlucky())
        assertEquals(30, passed.mine.substitute)
        assertTrue(passed.all<BattleEvent.Switched>().single().substitute)
        assertEquals(0, passed.state.player.members[0].substitute)
        val left = BattleEngine.replace(state.play("teleport").state, 1, Unlucky())
        assertEquals(0, left.mine.substitute)
        assertFalse(left.all<BattleEvent.Switched>().single().substitute)
    }

    @Test
    fun `Shed Tail costs half the HP and leaves only the Substitute to who comes out`() {
        val state = teams(listOf(plain(SNORLAX, "shed-tail"), plain(RATTATA, "tackle")), listOf(plain(GEODUDE, "splash", "pursuit")))
            .withPlayer { it.copy(stages = mapOf(Stat.ATTACK to 2), stats = it.stats.copy(speed = 500)) }
        val max = state.player.current.stats.hp
        val turn = state.play("shed-tail", "pursuit")
        assertEquals(Phase.REPLACING, turn.state.phase)
        assertEquals("shed-tail", turn.state.viewOf(me).leavingWith)
        assertEquals(max - (max + 1) / 2, turn.mine.hp)
        val out = BattleEngine.replace(turn.state, 1, Unlucky())
        assertTrue(out.mine.substitute in 1..max / 4)
        assertEquals(emptyMap(), out.mine.stages)
        // Pursuit only hits who comes out, in its own turn
        assertEquals(listOf(SubstitutePhase.HIT), (turn.events + out.events).filterIsInstance<SubstituteChanged>().map { it.phase }.drop(1))
        assertTrue(state.withPlayer { it.copy(hp = (max + 1) / 2) }.play("shed-tail").failed())
        assertTrue(state.withPlayer { it.copy(substitute = 1) }.play("shed-tail").failed())
        assertTrue(duel(plain(SNORLAX, "shed-tail")).play("shed-tail").failed())
    }

    private fun BattleState.viewOf(side: SideId) = team(side).toResponse(this, side)

    @Test
    fun `it is kept when the battle is loaded again, told to the screen and gone when it leaves`() {
        val state = duel(plain(SNORLAX, "substitute")).play("substitute").state
        assertEquals(state, Json.decodeFromString(Json.encodeToString(state)))
        assertTrue(state.viewOf(me).members.single().substitute)
        assertTrue(state.mirrored().viewOf(foe).members.single().substitute)
        assertEquals(0, state.player.current.recalled().substitute)
    }

    private fun thinker(vararg moves: String, foe: NewPokemon = plain(SNORLAX, "tackle"), difficulty: Difficulty = Difficulty.HARD) =
        teams(listOf(foe), listOf(plain(charizard, *moves), plain(RATTATA, "tackle")), BattleRules(OpponentKind.TRAINER, difficulty))

    private fun picks(state: BattleState, random: Random = Lucky()) = (BattleAi.action(state, random) as Action.UseMove).move

    @Test
    fun `a rival makes one when it is healthy and it is worth it`() {
        val quiet = plain(SNORLAX, "growl", "thunder-wave", "toxic", "tackle")
        assertEquals("substitute", picks(thinker("substitute", "ember", foe = quiet)))
        assertEquals("ember", picks(thinker("substitute", "ember")))
        assertEquals("substitute", picks(thinker("substitute", "ember").withPlayer { it.copy(seeded = true) }))
        assertEquals("ember", picks(thinker("substitute", "ember", foe = quiet).withRival { it.copy(hp = it.stats.hp / 2) }))
        assertEquals("shed-tail", picks(thinker("shed-tail", "ember", foe = plain(131, "tackle"))))
        assertEquals("ember", picks(thinker("shed-tail", "ember")))
    }

    @Test
    fun `a rival does not waste its turn on who is behind one`() {
        for (seed in 0..20) {
            val state = thinker("toxic", "ember", difficulty = Difficulty.EASY).withPlayer { it.copy(substitute = 60) }
            assertEquals("ember", picks(state, Random(seed)))
        }
        val nearly = thinker("explosion", "hyper-voice").withPlayer { it.copy(substitute = 60, hp = 5) }
        // It is the sound that finishes it
        assertEquals("hyper-voice", picks(nearly, Unlucky()))
        assertNotEquals("explosion", picks(thinker("explosion", "ember").withPlayer { it.copy(substitute = 60, hp = 5) }, Unlucky()))
    }
}
