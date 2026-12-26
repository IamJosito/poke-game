package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Heal
import dev.pokegame.battle.BattleEvent.Item
import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.Missed
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.captures.NewPokemon
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

private const val DIGLETT = 50
private const val UMBREON_TYPES = "dark"

class HauntingMovesTest : DuelTest() {
    private fun BattleState.mine(change: (Combatant) -> Combatant) = withPlayer(change)
    private fun BattleState.theirs(change: (Combatant) -> Combatant) = withRival(change)
    private fun NewPokemon.of(gender: String?) = copy(gender = gender)
    private fun NewPokemon.holding(item: String) = copy(heldItem = item)
    private fun marked(vararg marks: Volatile): (Combatant) -> Combatant = { it.copy(volatiles = it.volatiles + marks) }
    private fun TurnResult.hits(side: SideId) = lostTo(DamageSource.MOVE).filter { it.side == side }

    private fun pair(first: NewPokemon, rival: NewPokemon, rules: BattleRules = TRAINER) =
        teams(listOf(first, plain(RATTATA, "splash")), listOf(rival, plain(RATTATA, "splash")), rules)

    // Attract

    @Test
    fun `Attract makes the other sex fall in love, and nobody else`() {
        fun used(mine: String?, theirs: String?, ability: String = NO_ABILITY) =
            duel(plain(charizard, "attract").of(mine), able(ability, SNORLAX, "splash").of(theirs)).play("attract")
        val turn = used("male", "female")
        assertTrue(turn.theirs.infatuated)
        assertTrue(MessageKey.INFATUATED in turn.told(foe))
        assertTrue(Lasting.ATTRACT in turn.theirs.lasting)
        assertTrue(turn.state.play("attract").failed())
        for ((mine, theirs) in listOf("male" to "male", "male" to null, null to "female", null to null)) {
            val other = used(mine, theirs)
            assertFalse(other.theirs.infatuated)
            assertTrue(MessageKey.NO_EFFECT in other.told(foe))
        }
        assertFalse(used("male", "female", "oblivious").theirs.infatuated)
    }

    @Test
    fun `who is in love does not attack half the times`() {
        val state = duel(plain(charizard, "splash").of("male"), plain(SNORLAX, "tackle").of("female")).theirs { it.copy(infatuated = true) }
        val stopped = state.play("splash", "tackle", Draws(100, 0))
        assertTrue(MessageKey.IMMOBILIZED_BY_LOVE in stopped.told(foe))
        assertTrue(stopped.hits(me).isEmpty())
        assertEquals(1, state.play("splash", "tackle").hits(me).size)
    }

    @Test
    fun `a Destiny Knot gives the love back, and a Mental Herb gets rid of it`() {
        fun used(item: String) = duel(plain(charizard, "attract").of("male"), plain(SNORLAX, "splash").of("female").holding(item)).play("attract")
        val knot = used("destiny-knot")
        assertTrue(knot.mine.infatuated && knot.theirs.infatuated)
        assertTrue(Item(foe, SNORLAX, "destiny-knot", spent = false) in knot.events)
        assertFalse(used("mental-herb").theirs.infatuated)
    }

    // Electrify and Powder

    @Test
    fun `Electrify makes Electric what the target uses in that turn`() {
        val state = duel(plain(charizard, "electrify", "splash"), plain(SNORLAX, "tackle"))
        val turn = state.play("electrify", "tackle")
        assertEquals(2.0, turn.all<BattleEvent.Effectiveness>().single().multiplier)
        assertFalse(Volatile.ELECTRIFIED in turn.theirs.volatiles)
        assertTrue(turn.state.play("splash", "tackle").all<BattleEvent.Effectiveness>().isEmpty())
        // It is late once the target has moved
        val late = duel(plain(GEODUDE, "electrify"), plain(charizard, "tackle")).play("electrify", "tackle")
        assertTrue(late.failed())
        val dug = duel(plain(charizard, "electrify"), plain(SNORLAX, "tackle")).mine { it.copy(typeOverride = listOf("ground")) }
        assertTrue(dug.play("electrify", "tackle").hits(me).isEmpty())
    }

