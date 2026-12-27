package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Ability
import dev.pokegame.battle.BattleEvent.Heal
import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.battle.BattleEvent.StatusActive
import dev.pokegame.captures.NewPokemon
import dev.pokegame.pokedex.Pokedex
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** It always hits, and nothing that only may happen does */
private const val SURE = 50

/** The abilities of generations 3 to 5 that change neither the form nor the looks of who has them */
class LaterAbilitiesTest : DuelTest() {
    private fun NewPokemon.holding(item: String?) = copy(heldItem = item)

    private fun TurnResult.abilities(side: SideId? = null) =
        all<Ability>().filter { side == null || it.side == side }.map { it.ability }

    private fun TurnResult.lost(side: SideId, source: DamageSource = DamageSource.MOVE) =
        lostTo(source).filter { it.side == side }.sumOf { it.amount }

    private fun BattleState.sure(player: String, rival: String = "splash") = play(player, rival, Always(SURE))

    /** With HP to spare, so that no hit is cut short */
    private fun BattleState.tough() = withRival { it.copy(hp = 999, stats = it.stats.copy(hp = 999)) }
        .withPlayer { it.copy(hp = 999, stats = it.stats.copy(hp = 999)) }

    private fun entering(player: NewPokemon, rival: NewPokemon = plain(GEODUDE, "splash")) =
        BattleEngine.start(listOf(player), listOf(rival), TRAINER, Unlucky())

    /** What [move] of a Charizard with [own] takes from a Snorlax with [other] */
    private fun dealt(move: String, own: String = NO_ABILITY, other: String = NO_ABILITY, change: (BattleState) -> BattleState = { it }) =
        change(duel(able(own, charizard, move), able(other, SNORLAX, "splash")).tough()).sure(move).lost(foe)

    private fun assertTimes(times: Double, usual: Int, now: Int, what: String = "") =
        assertTrue(usual > 0 && now in (usual * times).toInt() - 3..(usual * times).toInt() + 3, "$what $usual $now")

    private fun NewPokemon.against(other: NewPokemon) = duel(this, other)

    @Test
    fun `the 38 are registered, and those that need a partner do nothing by themselves`() {
        // Those that only have Pokémon of generations 3 to 5
        val first = Pokedex.species.filter { it.id <= 251 }.flatMap { species -> species.abilities.map { it.id } }.toSet()
        val later = Pokedex.species.flatMap { species -> species.abilities.map { it.id } }.toSet() - first
        assertEquals(38, later.size)
        assertEquals(emptySet(), later - ABILITIES.keys)
        assertEquals(emptySet(), later intersect WITHOUT_EFFECT)
        fun of(ability: String) = duel(able(ability, SNORLAX, "body-slam"), able(ability, GEODUDE, "tackle")).play("body-slam", "tackle")
        assertEquals(of(NO_ABILITY).events, of("minus").events)
        assertEquals(1, duel(able("minus", SNORLAX, "gear-up")).play("gear-up").mine.stage(Stat.ATTACK))
    }

    // As it comes out

    @Test
    fun `Air Lock takes away what the weather does, as Cloud Nine does`() {
        val rainy = { state: BattleState -> state.copy(weather = WeatherState(Weather.RAIN, 4)) }
        assertEquals(listOf("air-lock"), entering(able("air-lock", SNORLAX, "splash")).abilities())
        val locked = rainy(duel(able("air-lock", SNORLAX, "splash")))
        assertNull(locked.conditions().weather)
        assertEquals(Weather.RAIN, locked.weather?.id)
        assertEquals(Weather.RAIN, rainy(duel(able("air-lock", SNORLAX, "splash"))).withPlayer { it.copy(abilityGone = true) }.conditions().weather)
        assertEquals(dealt("surf"), dealt("surf", other = "air-lock", change = rainy))
        assertTimes(1.5, dealt("surf"), dealt("surf", change = rainy))
    }

    @Test
    fun `Teravolt and Turboblaze are told as they come out, and go through what a Mold Breaker does`() {
        for ((ability, told) in listOf("teravolt" to MessageKey.BURSTING_AURA, "turboblaze" to MessageKey.BLAZING_AURA)) {
            val out = entering(able(ability, SNORLAX, "splash"))
            assertEquals(listOf(Ability(me, SNORLAX, ability), Message(told, me)), out.events)
            fun shock(own: String) = duel(able(own, charizard, "thunderbolt"), able("motor-drive", SNORLAX, "splash")).sure("thunderbolt")
            assertTrue(shock(ability).lost(foe) > 0)
            assertEquals(0, shock(NO_ABILITY).lost(foe))
            val gone = duel(able(ability, charizard, "thunderbolt"), able("motor-drive", SNORLAX, "splash")).withPlayer { it.copy(abilityGone = true) }
            assertEquals(0, gone.sure("thunderbolt").lost(foe))
        }
    }

    @Test
    fun `Snow Warning brings snow, but not over the one there is nor an extreme weather`() {
        val out = entering(able("snow-warning", SNORLAX, "splash"))
        assertEquals(listOf("snow-warning"), out.abilities())
        assertEquals(WeatherState(Weather.SNOW, 5), out.state.weather)
        assertEquals(8, entering(able("snow-warning", SNORLAX, "splash").holding("icy-rock")).state.weather?.turns)
        assertEquals(1, entering(able("snow-warning", SNORLAX, "splash"), able("snow-warning", GEODUDE, "splash")).abilities().size)
        val sunny = entering(able("snow-warning", GEODUDE, "splash"), able("desolate-land", charizard, "splash"))
        assertEquals(Weather.EXTREME_SUN, sunny.state.weather?.id)
    }

