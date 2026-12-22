package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Ended
import dev.pokegame.battle.BattleEvent.Evolved
import dev.pokegame.battle.BattleEvent.Experience
import dev.pokegame.battle.BattleEvent.Fainted
import dev.pokegame.battle.BattleEvent.LevelUp
import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.battle.BattleEvent.Rewards
import dev.pokegame.battle.BattleEvent.Switched
import dev.pokegame.captures.NewPokemon
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue

private const val EKANS = 23
private const val ABRA = 63
private const val VOLTORB = 100

class VersusTest {
    private val splash = pokemon(RATTATA, 30, "splash")
    private val squirtle = pokemon(SQUIRTLE, 30, "tackle")
    private val charmander = pokemon(CHARMANDER, 30, "scratch")

    private fun versus(player: List<NewPokemon>, rival: List<NewPokemon>, experience: Boolean = false) =
        BattleEngine.start(player, rival, versusRules(experience), Random(1)).state

    private fun BattleState.play(player: String, rival: String, random: Random = Unlucky()) = BattleEngine.playVersus(
        this,
        mapOf(SideId.PLAYER to Action.UseMove(player), SideId.RIVAL to Action.UseMove(rival)),
        random,
    )

    private fun BattleState.choose(vararg choices: Pair<SideId, Int>) =
        BattleEngine.playVersus(this, choices.associate { (side, index) -> side to Action.Switch(index) }, Unlucky())

    private fun BattleState.with(side: SideId, change: (Combatant) -> Combatant) =
        if (side == SideId.PLAYER) withPlayer(change) else withRival(change)

    /** The same battle seen from either side: [own] fights for [side] */
    private fun from(side: SideId, own: List<NewPokemon>, other: List<NewPokemon>, experience: Boolean = false) =
        if (side == SideId.PLAYER) versus(own, other, experience) else versus(other, own, experience)

    private fun BattleState.playFrom(side: SideId, own: String, other: String, random: Random = Unlucky()) =
        if (side == SideId.PLAYER) play(own, other, random) else play(other, own, random)

    private fun lostBy(side: SideId) = if (side == SideId.PLAYER) Outcome.LOST else Outcome.WON

    /** Every turn of a battle where both sides choose at random, and what each one did */
    private fun playOut(start: BattleState, seed: Int): List<Triple<BattleState, Map<SideId, Action>, TurnResult>> {
        val choices = Random(seed)
        val steps = mutableListOf<Triple<BattleState, Map<SideId, Action>, TurnResult>>()
        var state = start
        while (state.phase != Phase.ENDED) {
            check(steps.size < 1000) { "The battle never ends" }
            val actions = state.awaiting.associateWith { side ->
                val bench = state.team(side).bench
                if (state.phase == Phase.CHOOSING && bench.isNotEmpty() && !state.trapped(side) && choices.nextInt(6) == 0) {
                    Action.Switch(bench.random(choices))
                } else {
                    state.randomAction(side, choices)
                }
            }
            val result = BattleEngine.playVersus(state, actions, Random(seed * 1000 + steps.size))
            steps += Triple(state, actions, result)
            state = result.state
        }
        return steps
    }

    private val red = listOf(
        pokemon(CHARMANDER, 30, "ember", "slash", "dig", "smokescreen"),
        pokemon(ABRA, 28, "teleport", "confusion"),
        pokemon(VOLTORB, 27, "explosion", "spark", "swift"),
    )
    private val blue = listOf(
        pokemon(SQUIRTLE, 31, "water-gun", "bite", "tail-whip"),
        pokemon(GEODUDE, 29, "self-destruct", "rock-throw", "rollout"),
        pokemon(EKANS, 32, "toxic", "wrap", "acid"),
    )

    @Test
    fun `a whole battle is played with the actions of both sides, the same with the same seed`() {
        val steps = playOut(versus(red, blue), seed = 7)
        val last = steps.last().third

        assertEquals(last.events.last(), Ended(checkNotNull(last.state.outcome)))
        assertTrue(last.state.player.beaten || last.state.rival.beaten)
        assertEquals(steps, playOut(versus(red, blue), seed = 7))
        assertTrue(steps.flatMap { it.third.events }.none { it is Rewards || it is Experience })
        assertEquals(last.state, Json.decodeFromString(Json.encodeToString(last.state)))
    }