    @Test
    fun `Powder blows up on who uses fire in that turn, which does not get to attack`() {
        fun state(rival: NewPokemon) = duel(plain(SNORLAX, "powder"), rival)
        val burnt = state(plain(charizard, "ember")).play("powder", "ember")
        val max = burnt.theirs.stats.hp
        assertEquals(Damage(foe, (max + 2) / 4, max - (max + 2) / 4, DamageSource.POWDER), burnt.all<Damage>().single())
        assertTrue(MessageKey.POWDER_EXPLODED in burnt.told(foe))
        assertEquals(24, burnt.theirs.moves.single().pp)
        assertFalse(Volatile.POWDERED in burnt.theirs.volatiles)
        assertEquals(1, state(plain(charizard, "tackle")).play("powder", "tackle").hits(me).size)
        // A Grass type does not notice it, and Magic Guard does not suffer it, but its fire goes out
        assertEquals(1, state(plain(BULBASAUR, "ember")).play("powder", "ember").hits(me).size)
        val guarded = state(able("magic-guard", charizard, "ember")).play("powder", "ember")
        assertTrue(guarded.all<Damage>().isEmpty())
        // The rain is first
        val rainy = state(plain(charizard, "ember")).copy(weather = WeatherState(Weather.HEAVY_RAIN))
        assertTrue(rainy.play("powder", "ember").lostTo(DamageSource.POWDER).isEmpty())
    }

    // Seen through

    @Test
    fun `Foresight and Odor Sleuth let Normal and Fighting hit a Ghost, and its evasion counts no more`() {
        for (move in listOf("foresight", "odor-sleuth")) {
            val state = duel(plain(charizard, move, "tackle"), plain(GASTLY, "splash")).theirs { it.copy(stages = mapOf(Stat.EVASION to 6)) }
            assertTrue(state.play("tackle").hits(foe).isEmpty())
            val seen = state.play(move)
            assertTrue(MessageKey.IDENTIFIED in seen.told(foe))
            assertEquals(1, seen.state.play("tackle").hits(foe).size)
            assertTrue(seen.state.play(move).failed())
            // What lowers it still counts
            assertEquals(300, hitChance(moveOf("tackle"), seen.mine, seen.theirs.copy(stages = mapOf(Stat.EVASION to -6))))
        }
    }

    @Test
    fun `Miracle Eye lets Psychic hit a Dark type, and does not go with Foresight`() {
        val state = duel(plain(charizard, "miracle-eye", "psychic", "foresight"), plain(SNORLAX, "splash"))
            .theirs { it.copy(typeOverride = listOf(UMBREON_TYPES)) }
        assertTrue(state.play("psychic").hits(foe).isEmpty())
        val seen = state.play("miracle-eye")
        assertEquals(1, seen.state.play("psychic").hits(foe).size)
        assertTrue(seen.state.play("foresight").failed())
        assertTrue(state.play("foresight").state.play("miracle-eye").failed())
    }

    // Grudge

    @Test
    fun `Grudge leaves without PP the move that knocks out its user before it acts again`() {
        val state = pair(plain(charizard, "grudge", "splash"), plain(SNORLAX, "tackle", "splash")).mine { it.copy(hp = 1) }
        val turn = state.play("grudge", "tackle")
        assertEquals(0, turn.theirs.moves.first { it.id == "tackle" }.pp)
        assertTrue(Message(MessageKey.GRUDGED, foe, move = "tackle") in turn.events)
        val calm = state.play("grudge", "splash")
        assertTrue(Lasting.GRUDGE in calm.mine.lasting)
        assertEquals(34, calm.state.play("splash", "tackle").theirs.moves.first { it.id == "tackle" }.pp)
        // Not when it is the poison that ends it
        val poisoned = state.mine { it.copy(status = Status.POISON) }.play("grudge", "splash")
        assertTrue(poisoned.mine.fainted)
        assertFalse(poisoned.all<Message>().any { it.key == MessageKey.GRUDGED })
    }

    // Heal Block

    @Test
    fun `Heal Block stops moves, items, abilities and Leech Seed from giving HP back for five turns`() {
        val state = duel(plain(charizard, "heal-block", "splash"), able("rain-dish", SNORLAX, "recover", "absorb", "splash").holding("leftovers"))
            .theirs { it.copy(hp = 50, aquaRing = true) }.mine { it.copy(seeded = true) }.copy(weather = WeatherState(Weather.RAIN, 5))
        val turn = state.play("heal-block", "recover")
        assertTrue(Message(MessageKey.HEAL_BLOCKED, foe, amount = 5) in turn.events)
        assertTrue(Message(MessageKey.HEAL_BLOCK_STOPS, foe, move = "recover") in turn.events)
        assertTrue(turn.all<Heal>().none { it.side == foe })
        assertEquals(1, turn.lostTo(DamageSource.LEECH_SEED).size)
        assertEquals(50, turn.theirs.hp)
        for (move in listOf("recover", "absorb")) {
            assertEquals(Block(BlockReason.HEALING, 4), turn.state.blockOf(foe, move))
        }
        assertTrue(turn.state.play("heal-block").failed())
        var last = turn
        repeat(4) { last = last.state.play("splash") }
        assertTrue(MessageKey.HEAL_BLOCK_ENDED in last.told(foe))
        assertTrue(last.state.play("splash").all<Heal>().any { it.side == foe })
    }

