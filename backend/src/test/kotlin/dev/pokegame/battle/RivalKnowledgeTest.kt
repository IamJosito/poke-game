package dev.pokegame.battle

import dev.pokegame.captures.NewPokemon
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

private val THOUGHTFUL = listOf(Difficulty.HARD, Difficulty.VERY_HARD, Difficulty.BOSS)

/** What the rival knows of the abilities of the player, and the moves it leaves for doing nothing, by the difficulty */
class RivalKnowledgeTest : DuelTest() {
    private fun against(difficulty: Difficulty, player: NewPokemon, vararg moves: String) =
        teams(listOf(player, plain(RATTATA, "splash")), listOf(plain(SQUIRTLE, *moves)), TRAINER.copy(difficulty = difficulty))

    private fun choices(state: BattleState, tries: Int = 80) =
        (1..tries).map { (BattleAi.action(state, Random(it)) as Action.UseMove).move }

    private fun BattleState.knows(ability: String) = ability in player.current.seenAbilities

    private val absorber = able("volt-absorb", SNORLAX, "splash")

    // By the difficulty

    @Test
    fun `from hard on, the rival falls once for an ability and never again, not even when its holder comes back`() {
        for (difficulty in THOUGHTFUL) {
            val state = against(difficulty, absorber, "thunderbolt", "tackle")
            assertTrue("thunderbolt" in choices(state), "$difficulty")
            val fallen = state.play("splash", "thunderbolt").state
            assertTrue(fallen.knows("volt-absorb"))
            assertEquals(setOf("tackle"), choices(fallen).toSet(), "$difficulty")

            val left = BattleEngine.playTurn(fallen, Action.Switch(1), Action.UseMove("tackle"), Unlucky()).state
            assertTrue("thunderbolt" in choices(left), "against another one")
            val back = BattleEngine.playTurn(left, Action.Switch(0), Action.UseMove("tackle"), Unlucky()).state
            assertEquals(setOf("tackle"), choices(back).toSet(), "$difficulty after coming back")
        }
    }

    @Test
    fun `a normal rival only falls again in the turns it plays at random, and an easy one whenever it likes`() {
        val normal = against(Difficulty.NORMAL, absorber, "thunderbolt", "tackle").play("splash", "thunderbolt").state
        val again = choices(normal, 400).count { it == "thunderbolt" }
        // Half of one turn out of four
        assertTrue(again in 25..80, "$again")
        val easy = against(Difficulty.EASY, absorber, "thunderbolt", "tackle").play("splash", "thunderbolt").state
        assertTrue(choices(easy, 400).count { it == "thunderbolt" } in 150..250)
    }

    @Test
    fun `from hard on, the rival leaves the moves that do nothing for their types while it has another one`() {
        val pairs = listOf("tackle" to GASTLY, "thunder-wave" to GEODUDE, "seismic-toss" to GASTLY, "poison-gas" to GASTLY)
        for (difficulty in THOUGHTFUL + Difficulty.NORMAL) for ((move, species) in pairs) {
            val state = against(difficulty, plain(species, "splash"), move, "water-gun")
            val used = choices(state, 200).count { it == move }
            if (difficulty == Difficulty.NORMAL) assertTrue(used in 5..45, "$move $used") else assertEquals(0, used, "$move $difficulty")
        }
        val easy = against(Difficulty.EASY, plain(GASTLY, "splash"), "tackle", "water-gun")
        assertTrue(choices(easy, 200).count { it == "tackle" } in 70..130)
    }

    @Test
    fun `what does little is still used, and what does nothing when there is nothing else`() {
        assertEquals(setOf("water-gun"), choices(against(Difficulty.HARD, plain(BULBASAUR, "splash"), "water-gun")).toSet())
        assertEquals(setOf("ember"), choices(against(Difficulty.HARD, plain(SQUIRTLE, "splash"), "ember", "splash")).toSet() - "splash")
        assertEquals(setOf("tackle"), choices(against(Difficulty.HARD, plain(GASTLY, "splash"), "tackle")).toSet())
        // Rather than healing who is in front
        assertEquals(setOf("tackle"), choices(against(Difficulty.HARD, plain(GASTLY, "splash"), "tackle", "heal-pulse")).toSet())
        // With no attack left that does anything, it is not the one that does nothing that it goes for
        val state = against(Difficulty.HARD, absorber, "thunderbolt", "growl").play("splash", "thunderbolt").state
        assertEquals(setOf("growl"), choices(state).toSet())
        // Those of Ground do reach who has been brought down
        val gravity = against(Difficulty.HARD, plain(charizard, "splash"), "earthquake", "growl").copy(rooms = mapOf(Room.GRAVITY to 3))
            .withPlayer { it.copy(volatiles = setOf(Volatile.HEAVY)) }
        assertTrue("earthquake" in choices(gravity))
    }

    // When it is seen

    private fun after(player: NewPokemon, rival: NewPokemon, own: String, theirs: String = "splash", random: Random = Always(50), change: (BattleState) -> BattleState = { it }) =
        change(duel(player, rival)).play(own, theirs, random).state

    @Test
    fun `an ability is seen when it is told, also if it has already left`() {
        assertTrue(duel(able("intimidate", SNORLAX, "splash")).knows("intimidate"))
        assertFalse(duel(able("levitate", SNORLAX, "splash")).knows("levitate"))
        assertTrue(after(able("levitate", SNORLAX, "splash"), plain(GEODUDE, "earthquake"), "splash", "earthquake").knows("levitate"))
        assertFalse(after(able("levitate", SNORLAX, "splash"), plain(GEODUDE, "tackle"), "splash", "tackle").knows("levitate"))
    }

