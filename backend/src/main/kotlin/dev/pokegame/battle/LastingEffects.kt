package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.StagesSet
import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.Serializable

internal const val THOUSAND_ARROWS = "thousand-arrows"
internal const val NIHIL_LIGHT = "nihil-light"
internal const val STEEL_ROLLER = "steel-roller"
internal const val SPECTRAL_THIEF = "spectral-thief"
internal const val PLASMA_FISTS = "plasma-fists"
internal const val DOUBLE_SHOCK = "double-shock"
internal const val GLAIVE_RUSH = "glaive-rush"
private const val SALT_CURE = "salt-cure"
private const val SYRUP_BOMB = "syrup-bomb"
private const val THROAT_CHOP = "throat-chop"
private const val PSYCHIC_NOISE = "psychic-noise"
private const val SAPPY_SEED = "sappy-seed"
private const val FREEZY_FROST = "freezy-frost"
private const val SPARKLY_SWIRL = "sparkly-swirl"

/** They do not look at what the target has raised or lowered of its defenses and its evasion */
internal val UNMINDFUL = setOf("chip-away", "darkest-lariat", "sacred-sword", NIHIL_LIGHT)

/** They break through what protects their target */
internal val HYPERSPACE = setOf("hyperspace-fury", "hyperspace-hole")

/** They keep whoever they hit from leaving, as an additional effect or not */
private val SHACKLING = setOf("anchor-shot", "spirit-shackle")
private const val THOUSAND_WAVES = "thousand-waves"

/** The hazard they leave where they hit, and the barrier they raise for their user */
private val SCATTERING = mapOf("ceaseless-edge" to Hazard.SPIKES, "stone-axe" to Hazard.STEALTH_ROCK)
private val WALLING = mapOf("baddy-bad" to Barrier.REFLECT, "glitzy-glow" to Barrier.LIGHT_SCREEN)

/** Ends of turn each one lasts, counting that of the turn it is set in */
private const val SYRUP_TURNS = 3
private const val SILENCE_TURNS = 2
internal const val NOISE_TURNS = 2

/** Parts of the maximum HP Salt Cure takes, the most from those of [BRINY] */
private const val SALT_PART = 8
private const val BRINY_PART = 4
private val BRINY = setOf("water", "steel")

private const val EERIE_PP = 3

/** What a move has left on a Pokémon that is out, for the screen */
@Serializable
enum class Lasting {
    SALT_CURE, SYRUP_BOMB, THROAT_CHOP, HEAL_BLOCK, GLAIVE_RUSH,
    ATTRACT, TORMENT, NIGHTMARE, OCTOLOCK, HELD, NO_RETREAT, FORESIGHT, MIRACLE_EYE, TAR_SHOT, TELEKINESIS,
    LOCK_ON, GRUDGE, ELECTRIFY, POWDER, POWER_TRICK, AUTOTOMIZE,
}

/** The marks that are told as they are */
private val MARKED = mapOf(
    Volatile.EXPOSED to Lasting.GLAIVE_RUSH,
    Volatile.TORMENTED to Lasting.TORMENT,
    Volatile.HAVING_NIGHTMARES to Lasting.NIGHTMARE,
    Volatile.OCTOLOCKED to Lasting.OCTOLOCK,
    Volatile.CORNERED to Lasting.NO_RETREAT,
    Volatile.IDENTIFIED to Lasting.FORESIGHT,
    Volatile.EYED to Lasting.MIRACLE_EYE,
    Volatile.TARRED to Lasting.TAR_SHOT,
    Volatile.GRUDGING to Lasting.GRUDGE,
    Volatile.ELECTRIFIED to Lasting.ELECTRIFY,
    Volatile.POWDERED to Lasting.POWDER,
    Volatile.TRICKED to Lasting.POWER_TRICK,
)

