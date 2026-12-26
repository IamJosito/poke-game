package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Heal
import dev.pokegame.battle.BattleEvent.Revived
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.battle.BattleEvent.Switched
import dev.pokegame.captures.NewPokemon
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.json.Json
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val MAGNEMITE = 81

class LeavingMovesTest : DuelTest() {
    private val retreating = listOf("u-turn", "volt-switch", "flip-turn")
    private val second = plain(RATTATA, "tackle", "splash")

    private fun mine(vararg moves: String, rival: NewPokemon = plain(SNORLAX, "splash", "tackle", "pursuit"), rules: BattleRules = TRAINER) =
        teams(listOf(plain(charizard, *moves), second), listOf(rival, plain(RATTATA, "splash")), rules)

    private fun theirs(vararg moves: String, player: NewPokemon = plain(SNORLAX, "splash", "tackle", "pursuit"), rules: BattleRules = TRAINER) =
        teams(listOf(player, second), listOf(plain(charizard, *moves), second), rules)

    private fun BattleState.comesOut(index: Int = 1) = BattleEngine.replace(this, index, Unlucky())

    private fun BattleState.friends(mine: Action, theirs: Action) =
        BattleEngine.playVersus(this, mapOf(me to mine, foe to theirs).filterKeys { it in awaiting }, Unlucky())

    private fun BattleState.friends(mine: String, theirs: String) = friends(Action.UseMove(mine), Action.UseMove(theirs))

    @Test
    fun `their user hits and goes back, and the player chooses who comes out`() {
        for (move in retreating) {
            val hit = mine(move).play(move, "tackle")
            assertEquals(1, hit.lostTo(DamageSource.MOVE).size, move)
            assertEquals(Phase.REPLACING, hit.state.phase, move)
            assertEquals(move, hit.state.player.toResponse(hit.state, me).leavingWith, move)
            // What is left of the turn is for who comes out
            val out = hit.state.comesOut()
            assertEquals(Switched(me, 0, 1), out.all<Switched>().single(), move)
            assertEquals(me, out.lostTo(DamageSource.MOVE).single().side, move)
            assertEquals(RATTATA, out.mine.pokemon.pokemonId, move)
            assertEquals(Phase.CHOOSING, out.state.phase, move)
            assertNull(out.state.player.toResponse(out.state, me).leavingWith, move)
        }
    }

    @Test
    fun `the rival chooses at once`() {
        for (move in retreating) {
            val turn = theirs(move).play("tackle", move)
            assertEquals(Switched(foe, 0, 1), turn.all<Switched>().single(), move)
            assertEquals(listOf(me, foe), turn.lostTo(DamageSource.MOVE).map { it.side }, move)
            assertEquals(Phase.CHOOSING, turn.state.phase, move)
        }
    }

    @Test
    fun `with nobody else, or without hitting, they only hit or do nothing`() {
        for (move in retreating) {
            val alone = duel(plain(charizard, move), plain(SNORLAX, "splash")).play(move)
            assertEquals(1, alone.lostTo(DamageSource.MOVE).size, move)
            assertEquals(Phase.CHOOSING, alone.state.phase, move)
            val guarded = mine(move, rival = plain(SNORLAX, "protect")).withPlayer { it.copy(stats = it.stats.copy(speed = 1)) }.play(move, "protect")
            assertEquals(Phase.CHOOSING, guarded.state.phase, move)
        }
        val immune = mine("volt-switch", rival = plain(GEODUDE, "splash")).play("volt-switch")
        assertEquals(Phase.CHOOSING, immune.state.phase)
        assertEquals(0, immune.state.player.active)
    }

    @Test
    fun `they leave even if they were trapped, and also when they knock out`() {
        assertEquals(Phase.REPLACING, mine("u-turn").withPlayer { it.copy(trapTurns = 4, held = true) }.play("u-turn").state.phase)
        val knocked = mine("u-turn").withRival { it.copy(hp = 1) }.play("u-turn")
        assertTrue(knocked.theirs.fainted)
        assertEquals(Phase.REPLACING, knocked.state.phase)
        assertEquals(1, knocked.state.comesOut().state.rival.active)
        val last = teams(listOf(plain(charizard, "u-turn"), second), listOf(plain(SNORLAX, "splash"))).withRival { it.copy(hp = 1) }.play("u-turn")
        assertEquals(Outcome.WON, last.state.outcome)
        assertEquals(emptyList(), last.all<Switched>())
    }

