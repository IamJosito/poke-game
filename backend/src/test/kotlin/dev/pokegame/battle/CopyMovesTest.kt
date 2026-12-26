package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.battle.BattleEvent.StagesSet
import dev.pokegame.battle.BattleEvent.StatusApplied
import dev.pokegame.captures.NewPokemon
import dev.pokegame.pokedex.Pokedex
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val PORYGON = 137

class CopyMovesTest : DuelTest() {
    private fun TurnResult.used(side: SideId = me) = all<MoveUsed>().filter { it.side == side }.map { it.move to it.called }
    private fun BattleState.pp(move: String) = player.current.moves.first { it.id == move }.pp

    // Moves that call another one

    @Test
    fun `Metronome uses any other move, which costs none of its own PP`() {
        val state = duel(plain(charizard, "metronome", "ember"))
        val turn = state.play("metronome", random = metronome("ember"))
        assertEquals(listOf("metronome" to false, "ember" to true), turn.used())
        assertEquals(1, turn.lostTo(DamageSource.MOVE).size)
        assertEquals(9, turn.state.pp("metronome"))
        assertEquals(25, turn.state.pp("ember"))
        assertEquals("metronome", turn.mine.lastMove)
        assertEquals("ember", turn.mine.lastUsed)
        assertEquals("splash", turn.state.lastMove)
        assertKept(state.player.current.pokemon, turn.mine)
    }

    @Test
    fun `Metronome never brings out the official exceptions nor a disabled move`() {
        assertTrue(METRONOME_MOVES.none { it in Pokedex.disabledMoves })
        val exceptions = listOf(
            "belch", "bestow", "copycat", "counter", "covet", "destiny-bond", "detect", "endure", "feint", "focus-punch", "life-dew",
            "metronome", "mimic", "mirror-coat", "protect", "quick-guard", "rage-fist", "raging-bull", "sleep-talk", "snore",
            "snowscape", "switcheroo", "thief", "transform", "trick", "wide-guard",
            "apple-acid", "armor-cannon", "astral-barrage", "aura-wheel", "behemoth-bash", "behemoth-blade",
            "blazing-torque", "body-press", "bouncy-bubble", "branch-poke", "breaking-swipe", "buzzy-buzz", "chatter",
            "chilling-water", "collision-course", "combat-torque", "decorate", "diamond-storm", "double-iron-bash",
            "dragon-ascent", "dragon-energy", "drum-beating", "dynamax-cannon", "electro-drift", "eternabeam",
            "false-surrender", "fiery-wrath", "fleur-cannon", "floaty-fall", "freezing-glare", "glacial-lance",
            "grav-apple", "jet-punch", "light-of-ruin", "magical-torque", "make-it-rain", "meteor-assault", "mind-blown",
            "natures-madness", "noxious-torque", "origin-pulse", "overdrive", "photon-geyser", "pika-papow",
            "population-bomb", "pounce", "precipice-blades", "pyro-ball", "raging-fury", "relic-song", "ruination",
            "secret-sword", "sizzly-slide", "snap-trap", "snarl", "spicy-extract", "spirit-break", "splishy-splash",
            "springtide-storm", "steam-eruption", "steel-beam", "strange-steam", "surging-strikes", "techno-blast",
            "tera-starstorm", "thunder-cage", "thunderous-kick", "trailblaze", "twin-beam", "v-create", "veevee-volley",
            "wicked-blow", "wicked-torque", "zippy-zap",
            "baddy-bad", "beak-blast", "comeuppance", "double-shock", "freezy-frost", "glitzy-glow", "hyper-drill",
            "hyperspace-fury", "hyperspace-hole", "me-first", "moongeist-beam", "order-up", "plasma-fists", "salt-cure",
            "sappy-seed", "shell-trap", "sparkly-swirl", "spectral-thief", "sunsteel-strike", "thousand-arrows",
            "thousand-waves",
            "baneful-bunker", "chilly-reception", "crafty-shield", "freeze-shock", "ice-burn", "kings-shield", "mat-block",
            "obstruct", "revival-blessing", "shed-tail", "silk-trap", "snatch", "spiky-shield",
            "clangorous-soul", "doodle", "fillet-away", "jungle-healing", "power-shift", "tidy-up",
            "assist", "celebrate", "instruct", "mirror-move", "nature-power",
        )
        assertTrue(METRONOME_MOVES.none { it in exceptions })
        assertEquals((Pokedex.moveIds - Pokedex.disabledMoves - exceptions.toSet()).size, METRONOME_MOVES.size)
    }

