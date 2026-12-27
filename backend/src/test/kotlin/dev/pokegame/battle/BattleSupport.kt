package dev.pokegame.battle

import dev.pokegame.captures.NewPokemon
import kotlin.random.Random

const val BULBASAUR = 1
const val CHARMANDER = 4
const val CHARMELEON = 5
const val SQUIRTLE = 7
const val RATTATA = 19
const val PIKACHU = 25
const val GEODUDE = 74
const val GASTLY = 92

/** Always the highest roll: no critical hit, no secondary effect, full damage and a lost speed tie */
class Unlucky : Random() {
    override fun nextBits(bitCount: Int) = 0
    override fun nextInt(until: Int) = until - 1
}

/** Always the lowest roll: everything that may happen does, and damage is at 85 % */
class Lucky : Random() {
    override fun nextBits(bitCount: Int) = 0
    override fun nextInt(until: Int) = 0
}

fun pokemon(id: Int, level: Int, vararg moves: String, experience: Int = 0) =
    NewPokemon(id, false, level, "hardy", "none", null, moves.toList(), experience)

val TRAINER = BattleRules(OpponentKind.TRAINER, trainer = TrainerCategory.YOUNGSTER)

fun battle(player: NewPokemon, rival: NewPokemon, rules: BattleRules = TRAINER) =
    BattleEngine.start(listOf(player), listOf(rival), rules).state

/** A turn where each side uses its first move */
fun BattleState.turn(random: Random = Unlucky()): TurnResult = BattleEngine.playTurn(
    this,
    Action.UseMove(player.current.moves.first().id),
    Action.UseMove(rival.current.moves.first().id),
    random,
)

fun BattleState.withPlayer(change: (Combatant) -> Combatant) = copy(player = player.with(change(player.current)))

fun BattleState.withRival(change: (Combatant) -> Combatant) = copy(rival = rival.with(change(rival.current)))

/** The rival has already seen the ability of the Pokémon of the player that is out */
fun BattleState.read() = withPlayer { it.copy(seenAbilities = it.seenAbilities + it.baseAbility) }

inline fun <reified T : BattleEvent> TurnResult.all(): List<T> = events.filterIsInstance<T>()