    @Test
    fun `an Eject Button takes the other one out instead, and a Red Card chooses for them`() {
        val button = mine("u-turn", rival = plain(SNORLAX, "splash").copy(heldItem = "eject-button")).play("u-turn")
        assertEquals(listOf(foe), button.all<Switched>().map { it.side })
        assertEquals(Phase.CHOOSING, button.state.phase)
        val card = mine("u-turn", rival = plain(SNORLAX, "splash").copy(heldItem = "red-card")).play("u-turn")
        assertTrue(MessageKey.DRAGGED_OUT in card.told(me))
        assertEquals(Phase.CHOOSING, card.state.phase)
        assertEquals(1, card.all<Switched>().size)
    }

    @Test
    fun `a Pursuit gets to them on their way out, twice as strong`() {
        for (move in retreating + "parting-shot") {
            val chased = mine(move).withRival { it.copy(stages = mapOf(Stat.ATTACK to -6)) }.play(move, "pursuit")
            val hit = chased.lostTo(DamageSource.MOVE).single { it.side == me }
            assertEquals(Phase.REPLACING, chased.state.phase, move)
            val usual = mine("splash").withRival { it.copy(stages = mapOf(Stat.ATTACK to -6)) }.play("splash", "pursuit").lostTo(DamageSource.MOVE).single()
            assertTrue(hit.amount > usual.amount, move)
            // It has already been used
            assertEquals(emptyList(), chased.state.comesOut().lostTo(DamageSource.MOVE), move)
            val fallen = mine(move).withPlayer { it.copy(hp = 1) }.play(move, "pursuit")
            assertTrue(fallen.mine.fainted, move)
            assertEquals(1, fallen.all<BattleEvent.Fainted>().count { it.side == me }, move)
        }
        // Baton Pass is already over when it would come, and Teleport always waits for it
        assertEquals(emptyList(), mine("baton-pass").play("baton-pass", "pursuit").lostTo(DamageSource.MOVE))
        fun taken(move: String) = mine(move).play(move, "pursuit").lostTo(DamageSource.MOVE).single().amount
        assertEquals(taken("splash"), taken("teleport"))
        val rival = theirs("u-turn").play("pursuit", "u-turn")
        assertEquals(listOf(me, foe), rival.lostTo(DamageSource.MOVE).map { it.side })
        assertEquals(1, rival.state.rival.active)
    }

    @Test
    fun `Parting Shot lowers two stats and leaves, unless nothing goes down`() {
        val shot = mine("parting-shot").play("parting-shot")
        assertEquals(mapOf(Stat.ATTACK to -1, Stat.SPECIAL_ATTACK to -1), shot.theirs.stages)
        assertEquals(Phase.REPLACING, shot.state.phase)
        val clear = mine("parting-shot", rival = able("clear-body", SNORLAX, "splash")).play("parting-shot")
        assertEquals(Phase.CHOOSING, clear.state.phase)
        val least = mine("parting-shot").withRival { it.copy(stages = mapOf(Stat.ATTACK to -6, Stat.SPECIAL_ATTACK to -6)) }.play("parting-shot")
        assertEquals(Phase.CHOOSING, least.state.phase)
        val one = mine("parting-shot").withRival { it.copy(stages = mapOf(Stat.ATTACK to -6)) }.play("parting-shot")
        assertEquals(Phase.REPLACING, one.state.phase)
        val deaf = mine("parting-shot", rival = able("soundproof", SNORLAX, "splash")).play("parting-shot")
        assertEquals(Phase.CHOOSING, deaf.state.phase)
        // With nobody else it still lowers them
        assertEquals(2, duel(plain(charizard, "parting-shot"), plain(SNORLAX, "splash")).play("parting-shot").theirs.stages.size)
    }

    @Test
    fun `given back by a Magic Coat, it is the other one that leaves`() {
        val coated = mine("parting-shot", rival = plain(SNORLAX, "magic-coat")).play("parting-shot", "magic-coat")
        assertEquals(mapOf(Stat.ATTACK to -1, Stat.SPECIAL_ATTACK to -1), coated.mine.stages)
        assertEquals(listOf(foe), coated.all<Switched>().map { it.side })
        assertEquals(Phase.CHOOSING, coated.state.phase)
    }

