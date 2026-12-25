package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.pokedex.Pokedex

private const val ORAN_HEAL = 10
private const val LEPPA_PP = 10
private const val STARF_STAGES = 2

/** Part of its maximum HP the one that attacks the holder of a Jaboca or a Rowap Berry loses */
private const val RETALIATION_PART = 8

/**
 * A hit, or several of the same move, just taken. [attacker] is null when nobody that is out did
 * it, and [sheer] tells that Sheer Force has given up what comes after the move.
 */
internal data class Blow(
    val attacker: SideId?,
    val physical: Boolean,
    val multiplier: Double = 1.0,
    val sheer: Boolean = false,
    /** None for Struggle */
    val type: String? = null,
    /** The move drags out who it hits */
    val drags: Boolean = false,
    /** It is a Future Sight, which was used turns before */
    val foreseen: Boolean = false,
)

/** When the berries that answer to a hit are eaten */
internal enum class Answer {
    /** At the first hit of a move that does it */
    EACH_HIT,

    /** Once every hit of the move has landed */
    LAST_HIT,

    /** Once the move has done everything else too, which Sheer Force prevents */
    AFTER_MOVE,
}

/** [wants] says whether its holder, which has HP left, eats it because of a hit, and [eaten] what it does */
internal class Reaction(
    val at: Answer,
    val wants: BattleTurn.(SideId, Blow) -> Boolean,
    val eaten: BattleTurn.(SideId, Blow) -> Unit,
)

internal fun Combatant.halfway() = hp * 2 <= stats.hp

/** A quarter of its HP or less, or half of it for the Gluttony of those that do not wait that long */
private fun Combatant.cornered() = hp * 4 <= stats.hp || (ability == "gluttony" && halfway())

/** It has HP to recover, and nothing keeps it from doing it */
internal val Combatant.hurt: Boolean get() = hp < stats.hp && healBlock == 0

private fun cures(vararg statuses: Status) = ItemRules(
    wants = { active(it).status in statuses },
    eaten = { if (active(it).status in statuses) cure(it) },
)

private fun heals(when_: (Combatant) -> Boolean, amount: (Combatant) -> Int, then: BattleTurn.(SideId) -> Unit = {}) =
    ItemRules(
        wants = { active(it).hurt && when_(active(it)) },
        eaten = { side ->
            heal(side, maxOf(amount(active(side)), 1))
            then(side)
        },
    )

/** It heals a third, and confuses those whose nature lowers [stat], as they do not like its flavour */
private fun flavoured(stat: Stat) = heals({ it.cornered() }, { it.stats.hp / 3 }) { side ->
    val nature = Pokedex.natures.first { it.id == active(side).pokemon.nature }
    if (nature.decreased == stat.id) inflict(side, Status.CONFUSION, from = side)
}

private fun raises(stat: Stat) = ItemRules(
    wants = { active(it).cornered() && active(it).stage(stat) < BattleConfig.MAX_STAGE },
    eaten = { if (active(it).canRaise(stat)) boost(it, listOf(stat to 1), it) },
)

/** Those Starf may raise */
private fun Combatant.raisable() =
    Stat.entries.filter { it != Stat.ACCURACY && it != Stat.EVASION && stage(it) < BattleConfig.MAX_STAGE }

private fun retaliates(physical: Boolean) = ItemRules(
    reaction = Reaction(
        Answer.EACH_HIT,
        wants = { _, blow ->
            val attacker = blow.attacker?.let(::active)
            blow.physical == physical && attacker != null && !attacker.fainted && attacker.ability != "magic-guard"
        },
        eaten = { side, blow ->
            // Out of its time there is nobody to give the hit back to
            blow.attacker?.let { hurt(it, maxOf(active(it).stats.hp / RETALIATION_PART, 1), DamageSource.ITEM) }
        },
    ),
)

private fun toughens(stat: Stat, physical: Boolean) = ItemRules(
    reaction = Reaction(
        Answer.AFTER_MOVE,
        wants = { side, blow -> blow.physical == physical && active(side).stage(stat) < BattleConfig.MAX_STAGE },
        eaten = { side, _ -> if (active(side).canRaise(stat)) boost(side, listOf(stat to 1), side) },
    ),
)

/** The PP of the first move that has run out or, for who eats it before that, of the first one that has used any */
private fun BattleTurn.refillMove(side: SideId) {
    val moves = active(side).moves
    val empty = moves.firstOrNull { it.pp == 0 } ?: moves.firstOrNull { it.pp < it.maxPp } ?: return
    val given = minOf(LEPPA_PP, empty.maxPp - empty.pp)
    update(side) { holder ->
        holder.copy(moves = holder.moves.map { if (it.id == empty.id) it.copy(pp = it.pp + given) else it })
    }
    emit(Message(MessageKey.PP_RESTORED, side, move = empty.id, amount = given))
}