    @Test
    fun `Slow Start halves the Attack and the Speed for five turns, and not the Special Attack`() {
        val out = entering(able("slow-start", charizard, "strength"))
        assertEquals(listOf(Ability(me, charizard, "slow-start"), Message(MessageKey.SLOW_START, me)), out.events)
        assertEquals(duel(plain(charizard, "strength")).player.current.speed() / 2, out.state.player.current.speed())
        assertTimes(0.5, dealt("strength"), dealt("strength", "slow-start"))
        for (move in listOf("swift", "body-press", "seismic-toss")) assertEquals(dealt(move), dealt(move, "slow-start"), move)

        var state = duel(able("slow-start", charizard, "splash"))
        repeat(4) {
            val turn = state.play("splash")
            assertTrue(turn.mine.slowed)
            assertFalse(MessageKey.SLOW_START_ENDED in turn.told(me))
            state = turn.state
        }
        val last = state.play("splash")
        assertTrue(MessageKey.SLOW_START_ENDED in last.told(me))
        // Its end has no banner
        assertEquals(emptyList(), last.abilities())
        assertFalse(last.mine.slowed)
        assertFalse(MessageKey.SLOW_START_ENDED in last.state.play("splash").told(me))
    }

    @Test
    fun `Slow Start does not count the turn it comes out in, and begins again each time and after the gas`() {
        val state = teams(listOf(plain(charizard, "splash"), able("slow-start", SNORLAX, "splash")), listOf(plain(GEODUDE, "splash")))
        val out = BattleEngine.playTurn(state, Action.Switch(1), Action.UseMove("splash"), Unlucky())
        assertEquals(5, out.mine.slowTurns)
        val gone = BattleEngine.playTurn(out.state.play("splash").state, Action.Switch(0), Action.UseMove("splash"), Unlucky()).state
        assertEquals(5, BattleEngine.playTurn(gone, Action.Switch(1), Action.UseMove("splash"), Unlucky()).mine.slowTurns)

        val gassed = teams(listOf(able("slow-start", SNORLAX, "splash")), listOf(able("neutralizing-gas", GEODUDE, "splash"), plain(RATTATA, "splash")))
        assertFalse(gassed.player.current.slowed)
        val free = BattleEngine.playTurn(gassed, Action.UseMove("splash"), Action.Switch(1), Unlucky())
        assertEquals(listOf("slow-start"), free.abilities(me))
        val lost = duel(able("slow-start", SNORLAX, "splash"), plain(GEODUDE, "gastro-acid")).sure("splash", "gastro-acid")
        assertEquals(0, lost.mine.slowTurns)
    }

    // Losing turns

    @Test
    fun `Truant acts one turn and loafs around the next one`() {
        val first = duel(able("truant", SNORLAX, "tackle")).tough().sure("tackle")
        assertTrue(first.lost(foe) > 0)
        assertEquals(emptyList(), first.abilities())
        val second = first.state.sure("tackle")
        assertEquals(listOf(Ability(me, SNORLAX, "truant"), Message(MessageKey.LOAFING, me)), second.events.take(2))
        assertEquals(0, second.lost(foe))
        assertEquals(first.mine.moves, second.mine.moves)
        assertTrue(second.state.sure("tackle").lost(foe) > 0)
        // Without it working nothing stops it
        val gone = first.state.withPlayer { it.copy(abilityGone = true) }.sure("tackle")
        assertTrue(gone.lost(foe) > 0)
    }

    @Test
    fun `the turn of recharging is the one a Truant rests in, and one asleep keeps the turn it had`() {
        val beam = duel(able("truant", SNORLAX, "hyper-beam", "tackle")).tough()
        // The player goes on by itself with the turn it has to recharge in
        val turns = BattleEngine.playTurn(beam, Action.UseMove("hyper-beam"), Action.UseMove("splash"), Always(SURE)) { Action.UseMove("splash") }
        assertTrue(MessageKey.RECHARGING in turns.told(me))
        assertFalse(MessageKey.LOAFING in turns.told(me))
        assertTrue(turns.state.sure("tackle").lost(foe) > 0)

        fun asleep(marks: Set<Volatile>) = duel(able("truant", SNORLAX, "tackle"))
            .withPlayer { it.copy(status = Status.SLEEP, statusTurns = 3, volatiles = marks) }.sure("tackle").mine.volatiles
        assertEquals(emptySet(), asleep(emptySet()))
        assertEquals(setOf(Volatile.LOAFING), asleep(setOf(Volatile.LOAFING)))
    }

    @Test
    fun `loafing around interrupts a move of two turns, and does not let the confusion hurt it`() {
        val beam = BattleEngine.playTurn(
            duel(able("truant", SNORLAX, "solar-beam")).tough(), Action.UseMove("solar-beam"), Action.UseMove("splash"), Always(SURE),
        ) { Action.UseMove("splash") }
        assertTrue(MessageKey.LOAFING in beam.told(me))
        assertEquals(0, beam.lost(foe))
        assertNull(beam.mine.lock)
        val confused = duel(able("truant", SNORLAX, "tackle"))
            .withPlayer { it.copy(confusion = 3, volatiles = setOf(Volatile.LOAFING)) }.play("tackle", random = Lucky())
        assertEquals(3, confused.mine.confusion)
        assertEquals(0, confused.lost(me, DamageSource.CONFUSION))
        // Failing to move still counts as moving
        val paralyzed = duel(able("truant", SNORLAX, "tackle")).withPlayer { it.copy(status = Status.PARALYSIS) }.play("tackle", random = Lucky())
        assertTrue(Volatile.LOAFING in paralyzed.mine.volatiles)
    }

    @Test
    fun `a Truant that leaves and comes back starts again by acting`() {
        val state = teams(listOf(able("truant", SNORLAX, "tackle"), plain(RATTATA, "splash")), listOf(plain(GEODUDE, "splash"))).tough()
        val tired = state.sure("tackle").state
        val left = BattleEngine.playTurn(tired, Action.Switch(1), Action.UseMove("splash"), Unlucky()).state
        val back = BattleEngine.playTurn(left, Action.Switch(0), Action.UseMove("splash"), Unlucky()).state
        assertTrue(back.sure("tackle").lost(foe) > 0)
    }