    // Aim

    @Test
    fun `Mind Reader makes the next move sure, as Lock-On`() {
        val state = duel(plain(charizard, "mind-reader", "fissure", "dynamic-punch"), plain(SNORLAX, "splash"))
        val ready = state.play("mind-reader")
        assertTrue(MessageKey.LOCKED_ON in ready.told(me))
        assertEquals(1, ready.state.play("dynamic-punch").hits(foe).size)
        assertTrue(state.play("dynamic-punch").all<Missed>().isNotEmpty())
        assertTrue(ready.state.play("mind-reader").failed())
        assertTrue(state.theirs { it.copy(substitute = 20) }.play("mind-reader").failed())
    }

    // Nightmare

    @Test
    fun `a Nightmare takes a quarter each turn while it sleeps`() {
        val state = duel(plain(charizard, "nightmare", "splash"), plain(SNORLAX, "splash"))
        assertTrue(state.play("nightmare").failed())
        val asleep = state.theirs { it.copy(status = Status.SLEEP, statusTurns = 3) }
        val turn = asleep.play("nightmare")
        assertEquals(turn.theirs.stats.hp / 4, turn.lostTo(DamageSource.NIGHTMARE).single().amount)
        assertTrue(turn.state.play("nightmare").failed())
        val awake = turn.state.theirs { it.copy(statusTurns = 1) }.play("splash")
        assertTrue(awake.lostTo(DamageSource.NIGHTMARE).isEmpty())
        assertFalse(Volatile.HAVING_NIGHTMARES in awake.theirs.volatiles)
        val guarded = duel(plain(charizard, "nightmare"), able("magic-guard", SNORLAX, "splash"))
            .theirs { it.copy(status = Status.SLEEP, statusTurns = 3) }.play("nightmare")
        assertTrue(guarded.lostTo(DamageSource.NIGHTMARE).isEmpty())
    }

    @Test
    fun `nothing more is drawn at the end of a turn without a Nightmare`() {
        class Counted : Random() {
            var drawn = 0
            override fun nextBits(bitCount: Int) = 0.also { drawn++ }
            override fun nextInt(until: Int) = (until - 1).also { drawn++ }
        }
        // As fast as each other, so each time it is looked at is a draw
        val state = duel(plain(SNORLAX, "splash"), plain(SNORLAX, "splash"))
        val usual = Counted().also { state.play("splash", random = it) }.drawn
        val dreaming = state.theirs { marked(Volatile.HAVING_NIGHTMARES)(it).copy(status = Status.SLEEP, statusTurns = 4) }
        assertEquals(usual + 1, Counted().also { dreaming.play("splash", random = it) }.drawn)
    }

    // Kept there

    @Test
    fun `Octolock holds its target and lowers its defenses each turn while its user is there`() {
        val state = pair(plain(charizard, "octolock", "splash"), plain(SNORLAX, "splash"))
        val turn = state.play("octolock")
        assertTrue(turn.state.trapped(foe))
        assertEquals(
            listOf(StatChanged(foe, Stat.DEFENSE, -1, -1), StatChanged(foe, Stat.SPECIAL_DEFENSE, -1, -1)),
            turn.all<StatChanged>(),
        )
        assertEquals(-2, turn.state.play("splash").theirs.stage(Stat.DEFENSE))
        assertTrue(turn.state.play("octolock").failed())
        val gone = BattleEngine.playTurn(turn.state, Action.Switch(1), Action.UseMove("splash"), Unlucky())
        assertFalse(gone.state.trapped(foe))
        assertEquals(-1, gone.theirs.stage(Stat.DEFENSE))
        val ghost = pair(plain(charizard, "octolock"), plain(GASTLY, "splash")).play("octolock")
        assertTrue(MessageKey.NO_EFFECT in ghost.told(foe))
        val firm = pair(plain(charizard, "octolock"), able("clear-body", SNORLAX, "splash")).play("octolock")
        assertEquals(0, firm.theirs.stage(Stat.DEFENSE))
        assertTrue(firm.state.trapped(foe))
    }