    @Test
    fun `swapping the sides swaps the battle and nothing else`() {
        val phases = mutableSetOf<Phase>()
        repeat(60) { seed ->
            playOut(versus(red, blue, experience = true), seed).forEachIndexed { index, (state, actions, result) ->
                phases += state.phase
                val swapped = BattleEngine.playVersus(
                    state.mirrored(),
                    actions.mapKeys { it.key.other },
                    Random(seed * 1000 + index),
                )
                assertEquals(result.state.mirrored(), swapped.state)
                assertEquals(result.events.map { it.mirrored() }, swapped.events)
            }
        }
        assertEquals(setOf(Phase.CHOOSING, Phase.REPLACING), phases)
    }

    @Test
    fun `equal teams win as often on each side`() {
        val outcomes = (1..400).map { playOut(versus(listOf(charmander), listOf(charmander)), it).last().third.state.outcome }

        assertTrue(outcomes.count { it == Outcome.WON } in 160..240)
    }

    @Test
    fun `when both faint at once the two choose before going on`() {
        for (side in SideId.entries) {
            val state = from(side, listOf(pokemon(VOLTORB, 30, "explosion"), charmander), listOf(splash, squirtle))
                .with(side.other) { it.copy(hp = 1) }

            val result = state.playFrom(side, "explosion", "splash")

            assertEquals(Phase.REPLACING, result.state.phase)
            assertEquals(SideId.entries.toSet(), result.state.awaiting)
            assertTrue(result.all<Switched>().isEmpty())
            assertFailsWith<IllegalArgumentException> { result.state.choose(side to 1) }
            assertFailsWith<IllegalArgumentException> { result.state.choose(side to 0, side.other to 1) }
            assertFailsWith<IllegalArgumentException> { result.state.play("scratch", "tackle") }

            val replaced = result.state.choose(SideId.PLAYER to 1, SideId.RIVAL to 1)
            assertEquals(SideId.entries.toSet(), replaced.all<Switched>().map { it.side }.toSet())
            assertEquals(Phase.CHOOSING, replaced.state.phase)
            assertEquals(result.state.turn, replaced.state.turn)
            assertEquals(1 to 1, replaced.state.player.active to replaced.state.rival.active)
            assertEquals(SideId.entries.toSet(), replaced.state.awaiting)
        }
    }

    @Test
    fun `two that come out at once wait for each other and use their entry abilities by speed`() {
        val slow = pokemon(GEODUDE, 30, "splash").copy(ability = "drizzle")
        val fast = pokemon(RATTATA, 30, "splash").copy(ability = "drought")
        val bomb = pokemon(VOLTORB, 30, "explosion")
        for ((player, rival) in listOf(slow to fast, fast to slow)) {
            val state = versus(listOf(bomb, player), listOf(splash, rival)).withRival { it.copy(hp = 1) }

            val replaced = state.play("explosion", "splash").state.choose(SideId.PLAYER to 1, SideId.RIVAL to 1)

            // The slower one goes last, so its weather is the one that stays
            assertEquals(Weather.RAIN, replaced.state.weather?.id)
        }
        val menacing = pokemon(EKANS, 30, "splash").copy(ability = "intimidate")
        val both = versus(listOf(bomb, menacing), listOf(splash, menacing)).withRival { it.copy(hp = 1) }
            .play("explosion", "splash").state.choose(SideId.PLAYER to 1, SideId.RIVAL to 1).state
        assertEquals(-1 to -1, both.player.current.stage(Stat.ATTACK) to both.rival.current.stage(Stat.ATTACK))
    }

    @Test
    fun `only the side of the fainted one chooses who comes out`() {
        for (side in SideId.entries) {
            val state = from(side, listOf(splash, squirtle), listOf(charmander)).with(side) { it.copy(hp = 1) }

            val result = state.playFrom(side, "splash", "scratch")

            assertEquals(setOf(side), result.state.awaiting)
            val replaced = result.state.choose(side to 1)
            assertEquals(listOf<BattleEvent>(Switched(side, 0, 1)), replaced.events)
            assertEquals(Phase.CHOOSING, replaced.state.phase)
        }
    }

    @Test
    fun `the one that blows up loses when both run out at once`() {
        for (side in SideId.entries) {
            val state = from(side, listOf(pokemon(VOLTORB, 30, "explosion")), listOf(splash))
                .with(side.other) { it.copy(hp = 1) }

            val result = state.playFrom(side, "explosion", "splash")

            assertTrue(result.state.player.beaten && result.state.rival.beaten)
            assertEquals(lostBy(side), result.state.outcome)
        }
    }