    @Test
    fun `Chilly Reception brings the snow and leaves, and either of the two is enough`() {
        val joke = mine("chilly-reception").play("chilly-reception")
        assertTrue(MessageKey.JOKE in joke.told(me))
        assertEquals(Weather.SNOW, joke.state.weather?.id)
        assertEquals(Phase.REPLACING, joke.state.phase)
        val snowing = mine("chilly-reception").copy(weather = WeatherState(Weather.SNOW, 3)).play("chilly-reception")
        assertEquals(Phase.REPLACING, snowing.state.phase)
        val alone = duel(plain(charizard, "chilly-reception")).play("chilly-reception")
        assertFalse(alone.failed())
        assertTrue(alone.state.play("chilly-reception").failed())
    }

    @Test
    fun `Circle Throw sends another one out, or only hits when there is none`() {
        val thrown = mine("circle-throw").play("circle-throw", random = Always(50))
        assertEquals(1, thrown.state.rival.active)
        assertTrue(MessageKey.DRAGGED_OUT in thrown.told(foe))
        val rooted = mine("circle-throw").withRival { it.copy(rooted = true) }.play("circle-throw", random = Always(50))
        assertEquals(0, rooted.state.rival.active)
        val wild = teams(listOf(plain(charizard, "circle-throw")), listOf(plain(SNORLAX, "splash")), BattleRules(OpponentKind.WILD, canFlee = true))
            .play("circle-throw", random = Always(50))
        assertEquals(1, wild.lostTo(DamageSource.MOVE).size)
        assertEquals(Phase.CHOOSING, wild.state.phase)
    }

    @Test
    fun `Lunar Dance gives back all the HP, the PP and the status to who needs it`() {
        val state = mine("lunar-dance")
        val spent = state.copy(player = state.player.copy(members = state.player.members.mapIndexed { index, it ->
            if (index == 0) it else it.copy(hp = 1, status = Status.BURN, moves = it.moves.map { move -> move.copy(pp = 1) })
        }))
        val danced = spent.play("lunar-dance")
        assertTrue(danced.mine.fainted)
        val out = danced.state.comesOut()
        assertTrue(MessageKey.MOON_GRANTED in out.told(me))
        assertEquals(out.mine.stats.hp, out.mine.hp)
        assertNull(out.mine.status)
        assertTrue(out.mine.moves.all { it.pp == it.maxPp })
        assertEquals(emptySet(), out.state.moonlit)
        // It waits for one that needs it
        assertEquals(setOf(me), state.play("lunar-dance").state.comesOut().state.moonlit)
        assertTrue(duel(plain(charizard, "lunar-dance")).play("lunar-dance").failed())
    }

    @Test
    fun `Wish heals whoever is out at the end of the next turn`() {
        val state = mine("wish", "u-turn", "splash").withPlayer { it.copy(hp = 1) }
        val made = state.play("wish")
        assertEquals(1, made.mine.hp)
        assertEquals(made.state, Json.decodeFromString(Json.encodeToString(made.state)))
        assertTrue(made.state.play("wish").let { MessageKey.FAILED in it.told(me) && it.mine.hp > 1 })
        val granted = made.state.play("splash")
        assertTrue(MessageKey.WISH_FULFILLED in granted.told(me))
        assertEquals(1 + granted.mine.stats.hp / 2, granted.mine.hp)
        assertEquals(emptyMap(), granted.state.made)
        // Somebody else, who gets half the HP of who made it
        val hurt = made.state.copy(player = made.state.player.copy(members = made.state.player.members.map { it.copy(hp = 1) }))
        val other = hurt.play("u-turn").state.comesOut()
        assertEquals(minOf(1 + granted.mine.stats.hp / 2, other.mine.stats.hp), other.mine.hp)
        // Nobody to heal
        val full = mine("wish", "splash").play("wish").state.play("splash")
        assertEquals(emptyList(), full.all<Heal>())
        assertEquals(emptyMap(), full.state.made)
        val blocked = made.state.withPlayer { it.copy(healBlock = 2) }.play("splash")
        assertEquals(1, blocked.mine.hp)
    }