    @Test
    fun `a move of two turns that Metronome brings out goes on by itself`() {
        val state = duel(plain(charizard, "metronome"))
        // Every dig is followed by its second turn, as there is nothing to choose
        val turn = state.play("metronome", random = metronome("dig"))
        assertEquals(listOf("metronome" to false, "dig" to false), turn.used())
        assertTrue(MessageKey.DUG_UNDERGROUND in turn.told(me))
        assertEquals(1, turn.lostTo(DamageSource.MOVE).filter { it.side == foe }.size)
        assertNull(turn.mine.lock)
        assertEquals(9, turn.state.pp("metronome"))

        val rampage = duel(plain(charizard, "metronome"), plain(SNORLAX, "splash")).play("metronome", random = metronome("outrage"))
        assertEquals(listOf("metronome", "outrage", "outrage", "outrage"), rampage.used().map { it.first })
        assertTrue(rampage.mine.confusion > 0)
        val tiring = duel(plain(charizard, "metronome"), plain(SNORLAX, "splash")).play("metronome", random = metronome("mega-kick"))
        assertNull(tiring.mine.lock)
    }

    @Test
    fun `Gravity, the types and Protect stop what Metronome brings out`() {
        val heavy = duel(plain(charizard, "metronome")).copy(rooms = mapOf(Room.GRAVITY to 3))
            .withPlayer { it.copy(volatiles = setOf(Volatile.HEAVY)) }
        val stopped = heavy.play("metronome", random = metronome("splash"))
        assertTrue(Message(MessageKey.GRAVITY_STOPS, me, move = "splash") in stopped.events)
        assertEquals(listOf("metronome" to false), stopped.used())
        val grounded = duel(plain(charizard, "metronome")).play("metronome", random = metronome("thunderbolt"))
        assertTrue(MessageKey.NO_EFFECT in grounded.told(foe))
        assertTrue(grounded.mine.lastFailed)
        val guarded = duel(plain(charizard, "metronome"), plain(GEODUDE, "protect"))
            .play("metronome", "protect", metronome("ember"))
        assertTrue(MessageKey.SHIELDED in guarded.told(foe))
    }

    @Test
    fun `Metronome may leave the battle to another one, or blow up its user`() {
        val state = teams(listOf(plain(charizard, "metronome"), plain(RATTATA, "splash")), listOf(plain(GEODUDE, "splash")))
        val passed = state.play("metronome", random = metronome("baton-pass"))
        assertEquals(Phase.REPLACING, passed.state.phase)
        val out = BattleEngine.replace(passed.state, 1, Unlucky())
        assertEquals(RATTATA, out.mine.pokemon.pokemonId)
        assertEquals(emptySet(), out.mine.usedMoves)

        val rival = teams(listOf(plain(charizard, "splash")), listOf(plain(GEODUDE, "metronome"), plain(RATTATA, "splash")))
        val gone = rival.play("splash", "metronome", metronome("teleport"))
        assertEquals(RATTATA, gone.theirs.pokemon.pokemonId)
        assertEquals(emptySet(), gone.theirs.usedMoves)

        val boom = state.play("metronome", random = metronome("self-destruct"))
        assertEquals("self-destruct", boom.all<BattleEvent.Fainted>().single { it.side == me }.cause)
    }