    @Test
    fun `the one that attacked also loses when what faints it is the recoil`() {
        for (side in SideId.entries) {
            val state = from(side, listOf(pokemon(CHARMANDER, 30, "double-edge")), listOf(splash))
                .with(side.other) { it.copy(hp = 20) }
                .with(side) { it.copy(hp = 1, pokemon = it.pokemon.copy(ability = "none")) }

            val result = state.playFrom(side, "double-edge", "splash")

            assertTrue(result.state.player.beaten && result.state.rival.beaten)
            assertEquals(lostBy(side), result.state.outcome)
        }
    }

    @Test
    fun `at the end of a turn the first to faint of poison loses`() {
        for (side in SideId.entries) {
            // The faster one suffers the poison first
            val state = from(side, listOf(splash), listOf(pokemon(GEODUDE, 30, "splash")))
                .withPlayer { it.copy(hp = 1, status = Status.POISON) }
                .withRival { it.copy(hp = 1, status = Status.POISON) }

            val result = state.play("splash", "splash")

            assertEquals(listOf(Fainted(side), Ended(lostBy(side))), result.events.takeLast(2))
            assertEquals(DamageSource.POISON, result.all<Damage>().single().source)
            assertFalse(result.state.team(side.other).beaten)
        }
    }

    @Test
    fun `a locked side goes on by itself while the other one chooses, a turn at a time`() {
        for (side in SideId.entries) {
            val state = from(side, listOf(pokemon(CHARMANDER, 30, "dig")), listOf(squirtle))

            val charging = state.playFrom(side, "dig", "tackle")

            assertEquals(2, charging.state.turn)
            assertEquals(setOf(side.other), charging.state.awaiting)
            val tackle = Action.UseMove("tackle")
            assertFailsWith<IllegalArgumentException> { charging.state.playFrom(side, "dig", "tackle") }
            val result = BattleEngine.playVersus(charging.state, mapOf(side.other to tackle), Unlucky())
            assertEquals(setOf(MoveUsed(side, "dig"), MoveUsed(side.other, "tackle")), result.all<MoveUsed>().toSet())
            assertEquals(3, result.state.turn)
            assertEquals(SideId.entries.toSet(), result.state.awaiting)
        }
    }

    @Test
    fun `with both sides locked the turn needs no actions`() {
        val state = versus(listOf(pokemon(CHARMANDER, 30, "dig")), listOf(pokemon(GEODUDE, 30, "dig"))).play("dig", "dig").state

        assertTrue(state.awaiting.isEmpty())
        val result = BattleEngine.playVersus(state, emptyMap(), Unlucky())

        assertEquals(3, result.state.turn)
        assertEquals(SideId.entries.toSet(), result.all<MoveUsed>().map { it.side }.toSet())
    }

    @Test
    fun `teleport lets either side choose, and then the turn ends on the one that comes in`() {
        for (side in SideId.entries) {
            val state = from(side, listOf(pokemon(ABRA, 30, "teleport"), squirtle, charmander), listOf(splash))
                .with(side.other) { it.copy(status = Status.POISON) }

            val result = state.playFrom(side, "teleport", "splash")

            assertEquals(Phase.REPLACING, result.state.phase)
            assertEquals(setOf(side), result.state.awaiting)
            assertTrue(result.all<Switched>().isEmpty() && result.all<Damage>().isEmpty())
            val replaced = result.state.choose(side to 2)
            assertEquals(Switched(side, 0, 2), replaced.events.first())
            assertEquals(side.other, replaced.all<Damage>().single().side)
            assertEquals(Phase.CHOOSING, replaced.state.phase)
        }
    }

    @Test
    fun `two teleports in the same turn make both choose, and the turn ends once`() {
        val team = listOf(pokemon(ABRA, 30, "teleport"), squirtle)

        val result = versus(team, team).play("teleport", "teleport")

        assertEquals(SideId.entries.toSet(), result.state.awaiting)
        assertEquals(2, result.all<MoveUsed>().size)
        val weather = result.state.copy(weather = WeatherState(Weather.RAIN, 3))
        val replaced = weather.choose(SideId.PLAYER to 1, SideId.RIVAL to 1).state
        assertEquals(Phase.CHOOSING, replaced.phase)
        assertEquals(WeatherState(Weather.RAIN, 2), replaced.weather)
    }

