package dev.pokegame.battle

import dev.pokegame.items.GlobalItem
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.Serializable

private const val CHOSEN_BOOST = 1.5
private const val STURDIER = 1.5

/** Out of 4096, as the games keep them: those of 1.3 and 1.2 */
private const val ORB_BOOST = 5324 / 4096.0
private const val BELT_BOOST = 4915 / 4096.0

private const val ORB_PART = 10
private const val HELMET_PART = 6
private const val LEFTOVERS_PART = 16
private const val SLUDGE_PART = 8
private const val POLICY_STAGES = 2
private const val EGG_EXPERIENCE = 1.5

/** What those that have not fought get with the Exp. Share */
private const val UNFOUGHT_SHARE = 0.5

private const val LIFE_ORB = "life-orb"
private const val ROCKY_HELMET = "rocky-helmet"
private const val BLACK_SLUDGE = "black-sludge"
internal const val FOCUS_SASH = "focus-sash"
internal const val ASSAULT_VEST = "assault-vest"
internal const val HEAVY_DUTY_BOOTS = "heavy-duty-boots"
internal const val EVERSTONE = "everstone"

internal val CHOICE_ITEMS = setOf("choice-band", "choice-specs", "choice-scarf")

/**
 * The species that evolve into something in the official games, also into those that are not in this
 * Pokédex. The evolutions of the regional forms, as those of the Mr. Mime and the Farfetch'd of
 * Galar, are not theirs.
 */
internal val STILL_EVOLVING: Set<Int> = Pokedex.species.filter { it.evolves }.mapTo(mutableSetOf()) { it.id }

/** The [move] a choice [item] keeps its holder from leaving */
@Serializable
data class Choice(val item: String, val move: String)

/** The only move its choice item lets it use, while it still holds it and knows the move */
internal val Combatant.tiedTo: String?
    get() = choice?.takeIf { it.item == workingItem && moves.any { move -> move.id == it.move } }?.move

/** The first [move] used with a choice item, even if it fails, is the only one from then on */
internal fun BattleTurn.tie(side: SideId, move: String) {
    val holder = active(side)
    val item = holder.workingItem?.takeIf { it in CHOICE_ITEMS && holder.tiedTo == null } ?: return
    update(side) { it.copy(choice = Choice(item, move)) }
}

/** Whether its Assault Vest keeps this one from choosing a move of [damageClass]. Me First ends up being an attack */
internal fun Combatant.vestStops(move: String, damageClass: String): Boolean =
    carries(ASSAULT_VEST) && damageClass == "status" && move != ME_FIRST

/** The rare items. The ones with no hooks are read by their id where their rule applies */
internal val RARE_ITEMS: Map<String, ItemRules> = mapOf(
    "choice-band" to ItemRules(attack = { physical -> if (physical) CHOSEN_BOOST else 1.0 }),
    "choice-specs" to ItemRules(attack = { physical -> if (physical) 1.0 else CHOSEN_BOOST }),
    "choice-scarf" to ItemRules(speed = { CHOSEN_BOOST }),
    LIFE_ORB to ItemRules(hits = { ORB_BOOST }),
    "expert-belt" to ItemRules(hits = { multiplier -> if (multiplier > 1) BELT_BOOST else 1.0 }),
    FOCUS_SASH to ItemRules(),
    ASSAULT_VEST to ItemRules(defense = { _, physical -> if (physical) 1.0 else STURDIER }),
    "eviolite" to ItemRules(
        defense = { holder, _ -> if (holder.pokemon.pokemonId in STILL_EVOLVING) STURDIER else 1.0 },
    ),
    ROCKY_HELMET to ItemRules(),
    HEAVY_DUTY_BOOTS to ItemRules(),
    "leftovers" to ItemRules(
        turnEnd = TurnEnd(early = true, wants = { active(it).hurt }, does = { digest(it) }),
    ),
    BLACK_SLUDGE to ItemRules(
        turnEnd = TurnEnd(
            early = true,
            wants = { active(it).run { if ("poison" in types) hurt else ability != "magic-guard" } },
            does = {
                if ("poison" in active(it).types) {
                    digest(it)
                } else {
                    hurt(it, maxOf(active(it).stats.hp / SLUDGE_PART, 1), DamageSource.OWN_ITEM)
                }
            },
        ),
    ),
    "weakness-policy" to ItemRules(
        reaction = Reaction(
            Answer.EACH_HIT,
            wants = { side, blow ->
                blow.multiplier > 1 && active(side).run { canRaise(Stat.ATTACK) || canRaise(Stat.SPECIAL_ATTACK) }
            },
            eaten = { side, _ ->
                boost(side, listOf(Stat.ATTACK to POLICY_STAGES, Stat.SPECIAL_ATTACK to POLICY_STAGES), side)
            },
        ),
    ),
)