    @Test
    fun `a Truant given by a move makes who has already moved rest, and it cannot be taken away by most moves`() {
        // Charizard is faster, so the other one still has its turn
        val yet = duel(plain(charizard, "entrainment", "splash"), plain(SNORLAX, "tackle")).withPlayer { it.copy(abilityOverride = "truant") }
        val before = yet.sure("entrainment", "tackle")
        assertTrue(before.lost(me) > 0)
        assertTrue(MessageKey.LOAFING in before.state.sure("splash", "tackle").told(foe))
        val slow = duel(plain(GEODUDE, "entrainment"), plain(charizard, "tackle")).withPlayer { it.copy(abilityOverride = "truant") }
        val after = slow.sure("entrainment", "tackle")
        assertEquals("truant", after.theirs.ability)
        assertTrue(Volatile.LOAFING in after.theirs.volatiles)

        for (move in listOf("worry-seed", "simple-beam", "entrainment")) {
            val tried = duel(able("blaze", charizard, move), able("truant", SNORLAX, "splash")).sure(move)
            assertTrue(tried.failed(), move)
            assertEquals("truant", tried.theirs.ability, move)
        }
        assertEquals(NO_ABILITY, duel(plain(charizard, "gastro-acid"), able("truant", SNORLAX, "splash")).sure("gastro-acid").theirs.ability)
        assertEquals("truant", duel(able("blaze", charizard, "skill-swap"), able("truant", SNORLAX, "splash")).sure("skill-swap").mine.ability)
    }

    @Test
    fun `Stall goes last among those of its priority, also in a Trick Room, but not with a Quick Claw`() {
        fun first(state: BattleState, move: String = "tackle", random: Random = Always(SURE)) =
            state.play(move, "tackle", random).all<MoveUsed>().first().side
        val stalling = duel(able("stall", charizard, "tackle", "quick-attack"), plain(GEODUDE, "tackle")).tough()
        assertEquals(foe, first(stalling))
        assertEquals(me, first(stalling.withPlayer { it.copy(abilityGone = true) }))
        assertEquals(me, first(stalling, "quick-attack"))
        assertEquals(foe, first(stalling.copy(rooms = mapOf(Room.TRICK_ROOM to 3))))
        val slow = duel(able("stall", GEODUDE, "tackle"), plain(charizard, "tackle")).tough().copy(rooms = mapOf(Room.TRICK_ROOM to 3))
        assertEquals(foe, first(slow))
        val clawed = stalling.withPlayer { it.copy(heldItem = "quick-claw") }
        assertEquals(me, first(clawed, random = Lucky()))
        // Two of them go by their speed
        assertEquals(me, first(duel(able("stall", charizard, "tackle"), able("stall", GEODUDE, "tackle")).tough()))
        // It gives itself away by going later than it should, and what it holds is not to blame
        assertTrue("stall" in stalling.sure("tackle", "tackle").mine.seenAbilities)
        val slowed = duel(able("stall", GEODUDE, "tackle"), plain(charizard, "tackle")).sure("tackle", "tackle")
        assertFalse("stall" in slowed.mine.seenAbilities)
    }

    // The damage

    @Test
    fun `Pure Power doubles the Attack, and not what a Body Press hits with`() {
        assertTimes(2.0, dealt("strength"), dealt("strength", "pure-power"))
        for (move in listOf("swift", "body-press", "seismic-toss")) assertEquals(dealt(move), dealt(move, "pure-power"), move)
        assertEquals(dealt("strength", "huge-power"), dealt("strength", "pure-power"))
    }

    @Test
    fun `Toxic Boost and Flare Boost need their own status, and strengthen only one kind of attack`() {
        fun with(status: Status?) = { state: BattleState -> state.withPlayer { it.copy(status = status) } }
        for (poison in listOf(Status.POISON, Status.BAD_POISON)) {
            assertTimes(1.5, dealt("strength"), dealt("strength", "toxic-boost", change = with(poison)))
            assertEquals(dealt("swift"), dealt("swift", "toxic-boost", change = with(poison)))
            assertEquals(dealt("swift"), dealt("swift", "flare-boost", change = with(poison)))
        }
        assertEquals(dealt("strength"), dealt("strength", "toxic-boost"))
        assertTimes(1.5, dealt("swift"), dealt("swift", "flare-boost", change = with(Status.BURN)))
        assertEquals(dealt("swift"), dealt("swift", "flare-boost"))
        // The burn still halves its physical attacks
        assertTimes(0.5, dealt("strength"), dealt("strength", "flare-boost", change = with(Status.BURN)))
    }

    @Test
    fun `Sharpness only strengthens what cuts, and Defeatist weakens everything from half its HP`() {
        for (move in listOf("slash", "air-slash", "leaf-blade", "x-scissor")) assertTimes(1.5, dealt(move), dealt(move, "sharpness"), move)
        for (move in listOf("strength", "swift", "wing-attack")) assertEquals(dealt(move), dealt(move, "sharpness"), move)

        fun at(hp: Int) = { state: BattleState -> state.withPlayer { it.copy(hp = hp, stats = it.stats.copy(hp = 100)) } }
        for (move in listOf("strength", "swift")) {
            assertTimes(0.5, dealt(move, change = at(50)), dealt(move, "defeatist", change = at(50)), move)
            assertEquals(dealt(move), dealt(move, "defeatist", change = at(51)), move)
        }
        assertEquals(dealt("seismic-toss"), dealt("seismic-toss", "defeatist", change = at(10)))
    }

    @Test
    fun `Solid Rock softens the super effective hits, and Heatproof those of Fire and the burn`() {
        fun surf(ability: String, own: String = NO_ABILITY) =
            duel(able(own, charizard, "surf"), able(ability, GEODUDE, "splash")).tough().sure("surf").lost(foe)
        assertTimes(0.75, surf(NO_ABILITY), surf("solid-rock"))
        assertEquals(surf(NO_ABILITY), surf("solid-rock", "mold-breaker"))
        assertEquals(dealt("surf"), dealt("surf", other = "solid-rock"))

        assertTimes(0.5, dealt("ember"), dealt("ember", other = "heatproof"))
        assertEquals(dealt("surf"), dealt("surf", other = "heatproof"))
        assertEquals(dealt("ember", "turboblaze"), dealt("ember", "turboblaze", "heatproof"))
        fun burnt(ability: String) = duel(able(ability, SNORLAX, "splash")).withPlayer { it.copy(status = Status.BURN) }.play("splash")
        val max = burnt("heatproof").mine.stats.hp
        assertEquals(max / 32, burnt("heatproof").lost(me, DamageSource.BURN))
        assertEquals(max / 16, burnt(NO_ABILITY).lost(me, DamageSource.BURN))
        assertTrue("heatproof" in burnt("heatproof").mine.seenAbilities)
    }