    private fun BattleState.fallen(side: SideId, index: Int = 1): BattleState {
        val team = team(side).run { copy(members = members.mapIndexed { at, it -> if (at == index) it.copy(hp = 0, status = Status.BURN) else it }) }
        return if (side == me) copy(player = team) else copy(rival = team)
    }

    @Test
    fun `Revival Blessing brings back the one the player chooses, with half its HP`() {
        val state = teams(listOf(plain(charizard, "revival-blessing"), second, plain(GASTLY, "lick")), listOf(plain(SNORLAX, "tackle")))
        assertTrue(state.play("revival-blessing", "tackle").failed())
        val asked = state.fallen(me).play("revival-blessing", "tackle")
        assertEquals(Phase.REPLACING, asked.state.phase)
        assertTrue(asked.state.player.toResponse(asked.state, me).reviving)
        assertEquals(listOf(1), asked.state.choices(me))
        assertEquals(asked.state, Json.decodeFromString(Json.encodeToString(asked.state)))
        assertFailsWith<IllegalArgumentException> { asked.state.comesOut(2) }
        val back = asked.state.comesOut(1)
        val revived = back.state.player.members[1]
        assertEquals(revived.stats.hp / 2, revived.hp)
        assertNull(revived.status)
        assertEquals(listOf(Revived(me, 1, revived.hp)), back.all<Revived>())
        assertEquals(emptyList(), back.all<Switched>())
        assertEquals(0, back.state.player.active)
        // The turn goes on
        assertEquals(me, back.lostTo(DamageSource.MOVE).single().side)
        assertFalse(back.state.player.toResponse(back.state, me).reviving)
        assertTrue(back.state.play("revival-blessing", "tackle").told(me).contains(MessageKey.NO_PP))
    }

    @Test
    fun `the rival brings back the best one, and a blessed one still counts for Last Respects`() {
        val state = theirs("revival-blessing").fallen(foe)
        val turn = state.play("splash", "revival-blessing")
        assertEquals(1, turn.all<Revived>().single().index)
        assertEquals(1, turn.state.rival.members[1].revivals)
        val move = Pokedex.move("last-respects")
        fun power(state: BattleState) = changedPower(move, 50, state.rival.current, state.player.current, Conditions(), state.rival)
        assertEquals(100, power(state))
        assertEquals(100, power(turn.state))
    }

    @Test
    fun `against a friend each one chooses, with the same rules as Baton Pass`() {
        for (move in retreating + listOf("parting-shot", "chilly-reception", "shed-tail")) {
            val state = mine(move, rules = versusRules(false))
            val left = state.friends(move, "tackle").state
            assertEquals(setOf(me), left.awaiting, move)
            assertTrue(BattleEngine.allows(left, me, Action.Switch(1)))
            assertFalse(BattleEngine.allows(left, me, Action.Switch(0)))
            assertEquals(Action.Switch(1), left.randomAction(me))
            assertEquals(move, left.viewFor(me).player.leavingWith)
            assertFalse(left.viewFor(foe).choosing)
            val out = BattleEngine.playVersus(left, mapOf(me to Action.Switch(1)), Unlucky())
            assertEquals(1, out.state.player.active, move)
            assertEquals(Phase.CHOOSING, out.state.phase, move)
            assertEquals(setOf(me, foe), out.state.awaiting, move)
        }
    }

    @Test
    fun `against a friend, two that leave at once choose at once`() {
        val state = teams(
            listOf(plain(charizard, "parting-shot"), second),
            listOf(plain(SNORLAX, "splash").copy(heldItem = "eject-pack"), second),
            versusRules(false),
        )
        val both = state.friends("parting-shot", "splash").state
        assertEquals(setOf(me, foe), both.awaiting)
        val out = BattleEngine.playVersus(both, mapOf(me to Action.Switch(1), foe to Action.Switch(1)), Unlucky()).state
        assertEquals(listOf(1, 1), listOf(out.player.active, out.rival.active))
        assertEquals(setOf(me, foe), out.awaiting)
        // Against the rival of the story, the player chooses and the rival does it at once
        val story = theirs("parting-shot", player = plain(SNORLAX, "splash").copy(heldItem = "eject-pack")).play("splash", "parting-shot")
        assertEquals(Phase.REPLACING, story.state.phase)
        assertEquals(1, story.state.rival.active)
        assertEquals(1, story.state.comesOut().state.player.active)
    }