    @Test
    fun `Copycat repeats the last move anybody has used`() {
        val state = duel(plain(charizard, "copycat", "splash"), plain(SNORLAX, "ember", "protect", "roar", "splash"))
        assertTrue(state.play("copycat").failed())
        val copied = state.play("splash", "ember").state.play("copycat")
        assertEquals(listOf("copycat" to false, "ember" to true), copied.used())
        assertEquals(1, copied.lostTo(DamageSource.MOVE).size)
        for (move in listOf("protect", "roar")) {
            val failed = state.play("splash", move).state.play("copycat")
            assertTrue(failed.failed(), move)
            assertTrue(failed.mine.lastFailed)
        }
        // Its own Copycat is the last one now, unless the other one uses something
        assertTrue(state.withRival { it.copy(lock = Lock(LockKind.RECHARGE, "hyper-beam")) }.copy(lastMove = "copycat").play("copycat").failed())
        assertTrue(state.copy(lastMove = BattleConfig.STRUGGLE).play("copycat").failed())
        assertTrue(state.copy(lastMove = "fling").play("copycat").failed())
    }

    @Test
    fun `Copycat repeats what Metronome had brought out`() {
        val state = duel(plain(charizard, "splash", "copycat"), plain(SNORLAX, "metronome", "splash"))
        val turn = state.play("splash", "metronome", metronome("ember"))
        assertEquals("ember", turn.state.lastMove)
        assertEquals("ember" to true, turn.state.play("copycat").used().last())
    }

    @Test
    fun `Sleep Talk uses another of its moves while asleep`() {
        val state = duel(plain(charizard, "sleep-talk", "ember", "dig"), plain(SNORLAX, "splash"))
        assertTrue(state.play("sleep-talk").failed())
        val asleep = state.withPlayer { it.copy(status = Status.SLEEP, statusTurns = 3) }
        val turn = asleep.play("sleep-talk")
        assertEquals(listOf("sleep-talk" to false, "ember" to true), turn.used())
        assertEquals(listOf(MessageKey.ASLEEP), turn.told(me))
        assertEquals(1, turn.lostTo(DamageSource.MOVE).size)
        assertEquals(25, turn.state.pp("ember"))
        // Also without PP
        val empty = asleep.withPlayer { user -> user.copy(moves = user.moves.map { if (it.id == "ember") it.copy(pp = 0) else it }) }
        assertEquals("ember" to true, empty.play("sleep-talk").used().last())
        // It wakes up before using it
        assertTrue(asleep.withPlayer { it.copy(statusTurns = 1) }.play("sleep-talk").failed())
    }

    @Test
    fun `Sleep Talk fails with nothing it can say`() {
        for (move in listOf("dig", "dive", "solar-beam", "sky-attack", "uproar", "focus-punch", "metronome", "copycat", "mimic", "belch")) {
            val state = duel(plain(charizard, "sleep-talk", move))
                .withPlayer { it.copy(status = Status.SLEEP, statusTurns = 3) }
            assertTrue(state.play("sleep-talk").failed(), move)
        }
        val resting = duel(plain(charizard, "sleep-talk", "rest"), plain(SNORLAX, "splash"))
            .withPlayer { it.copy(status = Status.SLEEP, statusTurns = 3, hp = 5) }.play("sleep-talk")
        assertTrue(resting.failed())
        assertEquals(5, resting.mine.hp)
    }

    @Test
    fun `a Counter that Sleep Talk brings out was not waiting for the hit, so it fails`() {
        val turn = duel(plain(charizard, "sleep-talk", "counter"), plain(SNORLAX, "quick-attack"))
            .withPlayer { it.copy(status = Status.SLEEP, statusTurns = 3) }.play("sleep-talk", "quick-attack")
        assertEquals("counter" to true, turn.used().last())
        assertTrue(turn.failed())
    }

    @Test
    fun `Encore does not repeat them, and Taunt and Disable stop them`() {
        val state = duel(plain(charizard, "metronome", "tackle"), plain(GEODUDE, "encore", "disable", "taunt", "splash"))
            .play("metronome", random = metronome("ember")).state
        assertTrue(state.play("tackle", "splash").state.withPlayer { it.copy(lastMove = "metronome") }.play("tackle", "taunt")
            .state.blockOf(me, "metronome")?.reason == BlockReason.TAUNTED)
        val encored = state.copy(rival = state.rival).withPlayer { it.copy(lock = Lock(LockKind.RECHARGE, "x")) }
        assertTrue(encored.play("tackle", "encore").failed(foe))
        assertEquals("metronome", encored.play("tackle", "disable").mine.disabled?.move)
    }