    @Test
    fun `Heavy Metal doubles the weight, unless a Mold Breaker looks at it`() {
        val heavy = duel(able("heavy-metal", PIKACHU, "splash")).player.current
        val weight = Pokedex.species(PIKACHU).weight
        assertEquals(weight * 2, heavy.weightFor(duel(plain(charizard, "splash")).player.current))
        assertEquals(weight, heavy.weightFor(duel(able("teravolt", charizard, "splash")).player.current))
        assertEquals(weight, heavy.copy(abilityGone = true).weightFor(duel(plain(charizard, "splash")).player.current))
    }

    @Test
    fun `Victory Star makes its moves more accurate, but not those that knock out at once`() {
        fun chance(move: String, own: String) = duel(able(own, charizard, move)).run { hitChance(Pokedex.move(move), player.current, rival.current) }
        assertEquals(80 * 4506 / 4096, chance("hydro-pump", "victory-star"))
        assertEquals(80, chance("hydro-pump", NO_ABILITY))
        assertNull(chance("swift", "victory-star"))
        assertEquals(chance("fissure", NO_ABILITY), chance("fissure", "victory-star"))
    }

    @Test
    fun `Slush Rush doubles the Speed in the snow and in the hail alone`() {
        val rushing = duel(able("slush-rush", SNORLAX, "splash")).player.current
        for (weather in listOf(Weather.SNOW, Weather.HAIL)) assertEquals(2 * rushing.speed(), rushing.speed(Conditions(weather)))
        for (weather in listOf(Weather.RAIN, Weather.SANDSTORM, null)) assertEquals(rushing.speed(), rushing.speed(Conditions(weather)))
        assertEquals(rushing.speed(), rushing.copy(abilityGone = true).speed(Conditions(Weather.SNOW)))
    }

    // Taking the moves in

    @Test
    fun `Storm Drain, Motor Drive and Wind Rider feed on what they take, statuses included`() {
        val cases = listOf(
            Triple("storm-drain", Stat.SPECIAL_ATTACK, listOf("surf", "water-gun")),
            Triple("motor-drive", Stat.SPEED, listOf("thunderbolt", "thunder-wave")),
            Triple("wind-rider", Stat.ATTACK, listOf("gust", "whirlwind", "icy-wind")),
        )
        for ((ability, stat, moves) in cases) {
            for (move in moves) {
                val taken = duel(plain(charizard, move), able(ability, SNORLAX, "splash")).sure(move)
                assertEquals(listOf(ability), taken.abilities(), move)
                assertEquals(mapOf(stat to 1), taken.theirs.stages, move)
                assertEquals(0, taken.lost(foe), move)
                assertNull(taken.theirs.status)
            }
            val full = duel(plain(charizard, moves.first()), able(ability, SNORLAX, "splash")).withRival { it.copy(stages = mapOf(stat to 6)) }.sure(moves.first())
            assertTrue(MessageKey.NO_EFFECT in full.told(foe))
            assertEquals(0, full.lost(foe))
            val broken = duel(able("mold-breaker", charizard, moves.first()), able(ability, SNORLAX, "splash")).sure(moves.first())
            assertTrue(broken.lost(foe) > 0)
            assertEquals(emptyList(), broken.abilities())
            assertEquals(emptyList(), duel(plain(charizard, "tackle"), able(ability, SNORLAX, "splash")).sure("tackle").abilities())
        }
    }

    @Test
    fun `Wind Rider also rises with the Tailwind of its own side, and when it finds one blowing`() {
        val blown = duel(able("wind-rider", charizard, "tailwind")).play("tailwind")
        assertEquals(listOf("wind-rider"), blown.abilities())
        assertEquals(1, blown.mine.stage(Stat.ATTACK))
        assertEquals(0, duel(plain(charizard, "tailwind"), able("wind-rider", SNORLAX, "splash")).play("tailwind").theirs.stage(Stat.ATTACK))
        // Sandstorm is a wind that is for nobody
        assertEquals(0, duel(plain(charizard, "sandstorm"), able("wind-rider", GEODUDE, "splash")).play("sandstorm").theirs.stage(Stat.ATTACK))
        val state = teams(listOf(plain(charizard, "splash"), able("wind-rider", SNORLAX, "splash")), listOf(plain(GEODUDE, "splash")))
            .copy(sides = mapOf(me to SideState(barriers = mapOf(Barrier.TAILWIND to 3))))
        assertEquals(1, BattleEngine.playTurn(state, Action.Switch(1), Action.UseMove("splash"), Unlucky()).mine.stage(Stat.ATTACK))
    }

    @Test
    fun `Wonder Guard lets through only what is super effective, whatever its damage is`() {
        fun against(move: String, own: String = NO_ABILITY, change: (Combatant) -> Combatant = { it }) =
            duel(able(own, charizard, move), able("wonder-guard", GEODUDE, "splash")).withRival(change).sure(move)
        for (move in listOf("strength", "flamethrower", "thunderbolt", "night-shade", "dragon-rage")) {
            val stopped = against(move)
            assertEquals(listOf("wonder-guard"), stopped.abilities(), move)
            assertTrue(MessageKey.NO_EFFECT in stopped.told(foe), move)
            assertEquals(0, stopped.lost(foe), move)
        }
        for (move in listOf("surf", "seismic-toss", "ice-beam")) assertTrue(against(move).lost(foe) > 0, move)
        for (breaker in listOf("mold-breaker", "teravolt")) assertTrue(against("strength", breaker).lost(foe) > 0)
        assertTrue(against("strength") { it.copy(abilityGone = true) }.lost(foe) > 0)
        // Also from behind a Substitute, which is left whole
        assertEquals(20, against("strength") { it.copy(substitute = 20) }.theirs.substitute)
        assertEquals(-1, against("growl").theirs.stage(Stat.ATTACK))
    }

