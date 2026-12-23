package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.captures.NewPokemon
import dev.pokegame.pokedex.Pokedex
import kotlin.random.Random
import kotlin.test.assertEquals

const val SNORLAX = 143

/** Every choice below [until] is [value], or the last one when there are not that many */
class Always(private val value: Int) : Random() {
    override fun nextBits(bitCount: Int) = 0
    override fun nextInt(until: Int) = minOf(value, until - 1)
}

/** Draws [first] in the first choice there is among [among], and is unlucky in the rest */
class Draws(private val among: Int, private val first: Int) : Random() {
    private var drawn = false
    override fun nextBits(bitCount: Int) = 0
    override fun nextInt(until: Int): Int {
        if (drawn || until != among) return until - 1
        drawn = true
        return first
    }
}

/** One against one with no ability in the way. Charizard is faster than anybody else here, and Geodude slower */
abstract class DuelTest {
    protected val charizard = 6
    protected val me = SideId.PLAYER
    protected val foe = SideId.RIVAL

    protected fun able(ability: String, id: Int, vararg moves: String): NewPokemon = pokemon(id, 50, *moves).copy(ability = ability)

    protected fun plain(id: Int, vararg moves: String) = able(NO_ABILITY, id, *moves)

    protected fun teams(player: List<NewPokemon>, rival: List<NewPokemon>, rules: BattleRules = TRAINER) =
        BattleEngine.start(player, rival, rules, Unlucky()).state

    protected fun duel(player: NewPokemon, rival: NewPokemon = plain(GEODUDE, "splash", "tackle")) =
        teams(listOf(player), listOf(rival))

    protected fun BattleState.play(player: String, rival: String = "splash", random: Random = Unlucky()) =
        BattleEngine.playTurn(this, Action.UseMove(player), Action.UseMove(rival), random)

    /** Metronome brings out [move] */
    protected fun metronome(move: String) = Draws(METRONOME_MOVES.size, METRONOME_MOVES.indexOf(move).also { check(it >= 0) })

    protected fun TurnResult.failed(side: SideId = me) = Message(MessageKey.FAILED, side) in events
    protected fun TurnResult.told(side: SideId): List<MessageKey> = all<Message>().filter { it.side == side }.map { it.key }
    protected fun TurnResult.lostTo(source: DamageSource) = all<Damage>().filter { it.source == source }
    protected val TurnResult.mine get() = state.player.current
    protected val TurnResult.theirs get() = state.rival.current

    /** The copy the battle started with is as it was, whatever its moves and ability are now */
    protected fun assertKept(before: NewPokemon, after: Combatant) {
        assertEquals(before, after.pokemon)
        val home = after.recalled()
        assertEquals(before.moves, home.moves.map { it.id })
        assertEquals(before.moves.map { Pokedex.move(it).pp }, home.moves.map { it.maxPp })
        assertEquals(before.ability, home.ability)
        assertEquals(Pokedex.species(before.pokemonId).types, home.types)
        assertEquals(emptyMap(), home.stages)
    }
}