    // Types

    @Test
    fun `Conversion takes the type of its first move, unless it has it already`() {
        val state = duel(plain(charizard, "splash", "conversion", "surf"))
        val turn = state.play("conversion")
        assertEquals(listOf("normal"), turn.mine.types)
        assertTrue(Message(MessageKey.TYPE_CHANGED, me, pokemonType = "normal") in turn.events)
        assertTrue(turn.state.play("conversion").failed())
        assertTrue(duel(plain(charizard, "ember", "conversion")).play("conversion").failed())
        assertKept(state.player.current.pokemon, turn.mine)
    }

    @Test
    fun `Conversion 2 takes a type that resists the last move of the other one`() {
        val state = duel(plain(PORYGON, "conversion-2", "splash"), plain(SNORLAX, "ember", "splash", "protect"))
        assertTrue(state.play("conversion-2").failed())
        val burned = state.play("splash", "ember").state
        val types = (0..5).map { burned.play("conversion-2", random = Always(it)).mine.types.single() }.toSet()
        assertEquals(setOf("fire", "water", "rock", "dragon"), types)
        val struggled = state.withRival { it.copy(lastUsed = BattleConfig.STRUGGLE) }.play("conversion-2", random = Lucky())
        assertTrue(struggled.mine.types.single() in setOf("rock", "ghost", "steel"))
        assertFalse(burned.play("conversion-2", "protect").failed())
        assertKept(state.player.current.pokemon, burned.play("conversion-2").mine)
    }

    @Test
    fun `Reflect Type copies the types of the one in front, also those it has now`() {
        val state = duel(plain(charizard, "reflect-type"), plain(GEODUDE, "splash", "protect"))
        val turn = state.play("reflect-type")
        assertEquals(listOf("rock", "ground"), turn.mine.types)
        assertEquals(listOf(MessageKey.TYPE_COPIED), turn.told(me))
        assertEquals(listOf("water"), state.withRival { it.copy(typeOverride = listOf("water")) }.play("reflect-type").mine.types)
        assertEquals(listOf("fire", "flying"), state.play("reflect-type", "protect").mine.types)
        assertKept(state.player.current.pokemon, turn.mine)
    }

    // Stats

    private val mine = mapOf(Stat.ATTACK to 1, Stat.DEFENSE to -2, Stat.SPEED to 3)
    private val theirs = mapOf(Stat.ATTACK to -1, Stat.SPECIAL_ATTACK to 2, Stat.SPECIAL_DEFENSE to 4, Stat.EVASION to 1)

    private fun staged(move: String) = duel(plain(charizard, move), plain(GEODUDE, "splash", "protect"))
        .withPlayer { it.copy(stages = mine) }.withRival { it.copy(stages = theirs) }

    @Test
    fun `Psych Up copies all the stages, and what makes critical hits more likely`() {
        val state = staged("psych-up").withRival { it.copy(focused = true, laserTurns = 2) }
        val turn = state.play("psych-up", "protect")
        assertEquals(theirs, turn.mine.stages)
        assertEquals(theirs, turn.theirs.stages)
        assertTrue(turn.mine.focused)
        assertEquals(1, turn.mine.laserTurns)
        assertEquals(StagesSet(me, theirs), turn.all<StagesSet>().single())
        assertEquals(listOf(MessageKey.STATS_COPIED), turn.told(me))
        assertFalse(staged("psych-up").withPlayer { it.copy(focused = true) }.play("psych-up").mine.focused)
        assertKept(state.player.current.pokemon, turn.mine)
    }