    @Test
    fun `Spider Web holds as Mean Look, but a Protect stops it`() {
        val state = pair(plain(SNORLAX, "spider-web"), plain(charizard, "splash", "protect"))
        assertTrue(state.play("spider-web").state.trapped(foe))
        assertFalse(state.play("spider-web", "protect").state.trapped(foe))
        val ghost = pair(plain(SNORLAX, "spider-web"), plain(GASTLY, "splash")).play("spider-web")
        assertTrue(MessageKey.NO_EFFECT in ghost.told(foe))
        assertFalse(ghost.state.trapped(foe))
    }

    // Tar Shot and Telekinesis

    @Test
    fun `Tar Shot slows its target and makes fire twice as strong, only once`() {
        val state = duel(plain(charizard, "tar-shot", "ember"), plain(SNORLAX, "splash"))
        val turn = state.play("tar-shot")
        assertEquals(StatChanged(foe, Stat.SPEED, -1, -1), turn.all<StatChanged>().single())
        assertEquals(2.0, multiplierOf(moveOf("ember"), turn.mine, turn.theirs))
        val again = turn.state.play("tar-shot")
        assertEquals(-2, again.theirs.stage(Stat.SPEED))
        assertEquals(2.0, multiplierOf(moveOf("ember"), again.mine, again.theirs))
        assertEquals(1.0, multiplierOf(moveOf("tackle"), again.mine, again.theirs))
        assertTrue(again.state.theirs { it.copy(stages = mapOf(Stat.SPEED to -6)) }.play("tar-shot").failed())
        // It passes with the baton
        assertTrue(Volatile.TARRED in turn.theirs.recalled().receiving(turn.theirs).volatiles)
    }

    @Test
    fun `Telekinesis keeps its target in the air for three turns, where nothing misses it but Ground does nothing`() {
        val state = duel(plain(charizard, "telekinesis", "dynamic-punch", "earthquake", "fissure"), plain(SNORLAX, "splash"))
        val turn = state.play("telekinesis")
        assertTrue(LastingResponse(Lasting.TELEKINESIS, 2) in turn.state.rival.toResponse(turn.state, foe).members.single().lasting)
        val punched = turn.state.play("dynamic-punch")
        assertEquals(1, punched.hits(foe).size)
        assertTrue(turn.state.play("earthquake").hits(foe).isEmpty())
        // A knockout at once still has to aim
        assertEquals(30, hitChance(moveOf("fissure"), turn.mine, turn.theirs))
        assertTrue(turn.state.play("telekinesis").failed())
        val down = punched.state.play("dynamic-punch")
        assertTrue(MessageKey.LIFT_ENDED in down.told(foe))
        assertEquals(0, down.theirs.lifted)
    }

    @Test
    fun `Telekinesis does not lift who is brought down nor a Diglett, and Gravity ends it`() {
        fun state(rival: NewPokemon) = duel(plain(charizard, "telekinesis", "gravity", "smack-down"), rival)
        val snorlax = plain(SNORLAX, "splash")
        assertTrue(state(snorlax).theirs(marked(Volatile.GROUNDED)).play("telekinesis").failed())
        assertTrue(state(snorlax).theirs { it.copy(rooted = true) }.play("telekinesis").failed())
        assertTrue(MessageKey.NO_EFFECT in state(plain(DIGLETT, "splash")).play("telekinesis").told(foe))
        val lifted = state(snorlax).play("telekinesis").state
        val heavy = lifted.play("gravity")
        assertEquals(0, heavy.theirs.lifted)
        assertTrue(MessageKey.GROUNDED in heavy.told(foe))
        assertFalse(heavy.state.canUse(me, 0, heavy.mine.moves.first { it.id == "telekinesis" }))
        assertEquals(0, lifted.play("smack-down").theirs.lifted)
    }

    // Torment