/** What is left on it now, with the ends of turn it will still last if they are known */
internal val Combatant.lasting: Map<Lasting, Int?>
    get() = buildMap {
        if (salted) put(Lasting.SALT_CURE, null)
        if (syrup > 0) put(Lasting.SYRUP_BOMB, syrup)
        if (silenced > 0) put(Lasting.THROAT_CHOP, silenced)
        if (healBlock > 0) put(Lasting.HEAL_BLOCK, healBlock)
        MARKED.forEach { (mark, left) -> if (mark in volatiles) put(left, null) }
        if (infatuated) put(Lasting.ATTRACT, null)
        if (held) put(Lasting.HELD, null)
        if (lifted > 0) put(Lasting.TELEKINESIS, lifted)
        if (lockTurns > 0) put(Lasting.LOCK_ON, null)
        if (shed > 0) put(Lasting.AUTOTOMIZE, null)
    }

/** What keeps a hurt throat, or one that cannot recover HP, from using [move] */
internal fun gagOf(user: Combatant, move: String): Block? = when {
    user.silenced > 0 && MoveFlags.has(move, "sound") -> Block(BlockReason.SILENCED, user.silenced)
    user.healBlock > 0 && MoveFlags.has(move, "heal") -> Block(BlockReason.HEALING, user.healBlock)
    else -> null
}

/** Whether [side] cannot use [move], which another one has called; it is told */
internal fun BattleTurn.gagged(side: SideId, move: String): Boolean {
    val key = gagOf(active(side), move)?.reason?.stops ?: return false
    emit(Message(key, side, move = move))
    return true
}

/** Whether Thousand Arrows gets to this one, which any other move of Ground would not touch for being of Flying */
internal fun Combatant.shotDown(move: Move): Boolean = move.id == THOUSAND_ARROWS && "flying" in types && !broughtDown

/** The stats [side] is about to hit have been raised are now its own */
internal fun BattleTurn.stealStages(side: SideId) {
    val target = side.other
    val raised = active(target).stages.filterValues { it > 0 }
    if (raised.isEmpty()) return
    val left = active(target).stages.filterValues { it < 0 }
    update(target) { it.copy(stages = left) }
    emit(StagesSet(target, left))
    message(MessageKey.STATS_STOLEN, side)
    boost(side, raised.toList(), side)
}

/** What the moves of this file do once they hit. [additional] when nothing stops their additional effects */
internal fun BattleTurn.leaveEffect(side: SideId, move: Move, additional: Boolean) {
    val target = side.other
    val foe = active(target)
    val standing = !foe.fainted
    when (move.id) {
        "alluring-voice" -> if (additional && Volatile.RAISED in foe.volatiles) inflict(target, Status.CONFUSION, side)
        "burning-jealousy" -> if (additional && Volatile.RAISED in foe.volatiles) inflict(target, Status.BURN, side)
        "dire-claw" -> {
            val grace = if (active(side).ability == "serene-grace") 2 else 1
            if (additional && chance(move.effect.ailmentChance * grace)) {
                inflict(target, listOf(Status.POISON, Status.PARALYSIS, Status.SLEEP)[random.nextInt(3)], side)
            }
        }
        in SHACKLING -> if (additional) shackle(target)
        THOUSAND_WAVES -> shackle(target)
        "jaw-lock" -> clench(side)
        in WALLING -> raise(side, WALLING.getValue(move.id))
        in SCATTERING -> if (active(side).ability != "sheer-force" && !state.team(target).beaten) {
            lay(target, SCATTERING.getValue(move.id))
        }
        DOUBLE_SHOCK -> burnOut(side, "electric", MessageKey.ELECTRICITY_SPENT)
        "eerie-spell" -> if (additional && standing) spite(target, EERIE_PP)
        FREEZY_FROST -> clearStats()
        "ice-spinner", STEEL_ROLLER -> clearTerrain()
        PLASMA_FISTS -> {
            state = state.copy(ionized = true)
            message(MessageKey.ION_DELUGE, side)
        }
        PSYCHIC_NOISE -> if (additional && standing && foe.healBlock == 0) {
            update(target) { it.copy(healBlock = NOISE_TURNS) }
            message(MessageKey.HEAL_BLOCKED, target)
        }
        SALT_CURE -> if (additional && standing && !foe.salted) {
            update(target) { it.copy(salted = true) }
            message(MessageKey.SALTED, target)
        }
        SAPPY_SEED -> if (standing && "grass" !in foe.types) seed(target)
        "sparkling-aria" -> if (additional && standing && foe.status == Status.BURN) cure(target)
        SPARKLY_SWIRL -> cureTeam(side)
        SYRUP_BOMB -> if (additional && standing && foe.syrup == 0) {
            update(target) { it.copy(syrup = SYRUP_TURNS) }
            message(MessageKey.SYRUPED, target)
        }
        THROAT_CHOP -> if (additional && standing && foe.silenced == 0) {
            update(target) { it.copy(silenced = SILENCE_TURNS) }
            message(MessageKey.SILENCED, target)
        }
        // One that has just come out, or has yet to act, keeps its ability
        "core-enforcer" -> if (standing && target in done && target !in arrived) dissolveAbility(target)
        GLAIVE_RUSH -> if (!active(side).fainted) {
            update(side) { it.copy(volatiles = it.volatiles + Volatile.EXPOSED) }
        }
    }
}