    @Test
    fun `Guard Swap and Power Swap change over the defenses and the attacks`() {
        val guard = staged("guard-swap").play("guard-swap")
        assertEquals(mapOf(Stat.ATTACK to 1, Stat.SPEED to 3, Stat.SPECIAL_DEFENSE to 4), guard.mine.stages)
        assertEquals(
            mapOf(Stat.ATTACK to -1, Stat.SPECIAL_ATTACK to 2, Stat.EVASION to 1, Stat.DEFENSE to -2), guard.theirs.stages,
        )
        assertEquals(listOf(me, foe), guard.all<StagesSet>().map { it.side })
        val power = staged("power-swap").play("power-swap")
        assertEquals(
            mapOf(Stat.ATTACK to -1, Stat.SPECIAL_ATTACK to 2, Stat.DEFENSE to -2, Stat.SPEED to 3), power.mine.stages,
        )
        assertEquals(mapOf(Stat.ATTACK to 1, Stat.SPECIAL_DEFENSE to 4, Stat.EVASION to 1), power.theirs.stages)
        for (move in listOf("guard-swap", "power-swap")) assertEquals(mine, staged(move).play(move, "protect").mine.stages)
        assertKept(staged("guard-swap").player.current.pokemon, guard.mine)
        assertEquals(StagesSet(foe, mine), StagesSet(me, mine).mirrored())
    }

    // Ability and moves

    @Test
    fun `Role Play copies the ability, which goes off, until its user leaves`() {
        val state = duel(plain(charizard, "role-play"), able("intimidate", GEODUDE, "splash", "tackle"))
        val turn = state.play("role-play")
        assertEquals("intimidate", turn.mine.ability)
        assertTrue(Message(MessageKey.ABILITY_COPIED, me, ability = "intimidate") in turn.events)
        assertEquals(-1, turn.theirs.stage(Stat.ATTACK))
        assertTrue(turn.state.play("role-play").failed())
        assertKept(state.player.current.pokemon, turn.mine)
    }

    @Test
    fun `Role Play fails with what cannot be copied, and changes what lived off the old one`() {
        for (ability in listOf("trace", "imposter", "neutralizing-gas")) {
            val state = duel(plain(charizard, "role-play")).withRival { it.copy(abilityOverride = ability) }
            assertTrue(state.play("role-play").failed(), ability)
        }
        val awake = duel(plain(charizard, "role-play"), able("limber", GEODUDE, "splash"))
            .withPlayer { it.copy(status = Status.PARALYSIS) }.play("role-play")
        assertNull(awake.mine.status)
        val rainy = duel(able("primordial-sea", charizard, "role-play"), able("sturdy", GEODUDE, "splash"))
        assertEquals(Weather.HEAVY_RAIN, rainy.weather?.id)
        assertNull(rainy.play("role-play").state.weather)
    }

    @Test
    fun `Mimic takes the last move of the other one, with all its PP, until its user leaves`() {
        val state = teams(
            listOf(plain(charizard, "tackle", "mimic"), plain(RATTATA, "splash")), listOf(plain(SNORLAX, "surf", "splash")),
        )
        assertTrue(state.play("mimic").failed())
        val turn = state.play("tackle", "surf").state.play("mimic")
        assertEquals(listOf(BattleMove("tackle", 34, 35), BattleMove("surf", 15, 15)), turn.mine.moves)
        assertTrue(Message(MessageKey.MIMICKED, me, move = "surf") in turn.events)
        assertEquals(1, turn.state.play("surf").lostTo(DamageSource.MOVE).size)
        assertKept(state.player.current.pokemon, turn.mine)
        val left = BattleEngine.playTurn(turn.state, Action.Switch(1), Action.UseMove("splash"), Unlucky()).state
        assertEquals(listOf(BattleMove("tackle", 34, 35), BattleMove("mimic", 9, 10)), left.player.members[0].moves)
    }

    @Test
    fun `Mimic fails with a move it knows, one that cannot be learnt, or once transformed`() {
        val state = duel(plain(charizard, "tackle", "mimic"), plain(SNORLAX, "tackle", "metronome", "copycat", "protect", "splash"))
        for (move in listOf("tackle", "metronome", "copycat", "sleep-talk", "mimic", "belch", "transform", BattleConfig.STRUGGLE)) {
            assertTrue(state.withRival { it.copy(lastMove = move) }.play("mimic").failed(), move)
        }
        val other = state.withRival { it.copy(lastMove = "surf") }
        val into = Transformation(SNORLAX, false, NO_ABILITY, state.player.current.moves, state.player.current.stats)
        assertTrue(other.withPlayer { it.copy(transformed = into) }.play("mimic").failed())
        assertNull(other.withRival { it.copy(moves = listOf(BattleMove("protect", 9, 10))) }.play("mimic", "protect").mine.mimicked)
    }