    @Test
    fun `both sides gain experience and the winner evolves at the end`() {
        val almost = Pokedex.experienceToNext(CHARMANDER, 15, 0) - 1
        val growing = pokemon(CHARMANDER, 15, "scratch", experience = almost)
        for (side in SideId.entries) {
            val state = from(side, listOf(growing, growing), listOf(growing, growing), experience = true)
            val first = state.with(side) { it.copy(hp = 1) }.playFrom(side.other, "scratch", "scratch", Unlucky())
            val gained = first.all<Experience>().single()
            assertEquals(side.other, gained.side)
            assertEquals(side.other, first.all<LevelUp>().single().side)

            val second = first.state.choose(side to 1).state.with(side.other) { it.copy(hp = 1) }
                .playFrom(side, "scratch", "scratch")
            assertEquals(side, second.all<Experience>().single().side)
            assertEquals(16, second.state.team(side).current.pokemon.level)

            val last = second.state.choose(side.other to 1).state.with(side.other) { it.copy(hp = 1) }
                .playFrom(side, "scratch", "scratch")
            assertEquals(lostBy(side.other), last.state.outcome)
            // As against the machine, nothing evolves for who loses
            assertEquals(listOf(side), last.all<Evolved>().map { it.side })
            assertEquals(CHARMELEON, last.state.team(side).current.pokemon.pokemonId)
            assertEquals(CHARMANDER, last.state.team(side.other).members[0].pokemon.pokemonId)
            assertEquals(16, last.state.team(side.other).members[0].pokemon.level)
            assertTrue(last.all<Rewards>().isEmpty())
        }
    }

    @Test
    fun `without experience nobody gains any nor evolves`() {
        val almost = Pokedex.experienceToNext(CHARMANDER, 15, 0) - 1
        val state = versus(listOf(pokemon(CHARMANDER, 15, "scratch", experience = almost)), listOf(splash))

        val result = state.withRival { it.copy(hp = 1) }.play("scratch", "splash")

        assertEquals(Outcome.WON, result.state.outcome)
        assertEquals(state.player.current.pokemon, result.state.player.current.pokemon)
        assertTrue(result.events.none { it is Experience || it is LevelUp || it is Evolved })
    }

    @Test
    fun `the coins of Pay Day are worth nothing`() {
        for (side in SideId.entries) {
            val result = from(side, listOf(pokemon(RATTATA, 30, "pay-day")), listOf(squirtle))
                .playFrom(side, "pay-day", "tackle")

            assertTrue(Message(MessageKey.COINS, side) in result.events)
            assertEquals(0, result.state.coins)
        }
    }

    @Test
    fun `giving up makes the other side win, whoever has to choose`() {
        val state = versus(listOf(charmander), listOf(squirtle))
        for (side in SideId.entries) {
            val result = BattleEngine.forfeit(state, side)
            assertEquals(listOf<BattleEvent>(Ended(lostBy(side))), result.events)
            assertEquals(Phase.ENDED, result.state.phase)
            assertTrue(result.state.awaiting.isEmpty())
            assertFailsWith<IllegalArgumentException> { BattleEngine.forfeit(result.state, side) }
            assertFailsWith<IllegalArgumentException> { BattleEngine.playVersus(result.state, emptyMap()) }
        }
        val replacing = versus(listOf(splash, squirtle), listOf(charmander)).withPlayer { it.copy(hp = 1) }
            .play("splash", "scratch").state
        val ended = BattleEngine.forfeit(replacing, SideId.RIVAL).state
        assertEquals(Outcome.WON, ended.outcome)
        assertTrue(ended.replacing.isEmpty())
        assertFailsWith<IllegalArgumentException> { BattleEngine.forfeit(battle(charmander, squirtle), SideId.PLAYER) }
    }

    @Test
    fun `nobody flees and each kind of battle has its own turn`() {
        val rules = versusRules(experience = false).copy(canFlee = true)
        val state = BattleEngine.start(listOf(charmander), listOf(squirtle), rules).state
        val tackle = Action.UseMove("tackle")
        val scratch = Action.UseMove("scratch")

        for (actions in listOf(
            mapOf(SideId.PLAYER to Action.Flee, SideId.RIVAL to tackle),
            mapOf(SideId.PLAYER to scratch, SideId.RIVAL to Action.Flee),
            mapOf(SideId.PLAYER to scratch, SideId.RIVAL to scratch),
            mapOf(SideId.PLAYER to scratch),
        )) {
            assertFailsWith<IllegalArgumentException> { BattleEngine.playVersus(state, actions) }
        }
        assertFailsWith<IllegalArgumentException> { BattleEngine.playTurn(state, scratch, tackle) }
        assertFailsWith<IllegalArgumentException> { BattleEngine.replace(state, 0) }
        assertFailsWith<IllegalArgumentException> { battle(charmander, squirtle).play("scratch", "tackle") }
    }

