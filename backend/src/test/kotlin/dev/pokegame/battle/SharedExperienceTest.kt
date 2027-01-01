package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Evolved
import dev.pokegame.battle.BattleEvent.Experience
import dev.pokegame.battle.BattleEvent.LevelUp
import dev.pokegame.captures.NewPokemon
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class SharedExperienceTest {
    private val charmander = pokemon(CHARMANDER, 15, "scratch", "splash")
    private val squirtle = pokemon(SQUIRTLE, 20, "tackle", "splash")
    private val rattata = pokemon(RATTATA, 12, "splash")

    private fun start(
        player: List<NewPokemon> = listOf(charmander, squirtle),
        rival: List<NewPokemon> = listOf(rattata),
        rules: BattleRules = TRAINER,
    ) = BattleEngine.start(player, rival, rules, Unlucky()).state

    private fun BattleState.play(player: Action, rival: String = "splash", random: Random = Unlucky()) =
        BattleEngine.playTurn(this, player, Action.UseMove(rival), random)

    private fun BattleState.attack(player: String, rival: String = "splash") = play(Action.UseMove(player), rival)

    private fun BattleState.switch(index: Int) = play(Action.Switch(index)).state

    /** The one out knocks out the rival in front, which is left with 1 HP */
    private fun BattleState.knockOut() = withRival { it.copy(hp = 1) }.attack(player.current.moves.first().id)

    private fun TurnResult.gained() = all<Experience>().map { it.index }

    @Test
    fun `whoever fought it gets all of the experience, the one out first`() {
        val result = start().switch(1).knockOut()

        assertEquals(listOf(1, 0), result.gained())
        // Each with its own level, and not shared out
        val amounts = result.all<Experience>().map { it.amount }
        val base = Pokedex.species(RATTATA).baseExperience
        assertEquals(listOf(experienceFor(base, 12, 20), experienceFor(base, 12, 15)), amounts)
        assertEquals(amounts[1], result.state.player.members[0].pokemon.experience)
    }

    @Test
    fun `the rest go in the order of the team`() {
        val team = listOf(charmander, squirtle, pokemon(PIKACHU, 20, "splash"))

        val result = start(team).switch(2).switch(1).knockOut()

        assertEquals(listOf(1, 0, 2), result.gained())
    }

    @Test
    fun `leaving with a move counts as well`() {
        val state = start(
            listOf(pokemon(CHARMANDER, 15, "u-turn"), squirtle),
            listOf(pokemon(GEODUDE, 50, "splash")),
        )
        val left = state.attack("u-turn")
        assertEquals(Phase.REPLACING, left.state.phase)

        val result = BattleEngine.replace(left.state, 1, Unlucky()).state.knockOut()

        assertEquals(listOf(1, 0), result.gained())
    }

    @Test
    fun `being dragged out by the rival counts as well`() {
        val state = start(rival = listOf(pokemon(RATTATA, 12, "roar", "splash")))
        val dragged = state.attack("splash", "roar").state
        assertEquals(1, dragged.player.active)

        assertEquals(listOf(1, 0), dragged.knockOut().gained())
    }

    @Test
    fun `when the rival changes, the one in front has fought both`() {
        val geodude = pokemon(GEODUDE, 12, "splash")
        val state = start(
            listOf(pokemon(CHARMANDER, 30, "roar", "scratch"), squirtle),
            listOf(rattata, geodude),
        )
        val blown = state.attack("roar").state
        assertEquals(1, blown.rival.active)

        val first = blown.switch(1).knockOut()
        assertEquals(listOf(1, 0), first.gained())

        // The Rattata comes back, which only the Charmander had faced until now
        assertEquals(0, first.state.rival.active)
        assertEquals(listOf(1, 0), first.state.knockOut().gained())
    }

    @Test
    fun `what fought one rival does not count for the next one`() {
        val state = start(rival = listOf(rattata, rattata))
        val first = state.knockOut()
        assertEquals(listOf(0), first.gained())

        val second = first.state.switch(1).knockOut()
        assertEquals(listOf(1, 0), second.gained())

        // Now the other way round: the one that stays in had not seen the first
        val other = start(rival = listOf(rattata, rattata)).switch(1).switch(0).knockOut().state
        assertEquals(listOf(0), other.knockOut().gained())
    }

    @Test
    fun `a fainted participant gets nothing`() {
        val state = start(rival = listOf(pokemon(RATTATA, 12, "tackle", "splash")))
            .withPlayer { it.copy(hp = 1) }
        val fainted = state.attack("splash", "tackle").state
        val next = BattleEngine.replace(fainted, 1, Unlucky()).state

        val result = next.knockOut()

        assertEquals(listOf(1), result.gained())
        assertEquals(0, result.state.player.members[0].pokemon.experience)
    }

    @Test
    fun `at level 100 a participant gets nothing and the others all of theirs`() {
        val state = start(listOf(pokemon(CHARMANDER, 100, "splash"), squirtle))

        assertEquals(listOf(1), state.switch(1).knockOut().gained())
    }

    @Test
    fun `catching it pays every participant`() {
        val state = start(rules = BattleRules(OpponentKind.WILD, catching = CatchRules()))

        val caught = state.switch(1)
            .let { BattleEngine.playTurn(it, Action.ThrowBall("master-ball", ThrowQuality.NORMAL), Action.UseMove("splash"), Unlucky()) }

        assertEquals(Outcome.CAUGHT, caught.state.outcome)
        assertEquals(listOf(1, 0), caught.gained())
    }

    @Test
    fun `one on the bench goes up a level and evolves at the end`() {
        val almost = Pokedex.experienceToNext(CHARMANDER, 15, 0) - 1
        val state = start(listOf(pokemon(CHARMANDER, 15, "scratch", experience = almost), squirtle))

        val result = state.switch(1).knockOut()

        assertEquals(listOf(0), result.all<LevelUp>().map { it.index })
        assertEquals(listOf(0), result.all<Evolved>().map { it.index })
        val benched = result.state.player.members[0]
        assertEquals(CHARMELEON, benched.pokemon.pokemonId)
        assertEquals(16, benched.pokemon.level)
        assertEquals(benched.stats, result.all<Evolved>().single().after)
        assertEquals(1, result.state.player.active)
    }

    @Test
    fun `in a versus battle with experience both sides share it the same way`() {
        val team = listOf(charmander, squirtle)
        for (side in SideId.entries) {
            val state = BattleEngine.start(team, team, versusRules(true), Random(1)).state
            fun BattleState.both(own: Action, other: Action) = BattleEngine.playVersus(
                this,
                mapOf(side to own, side.other to other),
                Unlucky(),
            )
            val splash = Action.UseMove("splash")
            val switched = state.both(Action.Switch(1), splash).state
            val weak = if (side.other == SideId.PLAYER) {
                switched.withPlayer { it.copy(hp = 1) }
            } else {
                switched.withRival { it.copy(hp = 1) }
            }

            val result = weak.both(Action.UseMove("tackle"), splash)

            assertEquals(listOf(side to 1, side to 0), result.all<Experience>().map { it.side to it.index })
        }
    }

    @Test
    fun `without experience the bench gets none either`() {
        val state = start(rules = versusRules(false))
        val switched = BattleEngine.playVersus(
            state,
            mapOf(SideId.PLAYER to Action.Switch(1), SideId.RIVAL to Action.UseMove("splash")),
            Unlucky(),
        ).state

        val result = BattleEngine.playVersus(
            switched.withRival { it.copy(hp = 1) },
            mapOf(SideId.PLAYER to Action.UseMove("tackle"), SideId.RIVAL to Action.UseMove("splash")),
            Unlucky(),
        )

        assertTrue(result.all<Experience>().isEmpty())
    }

    @Test
    fun `a battle saved before it was kept loads and goes on counting from there`() {
        val saved = Json.encodeToJsonElement(BattleState.serializer(), start().switch(1)).jsonObject
        val old = Json.decodeFromJsonElement(BattleState.serializer(), JsonObject(saved - "faced"))
        assertTrue(old.faced.isEmpty())

        // Whoever had left before is not known, but the one out is
        assertEquals(listOf(1), old.knockOut().gained())
        // And it is not forgotten when it leaves
        assertEquals(listOf(0, 1), old.switch(0).knockOut().gained())
    }
}