    @Test
    fun `Wonder Guard does not stop Struggle, what has no type, nor what is not an attack`() {
        val ghost = able("wonder-guard", SNORLAX, "splash")
        val struggling = duel(plain(charizard, "tackle"), ghost).withPlayer { it.copy(moves = listOf(BattleMove("tackle", 0, 35))) }.sure("tackle")
        assertTrue(struggling.lost(foe) > 0)
        val typeless = duel(plain(charizard, "revelation-dance"), ghost).withPlayer { it.retyped(listOf(NO_TYPE)) }.sure("revelation-dance")
        assertTrue(typeless.lost(foe) > 0)
        val poisoned = duel(plain(charizard, "splash"), ghost).withRival { it.copy(status = Status.POISON) }.play("splash")
        assertTrue(poisoned.lost(foe, DamageSource.POISON) > 0)
        val sand = duel(plain(charizard, "splash"), ghost).copy(weather = WeatherState(Weather.SANDSTORM, 3)).play("splash")
        assertTrue(sand.lost(foe, DamageSource.SANDSTORM) > 0)
        val confused = duel(plain(charizard, "splash"), able("wonder-guard", SNORLAX, "tackle")).withRival { it.copy(confusion = 4) }.play("splash", "tackle", Lucky())
        assertTrue(confused.lost(foe, DamageSource.CONFUSION) > 0)
    }

    @Test
    fun `a Future Sight only gets to a Wonder Guard when it is super effective`() {
        fun landing(species: Int) = duel(plain(charizard, "splash"), able("wonder-guard", species, "splash"))
            .copy(futures = mapOf(foe to FutureSight(1, 0))).play("splash")
        assertEquals(0, landing(SNORLAX).lost(foe))
        assertEquals(listOf("wonder-guard"), landing(SNORLAX).abilities())
        assertTrue(landing(GASTLY).lost(foe) > 0)
    }

    @Test
    fun `White Smoke keeps the stats the other side would lower`() {
        val growl = duel(plain(charizard, "growl"), able("white-smoke", SNORLAX, "splash")).sure("growl")
        assertEquals(listOf("white-smoke"), growl.abilities())
        assertEquals(0, growl.theirs.stage(Stat.ATTACK))
        assertEquals(-1, duel(able("mold-breaker", charizard, "growl"), able("white-smoke", SNORLAX, "splash")).sure("growl").theirs.stage(Stat.ATTACK))
        assertEquals(-2, duel(able("white-smoke", charizard, "overheat"), plain(SNORLAX, "splash")).sure("overheat").mine.stage(Stat.SPECIAL_ATTACK))
        assertEquals(0, duel(able("intimidate", charizard, "splash"), able("white-smoke", SNORLAX, "splash")).rival.current.stage(Stat.ATTACK))
    }

    @Test
    fun `Simple doubles what its stats move, whoever does it, unless a Mold Breaker does`() {
        assertEquals(4, duel(able("simple", charizard, "swords-dance")).play("swords-dance").mine.stage(Stat.ATTACK))
        assertEquals(-2, duel(plain(charizard, "growl"), able("simple", SNORLAX, "splash")).sure("growl").theirs.stage(Stat.ATTACK))
        assertEquals(-1, duel(able("teravolt", charizard, "growl"), able("simple", SNORLAX, "splash")).sure("growl").theirs.stage(Stat.ATTACK))
        assertEquals(-2, duel(able("intimidate", charizard, "splash"), able("simple", SNORLAX, "splash")).rival.current.stage(Stat.ATTACK))
    }

    // Being touched

    @Test
    fun `Rough Skin and Iron Barbs hurt whoever touches them, once for each hit`() {
        for (ability in listOf("rough-skin", "iron-barbs")) {
            fun hit(move: String, own: String = NO_ABILITY, item: String? = null, change: (Combatant) -> Combatant = { it }) =
                duel(able(own, charizard, move).holding(item), able(ability, SNORLAX, "splash")).withRival(change).sure(move)
            val pricked = hit("strength")
            assertEquals(pricked.mine.stats.hp / 8, pricked.lost(me, DamageSource.ABILITY))
            assertEquals(listOf(ability), pricked.abilities())
            assertEquals(listOf(ability, ability), hit("double-kick").abilities())
            // Even if it is the last thing it does
            assertEquals(1, hit("strength") { it.copy(hp = 1) }.lostTo(DamageSource.ABILITY).size)
            assertEquals(emptyList(), hit("swift").abilities())
            assertEquals(emptyList(), hit("strength", item = "protective-pads").abilities())
            assertEquals(emptyList(), hit("strength") { it.copy(substitute = 200) }.abilities())
            assertEquals(emptyList(), hit("strength", "magic-guard").abilities())
            // It answers to the hit, so nothing breaks it
            assertEquals(1, hit("strength", "mold-breaker").lostTo(DamageSource.ABILITY).size)
        }
    }

    @Test
    fun `Mummy gives itself to whoever touches it, but for those that cannot lose their own`() {
        fun hit(own: String, move: String = "strength", item: String? = null) =
            duel(able(own, charizard, move).holding(item), able("mummy", SNORLAX, "splash")).sure(move)
        val wrapped = hit("blaze")
        assertEquals("mummy", wrapped.mine.ability)
        assertTrue(Message(MessageKey.ABILITY_CHANGED, me, ability = "mummy") in wrapped.events)
        assertEquals(listOf(Ability(foe, SNORLAX, "mummy")), wrapped.all<Ability>())
        assertTrue("mummy" in wrapped.mine.seenAbilities && "mummy" in wrapped.theirs.seenAbilities)
        assertEquals("blaze", hit("blaze", "swift").mine.ability)
        for (kept in PERMANENT + "mummy") assertEquals(emptyList(), hit(kept).abilities(foe), kept)
        // The shield is seen to stop it
        val shielded = hit("blaze", item = "ability-shield")
        assertEquals("blaze", shielded.mine.ability)
        assertTrue(shielded.mine.itemSeen)
        // It is lost with what it gave, and before it can do anything for the knock out
        val moxie = duel(able("moxie", charizard, "strength"), able("mummy", SNORLAX, "splash")).withRival { it.copy(hp = 1) }.sure("strength")
        assertEquals(0, moxie.mine.stage(Stat.ATTACK))
        assertEquals("mummy", hit("wonder-guard").mine.ability)
        assertEquals("blaze", hit("blaze").mine.recalled().ability)
    }