    @Test
    fun `one that is not told is seen by what it does, and not before`() {
        val geodude = plain(GEODUDE, "tackle", "growl", "ember", "splash", "protect")
        fun seen(ability: String, own: String, theirs: String = "splash", random: Random = Always(50), change: (BattleState) -> BattleState = { it }) =
            after(able(ability, SNORLAX, "tackle", "growl", "swift", "splash"), geodude, own, theirs, random, change).knows(ability)
        // Its stats go the other way round
        assertTrue(seen("contrary", "splash", "growl"))
        assertFalse(seen("contrary", "splash", "tackle"))
        // It hits harder, or takes less
        assertTrue(seen("huge-power", "tackle"))
        assertFalse(seen("huge-power", "swift"))
        assertTrue(seen("thick-fat", "splash", "ember"))
        assertFalse(seen("thick-fat", "splash", "tackle"))
        // It loses no HP to a poison
        val poisoned = { state: BattleState -> state.withPlayer { it.copy(status = Status.POISON) } }
        assertTrue(seen("magic-guard", "splash", change = poisoned))
        assertFalse(seen("magic-guard", "splash"))
        // Something misses because of it
        val sand = { state: BattleState -> state.copy(weather = WeatherState(Weather.SANDSTORM, 4)) }
        assertTrue(seen("sand-veil", "splash", "tackle", Always(90), sand))
        assertFalse(seen("sand-veil", "splash", "tackle", change = sand))
    }

    @Test
    fun `going before when it should not gives away Prankster and what makes it faster`() {
        fun seen(ability: String, own: String, rival: Int, change: (BattleState) -> BattleState = { it }) =
            after(able(ability, SNORLAX, "growl", "tackle"), plain(rival, "splash"), own, change = change).knows(ability)
        assertTrue(seen("prankster", "growl", charizard))
        assertFalse(seen("prankster", "tackle", charizard))
        assertFalse(seen("prankster", "growl", GEODUDE))
        val sunny = { state: BattleState -> state.copy(weather = WeatherState(Weather.SUN, 4)) }
        val even = { state: BattleState -> sunny(state).withRival { it.copy(stats = it.stats.copy(speed = state.player.current.stats.speed + 5)) } }
        assertTrue(seen("chlorophyll", "tackle", SNORLAX, even))
        assertFalse(seen("chlorophyll", "tackle", charizard, sunny))
    }

    @Test
    fun `the one a move gives it is known at once, and its own is not when it has it back`() {
        val seeded = after(able("thick-fat", SNORLAX, "splash"), plain(GEODUDE, "worry-seed"), "splash", "worry-seed")
        assertTrue(seeded.knows("insomnia"))
        assertFalse(seeded.knows("thick-fat"))
        val swapped = after(able("thick-fat", SNORLAX, "splash"), able("static", GEODUDE, "skill-swap"), "splash", "skill-swap")
        assertEquals("static", swapped.player.current.ability)
        assertTrue(swapped.knows("static") && swapped.knows("thick-fat"))
        assertTrue(after(able("thick-fat", SNORLAX, "splash"), able("static", GEODUDE, "role-play"), "splash", "role-play").knows("thick-fat"))
        assertTrue(duel(able("trace", SNORLAX, "splash"), able("static", GEODUDE, "splash")).knows("static"))
    }

    // Around it

    @Test
    fun `a leader never tries to leave when it cannot, even if it has not seen what traps it`() {
        val state = teams(
            listOf(able("magnet-pull", SQUIRTLE, "water-gun")),
            listOf(plain(CHARMANDER, "ember"), plain(BULBASAUR, "vine-whip")),
            TRAINER.copy(difficulty = Difficulty.BOSS),
        )
        assertTrue((1..40).any { BattleAi.action(state, Random(it)) is Action.Switch })
        // Turned into one of Steel once it was already there
        val steel = state.withRival { it.copy(typeOverride = listOf("steel", "fire")) }
        assertFalse(steel.knows("magnet-pull"))
        assertTrue((1..40).none { BattleAi.action(steel, Random(it)) is Action.Switch })
    }

    @Test
    fun `a battle saved before this still loads, and one of today keeps what has been seen`() {
        val state = against(Difficulty.HARD, absorber, "thunderbolt", "tackle").play("splash", "thunderbolt").state
        val saved = Json.encodeToString(state)
        assertEquals(state, Json.decodeFromString<BattleState>(saved))
        fun JsonObject.without(vararg keys: String) = JsonObject(filterKeys { it !in keys })
        val root = Json.parseToJsonElement(saved).jsonObject
        val old = JsonObject(
            root.without("arrived") + listOf("player", "rival").associateWith { side ->
                val team = root.getValue(side).jsonObject
                val members = team.getValue("members") as kotlinx.serialization.json.JsonArray
                JsonObject(team + ("members" to kotlinx.serialization.json.JsonArray(members.map { it.jsonObject.without("seenAbilities") })))
            },
        )
        assertFalse("seenAbilities" in old.toString())
        val loaded = Json.decodeFromString<BattleState>(old.toString())
        assertFalse(loaded.knows("volt-absorb"))
        assertTrue("thunderbolt" in choices(loaded))
    }

    @Test
    fun `in a versus battle nobody is told what has been seen`() {
        val state = teams(
            listOf(able("contrary", SNORLAX, "swords-dance")), listOf(plain(GEODUDE, "growl")), versusRules(experience = false),
        )
        val turn = BattleEngine.playVersus(state, mapOf(me to Action.UseMove("swords-dance"), foe to Action.UseMove("growl")), Unlucky())
        assertTrue(turn.state.knows("contrary"))
        for (side in SideId.entries) {
            assertFalse("seenAbilities" in Json.encodeToString(turn.state.viewFor(side)))
            assertFalse("contrary" in Json.encodeToString(turn.state.viewFor(foe)))
        }
    }
}