    @Test
    fun `who is tormented cannot use the same move twice in a row`() {
        val state = duel(plain(charizard, "torment", "splash"), plain(SNORLAX, "tackle", "splash"))
        val turn = state.play("torment", "tackle")
        assertEquals(Block(BlockReason.TORMENTED), turn.state.blockOf(foe, "tackle"))
        assertEquals(listOf("splash"), turn.state.usableMoves(foe).map { it.id })
        val other = turn.state.play("splash", "splash")
        assertEquals(null, other.state.blockOf(foe, "tackle"))
        assertTrue(other.state.play("torment", "tackle").failed())
        // With no other it Struggles, and then it can use it again
        val single = duel(plain(charizard, "torment", "splash"), plain(SNORLAX, "tackle")).play("torment", "tackle")
        val struggling = single.state.play("splash", "tackle")
        assertTrue(MoveUsed(foe, BattleConfig.STRUGGLE) in struggling.events)
        assertTrue(MoveUsed(foe, "tackle") in struggling.state.play("splash", "tackle").events)
        // Both an Encore and the torment leave it with nothing
        val encored = turn.state.theirs { it.copy(encored = Encored("tackle", 3)) }
        assertTrue(encored.usableMoves(foe).isEmpty())
    }

    @Test
    fun `a Mental Herb gets rid of the torment and of a Heal Block`() {
        fun used(move: String) = duel(plain(charizard, move), plain(SNORLAX, "splash").holding("mental-herb")).play(move)
        assertFalse(Volatile.TORMENTED in used("torment").theirs.volatiles)
        assertEquals(0, used("heal-block").theirs.healBlock)
        assertEquals(null, used("torment").theirs.heldItem)
    }

    @Test
    fun `a Magic Coat gives them back and a Substitute stops those that do not go past it`() {
        fun coated(move: String) = duel(plain(charizard, "magic-coat").of("female"), plain(SNORLAX, move).of("male")).play("magic-coat", move)
        assertTrue(Volatile.TORMENTED in coated("torment").theirs.volatiles)
        assertTrue(coated("attract").theirs.infatuated)
        assertTrue(coated("heal-block").theirs.healBlock > 0)
        fun covered(move: String) = duel(plain(charizard, move).of("female"), plain(SNORLAX, "splash").of("male"))
            .theirs { it.copy(substitute = 20) }.play(move)
        assertTrue(Volatile.TORMENTED in covered("torment").theirs.volatiles)
        assertTrue(covered("attract").theirs.infatuated)
        for (move in listOf("heal-block", "octolock", "tar-shot", "telekinesis", "spider-web")) {
            assertTrue(covered(move).failed(), move)
        }
    }

    // Everything they leave

    @Test
    fun `all they leave is gone when it leaves, survives a reload and is seen by the other friend`() {
        val state = pair(plain(charizard, "splash"), plain(SNORLAX, "splash"), versusRules(experience = false)).theirs {
            marked(
                Volatile.TORMENTED, Volatile.OCTOLOCKED, Volatile.TARRED, Volatile.IDENTIFIED, Volatile.CORNERED,
                Volatile.GRUDGING, Volatile.TRICKED,
            )(it).copy(infatuated = true, lifted = 2, healBlock = 4, addedType = "ghost", shed = 1000)
        }
        assertEquals(state, Json.decodeFromString<BattleState>(Json.encodeToString(state)))
        assertEquals(state, state.mirrored().mirrored())
        val left = setOf(
            Lasting.TORMENT, Lasting.OCTOLOCK, Lasting.TAR_SHOT, Lasting.FORESIGHT, Lasting.NO_RETREAT, Lasting.GRUDGE,
            Lasting.POWER_TRICK, Lasting.ATTRACT, Lasting.TELEKINESIS, Lasting.HEAL_BLOCK, Lasting.AUTOTOMIZE,
        )
        assertEquals(left, state.viewFor(me).rival.members.first().lasting.map { it.id }.toSet())
        assertEquals(left, state.viewFor(foe).player.members.first().lasting.map { it.id }.toSet())
        val home = state.rival.current.recalled()
        assertTrue(home.lasting.isEmpty())
        assertEquals(listOf("normal"), home.types)
        assertEquals(0, home.shed)
    }

    // What the rival does with them

    private fun choices(rival: NewPokemon, player: NewPokemon = plain(SNORLAX, "tackle", "splash"), change: (BattleState) -> BattleState = { it }): Set<String> {
        val state = change(teams(listOf(player, plain(RATTATA)), listOf(rival), TRAINER.copy(difficulty = Difficulty.HARD)))
        return (0..60).map { (BattleAi.action(state.read(), Random(it)) as Action.UseMove).move }.toSet()
    }