    // Types

    @Test
    fun `Color Change takes the type of the last hit once it is over, but not from behind a Substitute`() {
        fun hit(move: String, own: String = NO_ABILITY, change: (Combatant) -> Combatant = { it }) =
            duel(able(own, charizard, move), able("color-change", SNORLAX, "splash")).withRival(change).sure(move)
        val changed = hit("surf")
        assertEquals(listOf("water"), changed.theirs.types)
        assertTrue(Message(MessageKey.TYPE_CHANGED, foe, pokemonType = "water") in changed.events)
        assertEquals(1, hit("double-kick").abilities().size)
        assertEquals(listOf("fighting"), hit("seismic-toss").theirs.types)
        for (result in listOf(
            hit("strength"), hit("thunder-wave"), hit("surf") { it.copy(substitute = 200) }, hit("surf") { it.copy(hp = 1) },
            hit("surf") { it.copy(abilityGone = true) },
            // Sheer Force gives it up along with the rest
            hit("flamethrower", "sheer-force"),
        )) assertEquals(emptyList(), result.abilities(foe))
        // One it already has among others does nothing either
        assertEquals(listOf("rock", "ground"), duel(plain(charizard, "rock-slide"), able("color-change", GEODUDE, "splash")).sure("rock-slide").theirs.types)
        val struggled = duel(plain(charizard, "surf"), able("color-change", SNORLAX, "splash")).withPlayer { it.copy(moves = listOf(BattleMove("surf", 0, 15))) }.sure("surf")
        assertEquals(listOf("normal"), struggled.theirs.types)
        assertEquals(listOf("psychic"), duel(plain(charizard, "splash"), able("color-change", SNORLAX, "splash")).copy(futures = mapOf(foe to FutureSight(1, 0))).play("splash").theirs.types)
    }

    @Test
    fun `Protean takes the type of its move before using it, once each time it comes out`() {
        val state = teams(listOf(able("protean", SNORLAX, "surf", "thunderbolt", "strength"), plain(RATTATA, "splash")), listOf(plain(PIKACHU, "splash"))).tough()
        val surf = state.sure("surf")
        assertEquals(listOf("water"), surf.mine.types)
        assertEquals(listOf(MoveUsed(me, "surf"), Ability(me, SNORLAX, "protean"), Message(MessageKey.TYPE_CHANGED, me, pokemonType = "water")), surf.events.filter { it != MoveUsed(foe, "splash") }.filterNot { it is Message && it.side == foe }.take(3))
        // With the bonus of its new type
        assertTimes(1.5, state.withPlayer { it.copy(abilityGone = true) }.sure("surf").lost(foe), surf.lost(foe))
        val bolt = surf.state.sure("thunderbolt")
        assertEquals(listOf("water"), bolt.mine.types)
        assertEquals(emptyList(), bolt.abilities())

        val left = BattleEngine.playTurn(surf.state, Action.Switch(1), Action.UseMove("splash"), Unlucky()).state
        assertEquals(listOf("normal"), left.player.members.first().types)
        val back = BattleEngine.playTurn(left, Action.Switch(0), Action.UseMove("splash"), Unlucky()).state
        assertEquals(listOf("electric"), back.sure("thunderbolt").mine.types)
        // One that already is of that type keeps its change for later
        val same = state.sure("strength")
        assertEquals(emptyList(), same.abilities())
        assertEquals(listOf("water"), same.state.sure("surf").mine.types)
    }

    @Test
    fun `Protean changes with statuses and with what a guard stops, but not with Struggle, a bounced move nor a Future Sight`() {
        fun used(move: String, rival: NewPokemon = plain(GEODUDE, "splash"), theirs: String = "splash") =
            duel(able("protean", SNORLAX, move), rival).sure(move, theirs).mine.types
        assertEquals(listOf("psychic"), used("agility"))
        assertEquals(listOf("water"), used("surf", plain(charizard, "protect"), "protect"))
        assertEquals(listOf("normal"), used("future-sight"))
        val struggling = duel(able("protean", GEODUDE, "surf")).withPlayer { it.copy(moves = listOf(BattleMove("surf", 0, 15))) }.sure("surf")
        assertEquals(listOf("rock", "ground"), struggling.mine.types)
        val bounced = duel(plain(charizard, "thunder-wave"), able("magic-bounce", SNORLAX, "splash")).withRival { it.copy(abilityOverride = "magic-bounce") }.sure("thunder-wave")
        assertEquals(listOf("normal"), bounced.theirs.types)
        // The one Metronome brings out does count, and not Metronome itself
        val called = duel(able("protean", GEODUDE, "metronome")).play("metronome", random = metronome("surf"))
        assertEquals(listOf("water"), called.mine.types)
    }

    @Test
    fun `Normalize turns the moves into Normal ones, a fifth stronger, but for those whose type depends on something`() {
        fun used(move: String, target: Int = SNORLAX, own: String = "normalize") = duel(able(own, charizard, move), plain(target, "splash")).tough().sure(move)
        assertTrue(MessageKey.NO_EFFECT in used("flamethrower", GASTLY).told(foe))
        assertTrue("normalize" in used("flamethrower", GASTLY).mine.seenAbilities)
        assertTimes(1.2, used("strength", own = NO_ABILITY).lost(foe), used("strength").lost(foe))
        // It loses the bonus of its type
        assertTimes(1.2 / 1.5, used("flamethrower", own = NO_ABILITY).lost(foe), used("flamethrower").lost(foe))
        for (move in listOf("hidden-power", "weather-ball", "revelation-dance", "judgment")) {
            assertEquals(used(move, own = NO_ABILITY).lost(foe), used(move).lost(foe), move)
        }
        // A Thunder Wave no longer minds the Ground types
        assertEquals(Status.PARALYSIS, used("thunder-wave", GEODUDE).theirs.status)
        assertNull(used("thunder-wave", GASTLY).theirs.status)
        // What makes the Normal moves Electric comes after it
        val ionized = duel(able("normalize", charizard, "flamethrower"), plain(SQUIRTLE, "splash")).copy(ionized = true).sure("flamethrower")
        assertTrue(ionized.all<BattleEvent.Effectiveness>().single().multiplier > 1)
    }

