package dev.pokegame.battle

import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex
import kotlin.random.Random

/** The roll the AI counts on, about the middle one */
private const val USUAL_ROLL = 92

/** How the rival plays, by the difficulty of the battle */
object BattleAi {
    fun action(state: BattleState, random: Random = Random.Default): Action {
        val self = state.rival.current
        val foe = state.player.current
        self.lock?.let { return Action.UseMove(it.move) }
        val all = state.rival.usableMoves.map { Pokedex.move(it.id) }
        if (all.isEmpty()) {
            return Action.UseMove(BattleConfig.STRUGGLE)
        }
        // It only faints itself to finish the foe or when it has little left
        val usable = all.filter {
            it.id !in BattleConfig.SELF_FAINTING || self.hp * 4 <= self.stats.hp || expected(it, self, foe) >= foe.hp
        }.ifEmpty { all }
        val move = when (state.rules.difficulty) {
            Difficulty.EASY -> usable.random(random)
            Difficulty.NORMAL ->
                if (random.nextInt(4) == 0) usable.random(random) else strongest(usable, self, foe, random)
            Difficulty.HARD, Difficulty.VERY_HARD -> smart(usable, self, foe, random)
            // Gym leaders also switch when the player has the upper hand
            Difficulty.BOSS -> {
                betterMatchup(state)?.let { return Action.Switch(it) }
                smart(usable, self, foe, random)
            }
        }
        return Action.UseMove(move.id)
    }

    /** Who the rival sends out after a fainted one: in order, or the best one against the player */
    fun replacement(state: BattleState): Int {
        val bench = state.rival.bench
        if (state.rules.difficulty <= Difficulty.NORMAL) {
            return bench.first()
        }
        return bench.maxBy { matchup(state.rival.members[it], state.player.current) }
    }

    /** The damage [move] can be expected to do, counting how often it hits */
    private fun expected(move: Move, self: Combatant, foe: Combatant): Int {
        if (move.damageClass == "status" || typeMultiplier(move.type, self, foe.types) == 0.0) return 0
        if (cannotWork(move, self, foe)) return 0
        val amount = when (move.id) {
            in BattleConfig.LEVEL_DAMAGE -> self.pokemon.level
            in BattleConfig.HALF_DAMAGE -> foe.hp / 2
            else -> {
                val hits = move.effect.minHits ?: 1
                val physical = move.damageClass == "physical"
                hits * damage(self, foe, move.power ?: 0, move.type, physical, roll = USUAL_ROLL)
            }
        }
        return amount * (hitChance(move, self, foe) ?: 100) / 100
    }

    private fun strongest(moves: List<Move>, self: Combatant, foe: Combatant, random: Random): Move {
        val best = moves.maxOf { expected(it, self, foe) }
        return moves.filter { expected(it, self, foe) == best }.random(random)
    }

    /** Finishes the foe when it can, and uses statuses and stats while it is healthy */
    private fun smart(moves: List<Move>, self: Combatant, foe: Combatant, random: Random): Move {
        val finishers = moves.filter { expected(it, self, foe) >= foe.hp }
        if (finishers.isNotEmpty()) {
            return finishers.maxWith(compareBy<Move> { it.priority }.thenBy { it.accuracy ?: 100 })
        }
        val healthy = self.hp * 2 > self.stats.hp
        val statuses = moves.filter {
            it.damageClass == "status" &&
                (
                    (it.effect.ailment != null && foe.status == null && foe.confusion == 0) ||
                        (it.effect.statChanges.isNotEmpty() && self.stages.isEmpty() && foe.stages.isEmpty())
                    )
        }
        if (healthy && statuses.isNotEmpty() && random.nextInt(3) == 0) {
            return statuses.random(random)
        }
        return strongest(moves, self, foe, random)
    }

    /** How well [self] does against [foe]: what it can do minus what it may take */
    private fun matchup(self: Combatant, foe: Combatant): Double {
        val attack = self.moves.maxOfOrNull { expected(Pokedex.move(it.id), self, foe) } ?: 0
        val weakness = foe.types.maxOf { effectiveness(it, self.types) }
        return attack.toDouble() / maxOf(foe.stats.hp, 1) - weakness / 4
    }

    /** A member to switch to when the foe has the upper hand and somebody else does clearly better */
    private fun betterMatchup(state: BattleState): Int? {
        val self = state.rival.current
        val foe = state.player.current
        if (state.trapped(SideId.RIVAL)) return null
        if (foe.types.none { effectiveness(it, self.types) > 1 }) return null
        val best = state.rival.bench.maxByOrNull { matchup(state.rival.members[it], foe) } ?: return null
        return best.takeIf { matchup(state.rival.members[it], foe) > matchup(self, foe) + 0.5 }
    }
}