    @Test
    fun `when the time runs out it uses a move it can, Struggle or anybody of the bench`() {
        for (side in SideId.entries) {
            val state = from(side, listOf(pokemon(CHARMANDER, 30, "ember", "scratch", "slash"), squirtle, splash), listOf(splash))
                .with(side) { it.copy(moves = listOf(it.moves[0].copy(pp = 0)) + it.moves.drop(1)) }

            val actions = (1..50).map { state.randomAction(side, Random(it)) }.toSet()
            assertEquals(setOf<Action>(Action.UseMove("scratch"), Action.UseMove("slash")), actions)

            val empty = state.with(side) { it.copy(moves = it.moves.map { move -> move.copy(pp = 0) }) }
            assertEquals(Action.UseMove("struggle"), empty.randomAction(side))
            assertTrue(MoveUsed(side, "struggle") in empty.playFrom(side, "struggle", "splash").events)

            val replacing = state.copy(phase = Phase.REPLACING, replacing = setOf(side)).with(side) { it.copy(hp = 0) }
            val switches = (1..50).map { replacing.randomAction(side, Random(it)) }.toSet()
            assertEquals(setOf<Action>(Action.Switch(1), Action.Switch(2)), switches)
            assertFailsWith<IllegalArgumentException> { replacing.randomAction(side.other) }
        }
    }

    @Test
    fun `each one sees themselves as the player and nothing hidden of the other`() {
        val state = versus(listOf(charmander, splash), listOf(squirtle)).withRival { it.copy(hp = 9) }

        for ((side, own, other) in listOf(
            Triple(SideId.PLAYER, "scratch", "tackle"),
            Triple(SideId.RIVAL, "tackle", "scratch"),
        )) {
            val view = state.viewFor(side)
            assertEquals(state.team(side).members.map { it.pokemon.pokemonId }, view.player.members.map { it.pokemonId })
            assertEquals(state.team(side.other).current.hp, view.rival.members.first().hp)
            assertEquals(listOf(own), view.player.members.first().moves.map { it.id })
            assertTrue(view.rival.members.all { it.moves.isEmpty() })
            assertTrue(view.choosing)
            val json = Json.encodeToString(view)
            assertTrue("\"$own\"" in json)
            assertFalse("\"$other\"" in json)
        }

        val ended = BattleEngine.forfeit(state, SideId.PLAYER)
        assertEquals(Outcome.LOST, ended.state.viewFor(SideId.PLAYER).outcome)
        assertEquals(Outcome.WON, ended.state.viewFor(SideId.RIVAL).outcome)
        assertEquals(listOf<BattleEvent>(Ended(Outcome.LOST)), ended.events.viewFor(SideId.PLAYER))
        assertEquals(listOf<BattleEvent>(Ended(Outcome.WON)), ended.events.viewFor(SideId.RIVAL))
    }

    @Test
    fun `the view tells who has to choose, and the events leave out the progress of the other`() {
        val almost = Pokedex.experienceToNext(CHARMANDER, 15, 0) - 1
        val state = versus(
            listOf(splash, squirtle),
            listOf(pokemon(CHARMANDER, 15, "scratch", experience = almost)),
            experience = true,
        ).withPlayer { it.copy(hp = 1) }

        val result = state.play("splash", "scratch")

        assertTrue(result.state.viewFor(SideId.PLAYER).choosing)
        assertFalse(result.state.viewFor(SideId.RIVAL).choosing)
        val rival = result.events.viewFor(SideId.RIVAL)
        assertEquals(SideId.PLAYER, rival.filterIsInstance<LevelUp>().single().side)
        assertTrue(MoveUsed(SideId.PLAYER, "scratch") in rival)
        assertTrue(Fainted(SideId.RIVAL) in rival)
        assertTrue(result.events.viewFor(SideId.PLAYER).none { it is Experience || it is LevelUp })
    }
}