    @Test
    fun `against a friend the Revival Blessing and the Wish are seen from the right side`() {
        val state = theirs("revival-blessing", "wish", rules = versusRules(false)).fallen(foe)
        val asked = state.friends("splash", "revival-blessing").state
        assertEquals(setOf(foe), asked.awaiting)
        assertTrue(asked.viewFor(foe).player.reviving)
        assertEquals(Action.Switch(1), asked.randomAction(foe))
        assertFalse(BattleEngine.allows(asked, foe, Action.Switch(0)))
        val back = BattleEngine.playVersus(asked, mapOf(foe to Action.Switch(1)), Unlucky())
        assertEquals(me, back.events.viewFor(foe).filterIsInstance<Revived>().single().side)
        val wished = state.friends("splash", "wish").state
        assertEquals(setOf(me), wished.mirrored().made.keys)
        assertEquals(wished, wished.mirrored().mirrored())
        assertEquals(setOf(foe), asked.mirrored().mirrored().reviving)
    }

    @Test
    fun `each friend sees everything of the block from their own side`() {
        val state = mine("wish", rules = versusRules(false)).copy(
            moonlit = setOf(foe),
            made = mapOf(me to MadeWish(10, 1)),
            shedding = setOf(me),
            reviving = setOf(foe),
        ).withPlayer { it.copy(substitute = 5, lock = Lock(LockKind.CHARGE, "sky-drop")) }.withRival { it.copy(aloft = true) }
        val turned = state.mirrored()
        assertEquals(setOf(me), turned.moonlit)
        assertEquals(setOf(foe), turned.made.keys)
        assertEquals(setOf(foe), turned.shedding)
        assertEquals(setOf(me), turned.reviving)
        assertTrue(turned.rival.current.substitute == 5 && turned.player.current.aloft)
        assertEquals(state, turned.mirrored())
        val seen = state.viewFor(foe)
        assertTrue(seen.rival.members[0].substitute && seen.player.members[0].aloft && seen.player.reviving)
        assertEquals("sky-drop", seen.rival.members[0].hiding)
        val events = listOf(
            BattleEvent.SubstituteChanged(me, SubstitutePhase.HIT),
            Revived(foe, 1, 10),
            Switched(me, 0, 1, substitute = true),
        )
        assertEquals(
            listOf(
                BattleEvent.SubstituteChanged(foe, SubstitutePhase.HIT),
                Revived(me, 1, 10),
                Switched(foe, 0, 1, substitute = true),
            ),
            events.viewFor(foe),
        )
    }

    @Test
    fun `nothing of the block gives away an item the friend has not seen`() {
        for (move in listOf("substitute", "fly", "wish", "sky-drop", "u-turn", "parting-shot", "shed-tail", "obstruct", "magic-coat")) {
            val held = plain(charizard, move).copy(heldItem = "shed-shell")
            val state = teams(listOf(held, second), listOf(plain(BULBASAUR, "splash"), second), versusRules(false))
            val turn = state.friends(move, "splash")
            val told = Json.encodeToString(turn.events.viewFor(foe)) + Json.encodeToString(turn.state.viewFor(foe))
            assertFalse("shed-shell" in told, move)
            // Without it, the friend is told exactly the same
            val without = teams(listOf(plain(charizard, move), second), listOf(plain(BULBASAUR, "splash"), second), versusRules(false))
                .friends(move, "splash")
            assertEquals(Json.encodeToString(without.events.viewFor(foe)) + Json.encodeToString(without.state.viewFor(foe)), told, move)
        }
    }

    private fun picks(state: BattleState, random: Random = Lucky()) = (BattleAi.action(state, random) as Action.UseMove).move

    private fun thinker(vararg moves: String, foe: Int = 131, difficulty: Difficulty = Difficulty.HARD) = teams(
        listOf(plain(foe, "tackle"), second),
        listOf(plain(charizard, *moves), plain(MAGNEMITE, "tackle")),
        BattleRules(OpponentKind.TRAINER, difficulty),
    )