/** The berries that are eaten for a reason other than softening a hit */
internal val BERRIES: Map<String, ItemRules> = mapOf(
    "cheri-berry" to cures(Status.PARALYSIS),
    "chesto-berry" to cures(Status.SLEEP),
    "pecha-berry" to cures(Status.POISON, Status.BAD_POISON),
    "rawst-berry" to cures(Status.BURN),
    "aspear-berry" to cures(Status.FREEZE),
    "persim-berry" to ItemRules(wants = { active(it).confusion > 0 }, eaten = { clearHead(it) }),
    "lum-berry" to ItemRules(
        wants = { active(it).status != null || active(it).confusion > 0 },
        eaten = {
            cure(it)
            clearHead(it)
        },
    ),
    "oran-berry" to heals({ it.halfway() }, { ORAN_HEAL }),
    "sitrus-berry" to heals({ it.halfway() }, { it.stats.hp / 4 }),
    "figy-berry" to flavoured(Stat.ATTACK),
    "wiki-berry" to flavoured(Stat.SPECIAL_ATTACK),
    "mago-berry" to flavoured(Stat.SPEED),
    "aguav-berry" to flavoured(Stat.SPECIAL_DEFENSE),
    "iapapa-berry" to flavoured(Stat.DEFENSE),
    "leppa-berry" to ItemRules(wants = { side -> active(side).moves.any { it.pp == 0 } }, eaten = { refillMove(it) }),
    "liechi-berry" to raises(Stat.ATTACK),
    "ganlon-berry" to raises(Stat.DEFENSE),
    "salac-berry" to raises(Stat.SPEED),
    "petaya-berry" to raises(Stat.SPECIAL_ATTACK),
    "apicot-berry" to raises(Stat.SPECIAL_DEFENSE),
    "lansat-berry" to ItemRules(
        wants = { active(it).cornered() && !active(it).focused },
        eaten = { side ->
            if (!active(side).focused) {
                update(side) { it.copy(focused = true) }
                message(MessageKey.PUMPED, side)
            }
        },
    ),
    "starf-berry" to ItemRules(
        wants = { active(it).cornered() && active(it).raisable().isNotEmpty() },
        eaten = { side ->
            val stats = active(side).raisable()
            if (stats.isNotEmpty()) boost(side, listOf(stats[random.nextInt(stats.size)] to STARF_STAGES), side)
        },
    ),
    "micle-berry" to ItemRules(
        wants = { active(it).cornered() && !active(it).aiming },
        eaten = { side ->
            update(side) { it.copy(aiming = true) }
            message(MessageKey.AIMING, side)
        },
    ),
    "custap-berry" to ItemRules(rushes = { active(it).cornered() }),
    "enigma-berry" to ItemRules(
        reaction = Reaction(
            Answer.LAST_HIT,
            wants = { side, blow -> blow.multiplier > 1 && active(side).hurt },
            eaten = { side, _ -> heal(side, maxOf(active(side).stats.hp / 4, 1)) },
        ),
    ),
    "jaboca-berry" to retaliates(physical = true),
    "rowap-berry" to retaliates(physical = false),
    "kee-berry" to toughens(Stat.DEFENSE, physical = true),
    "maranga-berry" to toughens(Stat.SPECIAL_DEFENSE, physical = false),
)

private fun BattleTurn.wantsBerry(side: SideId): Boolean =
    !active(side).fainted && usableItem(side)?.wants?.invoke(this, side) == true

/**
 * Whoever is out eats or uses up what it holds if it needs it now, the faster one first. The speed is only
 * looked at when both do, so that a battle without items draws nothing more.
 */
internal fun BattleTurn.eatBerries() {
    if (ended || SideId.entries.any { state.team(it).beaten }) return
    val hungry = SideId.entries.filter(::wantsBerry)
    val order = if (hungry.size == 2) bySpeed() else hungry
    order.filter(::wantsBerry).forEach { side ->
        val eaten = checkNotNull(active(side).itemRules?.eaten)
        activateItem(side, spent = true)
        eaten(side)
    }
}

/** The one of [side] eats what it holds because of [blow], if this is the moment for it */
internal fun BattleTurn.answer(side: SideId, blow: Blow, at: Answer) {
    val reaction = usableItem(side)?.reaction ?: return
    if (reaction.at != at || active(side).fainted || (at == Answer.AFTER_MOVE && blow.sheer)) return
    if (!reaction.wants(this, side, blow)) return
    activateItem(side, spent = true)
    reaction.eaten(this, side, blow)
}

/** What [berry] does to [side], which has eaten it because of a move and not because it needed it */
internal fun BattleTurn.savour(side: SideId, berry: String) {
    if (active(side).fainted) return
    update(side) { it.copy(ateBerry = true) }
    if (active(side).itemStopped) return
    val rules = HELD_ITEMS.getValue(berry)
    rules.eaten?.invoke(this, side) ?: rules.reaction?.eaten?.invoke(this, side, Blow(null, physical = true))
}

/** Those whose item makes them go before the others of their priority in this turn, which are to use a move */
internal fun BattleTurn.rushing(order: List<SideId>): Set<SideId> = order.filter { side ->
    val rushes = !active(side).fainted && active(side).lock?.kind != LockKind.RECHARGE &&
        usableItem(side)?.rushes?.invoke(this, side) == true
    if (rushes) {
        val spent = active(side).itemRules?.lasts != true
        activateItem(side, spent)
        if (spent) message(MessageKey.RUSHES, side)
    }
    rushes
}.toSet()