    @Test
    fun `one that mimics and then transforms gets back what it had`() {
        val state = duel(plain(charizard, "mimic", "splash"), plain(SNORLAX, "transform", "tackle"))
            .withRival { it.copy(lastMove = "surf") }.play("mimic", "tackle").state
        val transformed = state.withPlayer {
            it.copy(moves = listOf(BattleMove("transform", 9, 10), it.moves[1]))
        }.play("transform", "tackle")
        assertEquals(listOf("transform", "tackle"), transformed.mine.moves.map { it.id })
        assertEquals(listOf("mimic", "splash"), transformed.mine.recalled().moves.map { it.id })
    }

    @Test
    fun `Transform also copies the focus`() {
        val state = duel(plain(charizard, "transform"), plain(SNORLAX, "splash")).withRival { it.copy(focused = true, laserTurns = 2) }
        val turn = state.play("transform")
        assertTrue(turn.mine.focused)
        assertEquals(1, turn.mine.laserTurns)
    }

    @Test
    fun `a friend is told what is seen, and never the moves or the PP of the other one`() {
        val state = teams(
            listOf(plain(charizard, "mimic", "splash")), listOf(plain(SNORLAX, "surf", "growl")), versusRules(false),
        ).withRival { it.copy(lastMove = "surf") }
        val turn = BattleEngine.playVersus(
            state, mapOf(me to Action.UseMove("mimic"), foe to Action.UseMove("growl")), Unlucky(),
        )
        assertTrue(turn.state.viewFor(foe).rival.members[0].moves.isEmpty())
        assertTrue(Message(MessageKey.MIMICKED, foe, move = "surf") in turn.events.viewFor(foe))
        assertEquals(listOf("surf", "splash"), turn.state.viewFor(me).player.members[0].moves.map { it.id })
    }

    // The rival

    private fun thinker(vararg moves: String, difficulty: Difficulty = Difficulty.HARD) = teams(
        listOf(plain(GEODUDE, "tackle"), plain(RATTATA, "tackle")),
        listOf(plain(PORYGON, *moves), plain(PORYGON, *moves)),
        BattleRules(OpponentKind.TRAINER, difficulty),
    )

    private fun picks(state: BattleState, random: Random = Lucky()) = (BattleAi.action(state, random) as Action.UseMove).move

    @Test
    fun `a rival does not copy what is not worth it`() {
        val useless = listOf("copycat", "conversion-2", "guard-swap", "power-swap", "psych-up", "mimic", "role-play", "sleep-talk")
        for (move in useless) repeat(20) {
            assertEquals("pound", picks(thinker(move, "pound", difficulty = Difficulty.EASY), Random(it)), move)
        }
        val same = thinker("pound", "reflect-type", "conversion", difficulty = Difficulty.EASY)
            .withPlayer { it.copy(typeOverride = listOf("normal")) }
        repeat(20) { assertEquals("pound", picks(same, Random(it))) }
    }

    @Test
    fun `a rival that thinks copies when it wins something, and talks in its sleep`() {
        fun raised(vararg stats: Stat): (Combatant) -> Combatant = { user -> user.copy(stages = stats.associateWith { 2 }) }
        assertEquals("power-swap", picks(thinker("power-swap", "pound").withPlayer(raised(Stat.ATTACK))))
        assertEquals("guard-swap", picks(thinker("guard-swap", "pound").withPlayer(raised(Stat.DEFENSE))))
        assertEquals("psych-up", picks(thinker("psych-up", "pound").withPlayer(raised(Stat.SPEED))))
        assertEquals("role-play", picks(thinker("role-play", "pound").withPlayer { it.copy(abilityOverride = "static") }.read()))
        val fought = thinker("reflect-type", "pound").withPlayer { it.copy(typeOverride = listOf("fighting", "steel")) }
        assertEquals("pound", picks(fought))
        val seen: (Combatant) -> Combatant = { it.copy(lastMove = "surf", lastUsed = "surf") }
        assertEquals("mimic", picks(thinker("mimic", "pound").withPlayer(seen)))
        assertEquals("copycat", picks(thinker("copycat", "pound").copy(lastMove = "surf")))
        assertEquals("metronome", picks(thinker("metronome", "pound").withPlayer { it.copy(typeOverride = listOf("ghost")) }))
        assertEquals("pound", picks(thinker("metronome", "pound")))
        val asleep = thinker("pound", "sleep-talk").withRival { it.copy(status = Status.SLEEP, statusTurns = 3) }
        assertEquals("sleep-talk", picks(asleep, Unlucky()))
        assertEquals("pound", picks(asleep.withRival { it.copy(statusTurns = 1) }, Unlucky()))
    }