    // At the end of the turn

    @Test
    fun `Poison Heal turns both poisons into HP, and is not told when there is nothing to heal`() {
        fun poisoned(status: Status, change: (Combatant) -> Combatant = { it }) =
            duel(able("poison-heal", SNORLAX, "splash")).withPlayer { change(it.copy(status = status, hp = 50)) }.play("splash")
        for (status in listOf(Status.POISON, Status.BAD_POISON)) {
            val healed = poisoned(status)
            assertEquals(50 + healed.mine.stats.hp / 8, healed.mine.hp)
            assertEquals(listOf(Ability(me, SNORLAX, "poison-heal")), healed.all<Ability>())
            assertEquals(1, healed.all<Heal>().size)
            assertEquals(emptyList(), healed.all<StatusActive>())
        }
        // The bad poison goes on getting worse, for when it stops working
        assertEquals(1, poisoned(Status.BAD_POISON).mine.statusTurns)
        val full = poisoned(Status.POISON) { it.copy(hp = it.stats.hp) }
        assertEquals(emptyList(), full.abilities())
        assertEquals(0, full.lost(me, DamageSource.POISON))
        val blocked = poisoned(Status.POISON) { it.copy(healBlock = 3) }
        assertEquals(50, blocked.mine.hp)
        assertTrue(poisoned(Status.BURN).lost(me, DamageSource.BURN) > 0)
        assertTrue(poisoned(Status.POISON) { it.copy(abilityGone = true) }.lost(me, DamageSource.POISON) > 0)
    }

    @Test
    fun `Bad Dreams takes HP from who sleeps in front, each turn`() {
        fun night(own: String, change: (Combatant) -> Combatant) =
            duel(able("bad-dreams", charizard, "splash"), able(own, SNORLAX, "splash")).withRival(change).play("splash")
        val asleep = { it: Combatant -> it.copy(status = Status.SLEEP, statusTurns = 3) }
        val dreaming = night(NO_ABILITY, asleep)
        assertEquals(dreaming.theirs.stats.hp / 8, dreaming.lost(foe, DamageSource.ABILITY))
        assertEquals(listOf("bad-dreams"), dreaming.abilities())
        assertEquals(emptyList(), night(NO_ABILITY) { it }.abilities())
        assertEquals(emptyList(), night("magic-guard", asleep).abilities())
        // It may be what ends the battle
        assertEquals(Outcome.WON, night(NO_ABILITY) { asleep(it).copy(hp = 1) }.state.outcome)
    }

    // What it holds

    @Test
    fun `Klutz gets nothing out of what it holds, but for what only slows it down and what looks after its ability`() {
        fun max(item: String, own: String) = duel(able(own, SNORLAX, "tackle").holding(item)).withPlayer { it.copy(hp = 50) }.play("tackle").mine
        assertTrue(max("leftovers", NO_ABILITY).hp > 50)
        assertEquals(50, max("leftovers", "klutz").hp)
        assertEquals("sitrus-berry", max("sitrus-berry", "klutz").heldItem)
        assertNull(max("choice-band", "klutz").choice)
        assertNull(max("flame-orb", "klutz").status)

        fun speed(item: String, own: String) = duel(able(own, SNORLAX, "splash").holding(item)).player.current.speed()
        for (item in listOf("macho-brace", "power-weight", "power-anklet")) assertEquals(speed(item, NO_ABILITY), speed(item, "klutz"), item)
        assertTrue(speed("iron-ball", "klutz") > speed("iron-ball", NO_ABILITY))
        assertTrue(duel(able("klutz", SNORLAX, "splash").holding("ability-shield")).player.current.shieldedAbility)
        // It works again without it
        assertTrue(duel(able("klutz", SNORLAX, "splash").holding("leftovers")).player.current.copy(abilityGone = true).carries("leftovers"))
    }

    @Test
    fun `Klutz cannot throw anything, but what it holds still counts for being there and can change hands`() {
        for (item in listOf("iron-ball", "macho-brace")) assertTrue(duel(able("klutz", SNORLAX, "fling").holding(item)).sure("fling").failed(), item)
        val swapped = duel(able("klutz", SNORLAX, "trick").holding("flame-orb")).sure("trick")
        assertEquals("flame-orb", swapped.theirs.heldItem)
        assertEquals(Status.BURN, swapped.theirs.status)
        val knocked = duel(plain(charizard, "knock-off"), able("klutz", SNORLAX, "splash").holding("leftovers")).sure("knock-off")
        assertNull(knocked.theirs.heldItem)
        fun acrobatics(item: String?) = duel(able("klutz", charizard, "acrobatics").holding(item), plain(SNORLAX, "splash")).sure("acrobatics").lost(foe)
        assertTrue(acrobatics(null) > acrobatics("leftovers"))
    }

    // Copying and changing them

    @Test
    fun `the moves that copy, give and swap abilities leave out those that are part of who has them`() {
        val apart = listOf("forecast", FLOWER_GIFT, ILLUSION, MULTITYPE, WONDER_GUARD, ZEN_MODE)
        for (ability in apart) {
            for (move in listOf("role-play", "doodle")) {
                assertTrue(duel(able("blaze", charizard, move), able(ability, SNORLAX, "splash")).sure(move).failed(), "$move $ability")
            }
            assertTrue(duel(able(ability, charizard, "entrainment"), able("blaze", SNORLAX, "splash")).sure("entrainment").failed(), ability)
            val swapped = duel(able("blaze", charizard, "skill-swap"), able(ability, SNORLAX, "splash")).sure("skill-swap")
            assertEquals(ability !in listOf("forecast", FLOWER_GIFT), swapped.failed(), ability)
            val traced = duel(able("trace", charizard, "splash"), able(ability, SNORLAX, "splash")).player.current.ability
            assertEquals(if (ability == WONDER_GUARD) WONDER_GUARD else "trace", traced, ability)
        }
        for (ability in PERMANENT) {
            for (move in listOf("gastro-acid", "worry-seed", "simple-beam", "entrainment")) {
                val tried = duel(able("blaze", charizard, move), able(ability, SNORLAX, "splash")).sure(move)
                assertTrue(tried.failed(), "$move $ability")
                assertEquals(ability, tried.theirs.ability, "$move $ability")
            }
            assertEquals(ability, duel(able(ability, charizard, "role-play"), able("blaze", SNORLAX, "splash")).sure("role-play").mine.ability)
            assertEquals(ability, duel(able("neutralizing-gas", charizard, "splash"), able(ability, SNORLAX, "splash")).rival.current.ability)
        }
    }