/** Those that only count out of the moves: the global ones, which nobody can be given to hold, and the Everstone */
internal val REWARD_ITEMS: Map<String, ItemRules> =
    listOf(GlobalItem.LUCKY_EGG.id, GlobalItem.AMULET_COIN.id, EVERSTONE).associateWith { ItemRules() }

private fun BattleTurn.digest(side: SideId) = heal(side, maxOf(active(side).stats.hp / LEFTOVERS_PART, 1))

/**
 * What a Life Orb takes for a whole move that has [dealt] damage. Nothing to who has to leave because
 * of a Red Card, as in the games.
 */
internal fun BattleTurn.payOrb(side: SideId, dealt: Int) {
    val user = active(side)
    if (dealt <= 0 || !user.carries(LIFE_ORB) || user.fainted || user.ability == "magic-guard") return
    if (expelled == side && !user.staysPut(user)) return
    activateItem(side, spent = false)
    hurt(side, maxOf(user.stats.hp / ORB_PART, 1), DamageSource.OWN_ITEM)
}

/** The Rocky Helmet of [side], even if the hit has knocked it out, hurts who has touched it with [move] */
internal fun BattleTurn.dent(side: SideId, move: String) {
    val attacker = active(side.other)
    if (!active(side).carries(ROCKY_HELMET) || attacker.fainted || !touches(attacker, move)) return
    if (attacker.ability == "magic-guard") return
    activateItem(side, spent = false)
    hurt(side.other, maxOf(attacker.stats.hp / HELMET_PART, 1), DamageSource.ITEM)
}

/** What [member] of [side] gets with the Lucky Egg of its side, and with the Exp. Share when it has not [fought] */
internal fun BattleRules.experienceOf(side: SideId, fought: Boolean): ExperienceMultipliers = experience.copy(
    luckyEgg = if (has(side, GlobalItem.LUCKY_EGG)) experience.luckyEgg * EGG_EXPERIENCE else experience.luckyEgg,
    share = if (fought) experience.share else upgradesOf(side).sharePercent?.let { it / 100.0 } ?: UNFOUGHT_SHARE,
)

/**
 * The battles saved when the Lucky Egg and the Amulet Coin were held: what each team took into it counts for the
 * whole team, and nobody holds it any more. The one of a wild Pokémon stays on it.
 */
internal fun BattleState.withGlobalItems(): BattleState {
    if (rules.globalItems != null) return this
    val sides = if (rules.versus) SideId.entries else listOf(SideId.PLAYER)
    val had = sides.associateWith { side -> team(side).members.mapNotNull { GlobalItem.of(it.pokemon.heldItem) }.toSet() }
    fun Team.without() = copy(
        members = members.map {
            if (GlobalItem.of(it.pokemon.heldItem) == null) {
                it
            } else {
                it.copy(
                    pokemon = it.pokemon.copy(heldItem = null),
                    heldItem = it.heldItem.takeIf { held -> GlobalItem.of(held) == null },
                )
            }
        },
    )
    return copy(
        player = player.without(),
        rival = if (rules.versus) rival.without() else rival,
        rules = rules.withGlobalItems(had.getValue(SideId.PLAYER), had[SideId.RIVAL].orEmpty()),
    )
}