    @Test
    fun `whole battles with all these moves always end, and leave the copies as they were`() {
        val pool = (SELF_MOVES + COPY_MOVES + CALLING_MOVES + PARRYING_MOVES).toList() + listOf(
            "stockpile", "spit-up", "final-gambit", "fissure", "sheer-cold", "endeavor", "flail", "heal-pulse", "gravity",
            "baton-pass", "transform", "worry-seed", "roar", "tackle", "surf", "dig", "outrage", "hyper-beam", "encore", "taunt",
        )
        val abilities = listOf("insomnia", "sturdy", "neutralizing-gas", "static", "intimidate", "clear-body", "trace")
        val species = listOf(RATTATA, GEODUDE, charizard, BULBASAUR, GASTLY, SNORLAX, 131)
        fun team(random: Random): List<NewPokemon> = List(4) {
            able(abilities.random(random), species.random(random), *pool.shuffled(random).take(4).toTypedArray())
        }
        repeat(150) { seed ->
            val random = Random(seed)
            val (mine, theirs) = team(random) to team(random)
            var state = BattleEngine.start(mine, theirs, versusRules(false), random).state
            var steps = 0
            while (state.phase != Phase.ENDED && steps++ < 2000) {
                val actions = state.awaiting.associateWith { state.randomAction(it, random) }
                assertTrue(actions.all { (side, action) -> BattleEngine.allows(state, side, action) })
                state = BattleEngine.playVersus(state, actions, random).state
            }
            assertEquals(Phase.ENDED, state.phase, "seed $seed")
            mine.zip(state.player.members).forEach { (before, after) -> assertKept(before, after) }
            theirs.zip(state.rival.members).forEach { (before, after) -> assertKept(before, after) }

            var story = teams(mine, theirs, BattleRules(OpponentKind.TRAINER, Difficulty.entries[seed % 5], givesExperience = false))
            steps = 0
            while (story.phase != Phase.ENDED && steps++ < 2000) {
                story = if (story.phase == Phase.REPLACING) {
                    BattleEngine.replace(story, story.choices(me).random(random), random).state
                } else {
                    val own = story.usableMoves(me).randomOrNull(random)?.id ?: BattleConfig.STRUGGLE
                    BattleEngine.playTurn(story, Action.UseMove(own), BattleAi.action(story, random), random).state
                }
            }
            assertEquals(Phase.ENDED, story.phase, "seed $seed")
            mine.zip(story.player.members).forEach { (before, after) -> assertKept(before, after) }
        }
    }

    @Test
    fun `Conversion 2 looks at the type the last move was used with`() {
        fun converted(change: (BattleState) -> BattleState): String =
            change(duel(plain(GEODUDE, "conversion-2"), plain(charizard, "tackle"))).play("conversion-2", "tackle", Always(0)).mine.types.single()
        // The first one in the chart that resists Normal, and then Electric
        val usual = converted { it }
        assertTrue(effectiveness("normal", listOf(usual)) < 1)
        val charged = converted { it.copy(ionized = true) }
        assertTrue(effectiveness("electric", listOf(charged)) < 1)
        assertTrue(effectiveness("normal", listOf(charged)) >= 1)
        // A battle saved before it was kept has the usual one
        val old = duel(plain(charizard, "conversion-2"), plain(SNORLAX, "splash")).withRival { it.copy(lastUsed = "tackle") }
        assertTrue(effectiveness("normal", old.play("conversion-2", random = Always(0)).mine.types) < 1)
    }
}