    @Test
    fun `a rival goes back when the foe has the upper hand`() {
        assertEquals("u-turn", picks(thinker("u-turn", "ember"), Unlucky()))
        assertEquals("parting-shot", picks(thinker("parting-shot", "ember")))
        assertEquals("ember", picks(thinker("parting-shot", "ember", foe = SNORLAX)))
        assertEquals("chilly-reception", picks(thinker("chilly-reception", "ember")))
        assertEquals("ember", picks(thinker("chilly-reception", "ember", foe = SNORLAX)))
    }

    @Test
    fun `a rival wishes, dances and blesses only when somebody needs it`() {
        fun anything(state: BattleState) = (0..20).map { picks(state, Random(it)) }.toSet()
        for (move in listOf("revival-blessing", "lunar-dance")) {
            assertEquals(setOf("ember"), anything(thinker(move, "ember", difficulty = Difficulty.EASY).withRival { it.copy(hp = 1) }), move)
        }
        assertEquals("revival-blessing", picks(thinker("revival-blessing", "ember").fallen(foe)))
        assertEquals("wish", picks(thinker("wish", "ember").withRival { it.copy(hp = it.stats.hp * 3 / 5) }))
        assertEquals("ember", picks(thinker("wish", "ember")))
        assertEquals(setOf("ember"), anything(thinker("wish", "ember", difficulty = Difficulty.EASY).copy(made = mapOf(foe to MadeWish(1, 1)))))
        val low = thinker("parting-shot", "ember", difficulty = Difficulty.EASY).withPlayer { it.copy(stages = mapOf(Stat.ATTACK to -6, Stat.SPECIAL_ATTACK to -6)) }
        assertEquals(setOf("ember"), anything(low))
    }

    @Test
    fun `whole battles with every move of the block always end, also loaded again at each step`() {
        val pool = listOf(
            "bounce", "electro-shot", "fly", "freeze-shock", "geomancy", "ice-burn", "meteor-beam", "phantom-force", "razor-wind",
            "shadow-force", "skull-bash", "sky-drop", "solar-blade", "baneful-bunker", "burning-bulwark", "crafty-shield",
            "kings-shield", "mat-block", "obstruct", "silk-trap", "spiky-shield", "magic-coat", "snatch", "substitute", "shed-tail",
            "chilly-reception", "circle-throw", "flip-turn", "parting-shot", "u-turn", "volt-switch", "lunar-dance",
            "revival-blessing", "wish",
            "pursuit", "gravity", "smack-down", "gust", "baton-pass", "teleport", "metronome", "roar", "leech-seed", "tackle", "surf",
        )
        assertTrue(pool.none { it in Pokedex.disabledMoves })
        val items = listOf(null, "eject-button", "eject-pack", "red-card", "power-herb", "life-orb", "sitrus-berry")
        val abilities = listOf(NO_ABILITY, "intimidate", "infiltrator", "no-guard", "natural-cure", "arena-trap")
        fun team(random: Random) = List(3) {
            able(abilities.random(random), listOf(RATTATA, GEODUDE, charizard, GASTLY, SNORLAX, MAGNEMITE).random(random), *pool.shuffled(random).take(4).toTypedArray())
                .copy(heldItem = items.random(random))
        }
        repeat(400) { seed ->
            val random = Random(seed)
            val (mine, theirs) = team(random) to team(random)
            var state = BattleEngine.start(mine, theirs, versusRules(false), random).state
            var steps = 0
            while (state.phase != Phase.ENDED && steps++ < 2000) {
                val actions = state.awaiting.associateWith { state.randomAction(it, random) }
                assertTrue(actions.all { (side, action) -> BattleEngine.allows(state, side, action) }, "seed $seed")
                state = Json.decodeFromString(Json.encodeToString(BattleEngine.playVersus(state, actions, random).state))
            }
            assertEquals(Phase.ENDED, state.phase, "seed $seed")
            mine.zip(state.player.members).forEach { (before, after) -> assertKept(before, after) }

            var story = BattleEngine.start(mine, theirs, BattleRules(OpponentKind.TRAINER, Difficulty.entries[seed % 5], givesExperience = false), random).state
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
        }
    }
}