private val Combatant.holdable: Boolean get() = !fainted && !held && "ghost" !in types

/** It cannot leave while whoever hit it is there */
private fun BattleTurn.shackle(target: SideId) {
    if (active(target.other).fainted || !active(target).holdable) return
    update(target) { it.copy(held = true) }
    message(MessageKey.CANNOT_LEAVE, target)
}

/** Neither of the two can leave, unless one of them already could not or never can be kept */
private fun BattleTurn.clench(side: SideId) {
    if (SideId.entries.any { !active(it).holdable }) return
    SideId.entries.forEach { one -> update(one) { it.copy(held = true) } }
    message(MessageKey.NEITHER_LEAVES, side)
}

/** At the end of a turn, what the salt takes */
internal fun BattleTurn.saltDamage(side: SideId) {
    val target = active(side)
    if (!target.salted || target.fainted) return
    val part = if (target.types.any { it in BRINY }) BRINY_PART else SALT_PART
    hurt(side, maxOf(target.stats.hp / part, 1), DamageSource.SALT_CURE)
}

/** At the end of a turn, the syrup slows [side] down, and what limits its moves gets closer to its end */
internal fun BattleTurn.wearOffLasting(side: SideId) {
    val before = active(side)
    if (before.fainted) return
    if (before.syrup > 0) {
        update(side) { it.copy(syrup = it.syrup - 1) }
        message(MessageKey.SYRUP_SLOWS, side)
        boost(side, listOf(Stat.SPEED to -1), from = side.other)
    }
    if (before.silenced > 0) update(side) { it.copy(silenced = it.silenced - 1) }
    if (before.healBlock > 0) update(side) { it.copy(healBlock = it.healBlock - 1) }
    if (before.healBlock == 1) message(MessageKey.HEAL_BLOCK_ENDED, side)
}

/** Whether [move] of the rival would also leave something worth hitting a little less */
internal fun leavesMore(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    val foe = state.player.current
    if (getsAway(state, move)) return true
    if (behindSubstitute(move, self, foe) && !worksOnSubstitute(move)) return false
    fun knows(flag: String) = foe.moves.any { MoveFlags.has(it.id, flag) }
    fun hitsAs(damageClass: String) = foe.lastUsed?.takeIf { it != BattleConfig.STRUGGLE }
        ?.let { Pokedex.move(it).damageClass == damageClass } == true
    return when (move.id) {
        SPECTRAL_THIEF -> foe.stages.values.any { it > 0 }
        FREEZY_FROST -> foe.stages.values.sum() - self.stages.values.sum() >= 2
        SALT_CURE -> !foe.salted && foe.ability != "magic-guard"
        SAPPY_SEED -> !foe.seeded && "grass" !in foe.types
        SPARKLY_SWIRL -> self.status != null
        SYRUP_BOMB -> foe.syrup == 0 && state.speedOf(SideId.RIVAL) < state.speedOf(SideId.PLAYER)
        THROAT_CHOP -> foe.silenced == 0 && knows("sound")
        PSYCHIC_NOISE -> foe.healBlock == 0 && knows("heal")
        in SCATTERING -> SCATTERING.getValue(move.id).let {
            state.player.bench.isNotEmpty() && (state.side(SideId.PLAYER).hazards[it] ?: 0) < it.layers
        }
        in WALLING -> WALLING.getValue(move.id).let {
            it !in state.side(SideId.RIVAL).barriers && hitsAs(if (it == Barrier.REFLECT) "physical" else "special")
        }
        else -> false
    }
}
