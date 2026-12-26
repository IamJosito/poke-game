package dev.pokegame.battle

import dev.pokegame.pokedex.Move

internal const val HEAL_BELL = "heal-bell"
internal const val FLORAL_HEALING = "floral-healing"
internal const val SHORE_UP = "shore-up"
private const val PSYCHO_SHIFT = "psycho-shift"
private const val PURIFY = "purify"
private const val REFRESH = "refresh"

/** They cure their user and give it a quarter of its HP */
private val BLESSINGS = setOf("jungle-healing", "lunar-blessing")

/** Moves about the statuses of the two. Those that only heal need no more than their data, and Heal Bell is as Aromatherapy */
internal val CURING_MOVES = BLESSINGS + setOf(PSYCHO_SHIFT, PURIFY, REFRESH)

/** Refresh does nothing to sleep nor to ice */
private val REFRESHED = setOf(Status.BURN, Status.PARALYSIS, Status.POISON, Status.BAD_POISON)

/** False when it does nothing; what stops it is told here and a plain failure is not */
internal fun BattleTurn.useCuringMove(side: SideId, move: Move): Boolean {
    val worked = when (move.id) {
        PSYCHO_SHIFT -> handOver(side) ?: return false
        PURIFY -> purify(side)
        REFRESH -> active(side).status in REFRESHED && cured(side)
        else -> {
            val healed = heal(side, maxOf((active(side).stats.hp + 1) / 4, 1))
            cured(side) || healed
        }
    }
    if (!worked) message(MessageKey.FAILED, side)
    return worked
}

private fun BattleTurn.cured(side: SideId): Boolean {
    if (!active(side).ailing) return false
    cure(side)
    return true
}

/** The status of [side] is now that of the one in front, if it can take it; null when it is told what keeps it off */
private fun BattleTurn.handOver(side: SideId): Boolean? {
    val status = active(side).status ?: return false
    val target = side.other
    if (safeguarded(target, status, side)) {
        holds(Barrier.SAFEGUARD, target)
        return null
    }
    if (abilityBlocks(target, status, side)) {
        announce(target)
        return noEffect(target)
    }
    if (!inflict(target, status, side)) return false
    cure(side)
    return true
}

/** Whoever is in front is cured, and that heals [side] */
private fun BattleTurn.purify(side: SideId): Boolean {
    if (!cured(side.other)) return false
    heal(side, (active(side).stats.hp + 1) / 2)
    return true
}

/** Whether there is no use at all in the rival using [move], one of this file, now */
internal fun pointlessToCure(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    val foe = state.player.current
    return when (move.id) {
        in BLESSINGS -> self.status == null && !self.hurt
        PSYCHO_SHIFT -> self.status == null || foe.status != null || foe.unableToTake(self.status, self)
        PURIFY -> foe.status == null || !self.hurt
        REFRESH -> self.status !in REFRESHED
        SHORE_UP -> !self.hurt
        else -> false
    }
}

/** Whether its types or its ability keep [status] off this one, as [from] would give it */
private fun Combatant.unableToTake(status: Status, from: Combatant): Boolean =
    immuneByType(status) || status in ABILITIES[abilityAgainst(from)]?.blocksStatus.orEmpty()

/** Whether a rival that thinks finds [move], which is not [pointlessToCure], worth a turn */
internal fun worthwhileToCure(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    // The others are for when it has few HP left, or it would do the foe a favour
    return move.id == PSYCHO_SHIFT || move.id == REFRESH || (move.id in BLESSINGS && self.status != null)
}
