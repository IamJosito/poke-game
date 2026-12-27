package dev.pokegame.battle

import dev.pokegame.pokedex.Pokedex
import dev.pokegame.shop.BallCatalog
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlin.math.pow
import kotlin.random.Random

/**
 * How a throw went, which only the browser sees; [attempts] is how many plain throws it is worth, as in
 * `Minigames/CircleCatch/capture-rules.ts` of the frontend.
 */
@Serializable
enum class ThrowQuality(val attempts: Double) {
    @SerialName("missed")
    MISSED(0.0),

    @SerialName("normal")
    NORMAL(1.0),

    @SerialName("nice")
    NICE(1.2),

    @SerialName("great")
    GREAT(1.5),

    @SerialName("excellent")
    EXCELLENT(2.0),
}

/** The wild Pokémon of a battle can be caught; [ranked] when its copy counts for the rankings */
@Serializable
data class CatchRules(val ranked: Boolean = true)

/** It catches whatever it hits */
private const val SURE_BALL = "master-ball"

/** The chance of a plain throw at the easiest species with all its HP */
private const val EASIEST_CHANCE = 0.4
private const val RATE_CURVE = 0.75

/** How many plain throws one is worth for a Pokémon with no HP left; with all of it, it is only one */
private const val WEAKEST_ATTEMPTS = 5.0

private const val SHAKE_CHECKS = 4

/**
 * The chance, from 0 to 1, of catching a Pokémon of that [captureRate] with [hp] left of [maxHp]. With all
 * its HP it is the one of the minigame without a streak, and each HP lost makes the throw count
 * for more attempts.
 */
fun catchChance(captureRate: Int, hp: Int, maxHp: Int, quality: ThrowQuality): Double {
    val plain = EASIEST_CHANCE * (captureRate / 255.0).pow(RATE_CURVE)
    val weakness = WEAKEST_ATTEMPTS - (WEAKEST_ATTEMPTS - 1) * hp / maxHp
    return 1 - (1 - plain).pow(quality.attempts * weakness)
}

/** Whether a ball can be thrown now: never at who cannot be seen, underground, up in the air or gone */
internal fun BattleState.canThrow(): Boolean =
    rules.catching != null && rules.opponent == OpponentKind.WILD && phase == Phase.CHOOSING &&
        player.current.lock == null && !player.current.aloft && !hidden(rival.current)

internal fun BattleState.allows(action: Action.ThrowBall): Boolean = canThrow() && action.ball in BallCatalog.BALLS

/**
 * The ball goes before any move. As in the games it passes several checks in a row, each one a shake, which
 * all together succeed with exactly the chance there is. A Pokémon caught gives the experience of a
 * beaten one, and the battle is over.
 */
internal fun BattleTurn.throwBall(action: Action.ThrowBall) {
    val target = active(SideId.RIVAL)
    val chance = when {
        action.quality == ThrowQuality.MISSED -> 0.0
        action.ball == SURE_BALL -> 1.0
        else -> catchChance(
            Pokedex.species(target.pokemon.pokemonId).captureRate,
            target.hp,
            target.stats.hp,
            action.quality,
        )
    }
    val passed = if (chance == 0.0) 0 else shakesPassed(chance, random)
    val caught = passed == SHAKE_CHECKS
    emit(BattleEvent.BallThrown(action.ball, minOf(passed, SHAKE_CHECKS - 1), caught))
    if (!caught) return
    if (state.rules.givesExperience) awardExperience(SideId.PLAYER)
    finish(Outcome.CAUGHT)
}

private fun shakesPassed(chance: Double, random: Random): Int {
    val each = chance.pow(1.0 / SHAKE_CHECKS)
    var passed = 0
    while (passed < SHAKE_CHECKS && (chance >= 1 || random.nextDouble() < each)) passed++
    return passed
}

/** What the wild Pokémon still holds of what it brought, which goes with it when it is caught */
internal fun BattleState.itemOfCaught(): String? = rival.current.run { heldItem.takeIf { itemOwner == null } }