    @Test
    fun `the rival uses them when they are worth a turn and never when they cannot work`() {
        fun wants(move: String, player: NewPokemon = plain(SNORLAX, "tackle", "splash"), rival: NewPokemon = plain(charizard, move, "tackle"), change: (BattleState) -> BattleState = { it }) =
            move in choices(rival, player, change)
        val lover = plain(charizard, "attract", "tackle").of("male")
        assertTrue(wants("attract", plain(SNORLAX, "tackle").of("female"), lover))
        assertFalse(wants("attract", plain(SNORLAX, "tackle").of("male"), lover))
        assertFalse(wants("attract", able("oblivious", SNORLAX, "tackle").of("female"), lover))
        assertTrue(wants("torment"))
        assertFalse(wants("torment") { state -> state.mine(marked(Volatile.TORMENTED)) })
        assertTrue(wants("heal-block", plain(SNORLAX, "recover")))
        assertFalse(wants("heal-block"))
        assertFalse(wants("nightmare"))
        assertTrue(wants("nightmare") { state -> state.mine { it.copy(status = Status.SLEEP, statusTurns = 3) } })
        assertTrue(wants("octolock"))
        assertFalse(wants("octolock", plain(GASTLY, "splash")))
        assertFalse(wants("foresight"))
        assertTrue(wants("foresight", plain(GASTLY, "splash")))
        assertTrue(wants("miracle-eye") { state -> state.mine { it.copy(stages = mapOf(Stat.EVASION to 2)) } })
        assertFalse(wants("powder"))
        assertTrue(wants("powder", plain(SNORLAX, "ember")) { state -> state.mine { it.copy(lastUsed = "ember") } })
        assertTrue(wants("tar-shot", rival = plain(charizard, "tar-shot", "ember")))
        assertFalse(wants("tar-shot"))
        assertTrue(wants("telekinesis", rival = plain(charizard, "telekinesis", "dynamic-punch")))
        assertFalse(wants("telekinesis"))
        assertTrue(wants("electrify", rival = plain(charizard, "electrify", "tackle")) { state -> state.theirs { it.copy(typeOverride = listOf("ground")) } })
        assertFalse(wants("electrify"))
        assertTrue(wants("spider-web") { state -> state.mine { it.copy(seeded = true) } })
        assertFalse(wants("spider-web"))
        assertTrue(wants("grudge") { state -> state.theirs { it.copy(hp = 5) } })
        assertFalse(wants("grudge"))
    }

    // Whole battles

    private val block = STAT_MOVES + GARDENING + CURING_MOVES + NATURE_MOVES + HAUNTING_MOVES +
        setOf("heal-bell", "mind-reader", "floral-healing", "shore-up")

    @Test
    fun `whole battles with all these moves always end, and leave the copies as they were`() {
        assertEquals(51, block.size)
        val abilities = listOf("intimidate", "trace", "pressure", "simple", "plus", "neutralizing-gas", "oblivious", "imposter")
        val items = listOf(null, "mental-herb", "leftovers", "destiny-knot", "ability-shield", "eject-pack")
        repeat(300) { seed ->
            val random = Random(seed)
            fun one(id: Int) = able(abilities.random(random), id, *(block.shuffled(random).take(3) + "tackle").toTypedArray())
                .copy(gender = listOf("male", "female", null).random(random), heldItem = items.random(random))
            val player = listOf(one(SNORLAX), one(charizard), one(BULBASAUR))
            val rival = listOf(one(GASTLY), one(PIKACHU), one(SNORLAX))
            var state = BattleEngine.start(player, rival, TRAINER.copy(difficulty = Difficulty.entries.random(random)), random).state
            var turns = 0
            while (state.phase != Phase.ENDED && turns++ < 1000) {
                state = if (state.phase == Phase.REPLACING) {
                    BattleEngine.replace(state, state.choices(me).random(random), random).state
                } else {
                    BattleEngine.playTurn(state, state.randomAction(me, random), BattleAi.action(state, random), random).state
                }
                assertTrue(SideId.entries.all { side -> state.team(side).members.all { it.hp in 0..it.stats.hp } }, "$seed")
            }
            assertEquals(Phase.ENDED, state.phase, "$seed")
            for ((before, after) in rival zip state.rival.members) {
                assertEquals(before.ability to before.moves, after.recalled().run { baseAbility to moves.map { it.id } }, "$seed")
                assertEquals(combatant(before).stats, after.recalled().stats, "$seed")
            }
        }
    }
}