    // The rival

    /** Both kinds of attack hurt the player the same */
    private fun BattleState.even() = withPlayer { it.copy(stats = it.stats.copy(hp = 500, defense = 100, specialDefense = 100), hp = 500) }

    private fun BattleState.hard() = copy(rules = rules.copy(difficulty = Difficulty.HARD))

    /** The moves a thoughtful rival goes for in many tries, once it has seen the ability in front or not */
    private fun choices(state: BattleState, seen: Boolean = true) =
        (1..60).map { (BattleAi.action((if (seen) state.read() else state).hard(), Random(it)) as Action.UseMove).move }.toSet()

    @Test
    fun `the rival stops using what these abilities take in, only once it has seen them`() {
        val cases = listOf(
            Triple("storm-drain", "surf", SNORLAX), Triple("motor-drive", "thunderbolt", SNORLAX), Triple("wind-rider", "blizzard", SNORLAX),
            Triple("wonder-guard", "surf", SNORLAX),
        )
        for ((ability, attack, species) in cases) {
            fun against(own: String = NO_ABILITY) = duel(able(ability, species, "tackle"), able(own, RATTATA, attack, "growl"))
            assertTrue(attack in choices(against(), seen = false), ability)
            assertFalse(attack in choices(against()), ability)
            assertTrue(attack in choices(against("teravolt")), ability)
        }
        // Against a Wonder Guard it goes for what gets past it, however weak
        val guarded = duel(able("wonder-guard", GEODUDE, "tackle"), plain(RATTATA, "hyper-beam", "water-gun"))
        assertEquals(setOf("water-gun"), choices(guarded))
    }

    @Test
    fun `the rival does not poison a Poison Heal, nor take away what holds the player back`() {
        fun against(ability: String, move: String) = duel(able(ability, SNORLAX, "tackle"), plain(RATTATA, move, "tackle"))
        assertTrue(pointless(against("poison-heal", "toxic"), Pokedex.move("toxic")))
        assertFalse(pointless(against(NO_ABILITY, "toxic"), Pokedex.move("toxic")))
        assertFalse(pointless(against("poison-heal", "thunder-wave"), Pokedex.move("thunder-wave")))
        for (ability in HINDERING) for (move in listOf("gastro-acid", "worry-seed", "simple-beam")) {
            assertTrue(pointless(against(ability, move), Pokedex.move(move)), "$move $ability")
            assertFalse(pointless(against("huge-power", move), Pokedex.move(move)), move)
        }
        assertTrue(pointless(against("white-smoke", "parting-shot"), Pokedex.move("parting-shot")))
    }

    @Test
    fun `the rival with Truant or Slow Start values its own turns less, and does not begin what it cannot finish`() {
        assertFalse("solar-beam" in choices(duel(plain(SQUIRTLE, "tackle"), able("truant", SNORLAX, "solar-beam", "vine-whip"))))
        assertTrue("solar-beam" in choices(duel(plain(SQUIRTLE, "tackle"), plain(SNORLAX, "solar-beam", "vine-whip"))))
        // The special one is the best while its Attack is halved
        fun best(ability: String) = choices(duel(plain(SNORLAX, "tackle"), able(ability, charizard, "strength", "swift")).even().withRival { it.copy(stats = it.stats.copy(attack = 100, specialAttack = 90)) })
        assertEquals(setOf("strength"), best(NO_ABILITY))
        assertEquals(setOf("swift"), best("slow-start"))
        assertEquals(setOf("strength"), best("pure-power"))
        // Of two alike, it sends out the one that is of more use
        fun sent(ability: String) = BattleAi.replacement(
            teams(listOf(plain(SNORLAX, "tackle")), listOf(plain(GEODUDE, "splash"), able(ability, RATTATA, "strength"), plain(RATTATA, "strength"))).hard(),
        )
        for (ability in listOf("truant", "slow-start")) assertEquals(2, sent(ability), ability)
        assertEquals(1, sent("pure-power"))
        assertEquals(1, sent("normalize"))
    }

    @Test
    fun `the rival counts the type its Protean will take, and what its status gives it`() {
        fun best(ability: String, change: (Combatant) -> Combatant = { it }) =
            choices(duel(plain(SNORLAX, "tackle"), able(ability, RATTATA, "strength", "surf")).even().withRival { change(it.copy(stats = it.stats.copy(attack = 100, specialAttack = 100))) })
        assertEquals(setOf("strength"), best(NO_ABILITY))
        assertEquals(setOf("surf"), best("protean"))
        assertEquals(setOf("strength"), best("protean") { it.copy(volatiles = setOf(Volatile.RECOLOURED)) })
    }

    @Test
    fun `the rival holds what suits these abilities, and a Klutz nothing`() {
        assertEquals(emptyMap(), suitableItems(able("klutz", charizard, "strength")))
        assertEquals(90, suitableItems(able("poison-heal", charizard, "strength"))["toxic-orb"])
        assertEquals(90, suitableItems(able("toxic-boost", charizard, "strength"))["toxic-orb"])
        assertNull(suitableItems(able("toxic-boost", charizard, "swift"))["toxic-orb"])
        assertNull(suitableItems(able("poison-heal", GASTLY, "strength"))["toxic-orb"])
        assertEquals(70, suitableItems(able("flare-boost", SNORLAX, "swift"))["flame-orb"])
        assertFalse("lum-berry" in suitableItems(able("flare-boost", SNORLAX, "swift")))
        assertTrue("lum-berry" in suitableItems(plain(SNORLAX, "swift")))
        val team = equipped(List(3) { able("klutz", charizard, "strength") }, Difficulty.BOSS, wild = false, Random(1))
        assertTrue(team.all { it.heldItem == null })
    }
}
