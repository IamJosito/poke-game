package dev.pokegame.battle

import dev.pokegame.pokedex.Move

/** Out of 4096, as the games keep them: those of 1.1, 0.9, 1.2 and 1.3 */
private const val WIDE_LENS_ACCURACY = 4505
private const val ZOOM_LENS_ACCURACY = 4915
private const val POWDER_ACCURACY = 3686
private const val ROOTED_HEAL = 5324

private const val STRONGER = 1.1
private const val QUICK_CLAW_CHANCE = 20
private const val FOCUS_BAND_CHANCE = 10
private const val FLINCH_CHANCE = 10
private const val BERRY_JUICE_HEAL = 20
private const val BELL_PART = 8
private const val BARB_PART = 8

/** What Metronome adds each time in a row, and how many of them count */
private const val INSISTENCE = 0.2
private const val MAX_INSISTENCE = 5

private const val METRONOME_ITEM = "metronome"
private const val PUNCHING_GLOVE = "punching-glove"
internal const val STICKY_BARB = "sticky-barb"
internal const val AIR_BALLOON = "air-balloon"
private const val ABILITY_SHIELD = "ability-shield"
internal const val IRON_BALL = "iron-ball"
internal const val LAGGING_TAIL = "lagging-tail"
internal const val CLEAR_AMULET = "clear-amulet"

private fun strengthens(moves: (Move) -> Boolean) = ItemRules(power = { _, move -> if (moves(move)) STRONGER else 1.0 })

private fun afflicts(status: Status) = ItemRules(
    turnEnd = TurnEnd(
        wants = { canTake(it, status, from = it) },
        does = { inflict(it, status, from = it) },
    ),
)

/**
 * The items that support attack, defense and recovery, and those with a drawback. The ones with no
 * hooks are read by their id where their rule applies.
 */
internal val SUPPORT_ITEMS: Map<String, ItemRules> = buildMap {
    put("muscle-band", strengthens { it.damageClass == "physical" })
    put("wise-glasses", strengthens { it.damageClass == "special" })
    put(PUNCHING_GLOVE, strengthens { MoveFlags.has(it.id, "punch") })
    listOf("scope-lens", "razor-claw").forEach { put(it, ItemRules(critRate = 1)) }
    put("wide-lens", ItemRules(aims = { WIDE_LENS_ACCURACY }))
    put("zoom-lens", ItemRules(aims = { late -> if (late) ZOOM_LENS_ACCURACY else 4096 }))
    listOf("kings-rock", "razor-fang").forEach { put(it, ItemRules(startles = true)) }
    put("quick-claw", ItemRules(rushes = { chance(QUICK_CLAW_CHANCE) }, lasts = true))
    put("bright-powder", ItemRules(aimedAt = POWDER_ACCURACY))
    put(
        AIR_BALLOON,
        ItemRules(reaction = Reaction(Answer.EACH_HIT, wants = { side, _ -> side in hit }, eaten = { _, _ -> })),
    )
    put(
        "berry-juice",
        ItemRules(wants = { active(it).halfway() && active(it).hurt }, eaten = { heal(it, BERRY_JUICE_HEAL) }),
    )
    put(
        "white-herb",
        ItemRules(
            wants = { side -> active(side).stages.values.any { it < 0 } },
            eaten = { side ->
                update(side) { holder -> holder.copy(stages = holder.stages.filterValues { it > 0 }) }
                emit(BattleEvent.StagesSet(side, active(side).stages))
            },
        ),
    )
    put(
        "mental-herb",
        ItemRules(
            wants = { active(it).run { infatuated || tauntTurns > 0 || encored != null || disabled != null || troubled } },
            eaten = { side ->
                update(side) { it.untroubled().copy(infatuated = false, tauntTurns = 0, encored = null, disabled = null) }
            },
        ),
    )
    put("flame-orb", afflicts(Status.BURN))
    put("toxic-orb", afflicts(Status.BAD_POISON))
    put(
        STICKY_BARB,
        ItemRules(
            turnEnd = TurnEnd(
                wants = { active(it).ability != "magic-guard" },
                does = { hurt(it, maxOf(active(it).stats.hp / BARB_PART, 1), DamageSource.OWN_ITEM) },
            ),
        ),
    )
    put(LAGGING_TAIL, ItemRules(order = { -1 }))
    listOf(
        IRON_BALL, "macho-brace", "power-weight", "power-bracer", "power-belt", "power-lens", "power-band", "power-anklet",
    ).forEach { put(it, ItemRules(speed = { 0.5 })) }
    listOf(
        METRONOME_ITEM, "loaded-dice", "power-herb", "focus-band", "safety-goggles", "covert-cloak", CLEAR_AMULET,
        ABILITY_SHIELD, "protective-pads", "utility-umbrella", "shell-bell", "big-root", "ring-target",
    ).forEach { put(it, ItemRules()) }
}

/**
 * What an item does to its holder at the end of a turn, without being spent, when it [wants] to.
 * The [early] ones go off before anything that takes HP but the weather, and the rest once everything is over
 */
internal class TurnEnd(
    val early: Boolean = false,
    val wants: BattleTurn.(SideId) -> Boolean,
    val does: BattleTurn.(SideId) -> Unit,
)

/**
 * The orbs and Sticky Barb, the faster one first. As with the berries, the speed is only looked at
 * when both have one, so that a battle without items draws nothing more.
 */
internal fun BattleTurn.itemTurnEnds(): List<SideId> {
    val holders = SideId.entries.filter { active(it).itemRules?.turnEnd?.early == false && !active(it).fainted }
    return if (holders.size == 2) bySpeed() else holders
}

internal fun BattleTurn.itemTurnEnd(side: SideId, early: Boolean = false) {
    val rules = active(side).itemRules?.turnEnd?.takeIf { it.early == early } ?: return
    if (active(side).fainted || !rules.wants(this, side)) return
    activateItem(side, spent = false)
    rules.does(this, side)
}

/** The holder of a Metronome is about to use [move]; another one than the last starts the count again */
internal fun BattleTurn.insist(side: SideId, move: String) {
    if (active(side).insisting?.move == move) return
    update(side) { it.copy(insisting = Insisting(move).takeIf { _ -> it.carries(METRONOME_ITEM) }) }
}

/** Counts a use of [move] that has [worked], or starts again */
internal fun BattleTurn.countInsistence(side: SideId, worked: Boolean) {
    val insisting = active(side).insisting ?: return
    update(side) { it.copy(insisting = insisting.copy(times = if (worked) insisting.times + 1 else 0)) }
}

/** Getting ready for a move already counts as using it, but only the first time */
internal fun BattleTurn.insistCharging(side: SideId, move: String) {
    insist(side, move)
    if (active(side).insisting?.times == 0) countInsistence(side, worked = true)
}

/** What Metronome multiplies the damage of the move of [holder] by */
internal fun insistence(holder: Combatant): Double =
    if (holder.carries(METRONOME_ITEM)) 1 + INSISTENCE * minOf(holder.insisting?.times ?: 0, MAX_INSISTENCE) else 1.0

/** A rolled number of hits below 4 is rolled again by Loaded Dice, which gives 4 or 5 */
internal fun BattleTurn.loadDice(side: SideId, hits: Int): Int =
    if (hits < 4 && active(side).carries("loaded-dice")) 5 - random.nextInt(2) else hits

/** Whether [move] of [attacker] sets off what answers to being touched */
internal fun touches(attacker: Combatant, move: String): Boolean =
    makesContact(attacker, move) && !attacker.carries("protective-pads")

/** Punching Glove keeps the fists off, also for what its holder does by touching */
internal fun makesContact(attacker: Combatant, move: String): Boolean =
    (MoveFlags.makesContact(move) || Volatile.TOUCHING in attacker.volatiles) &&
    !(attacker.carries(PUNCHING_GLOVE) && MoveFlags.has(move, "punch"))

/** Whether the additional effects of the moves of [attacker] do nothing to this one */
internal fun Combatant.shrugsOff(attacker: Combatant): Boolean =
    abilityAgainst(attacker) == "shield-dust" || carries("covert-cloak")

/** Whether King's Rock or Razor Fang make the target of [side] flinch, tried once for each of the [hits] of [move] */
internal fun BattleTurn.startled(side: SideId, move: Move, hits: Int, grace: Int): Boolean {
    if (active(side).itemRules?.startles != true || move.effect.flinchChance != 0) return false
    if (active(side.other).shrugsOff(active(side))) return false
    return (1..hits).any { chance(FLINCH_CHANCE * grace) }
}

/** What a Focus Sash, with all its HP, or a Focus Band leave of a hit of [amount] that would knock [side] out */
internal fun BattleTurn.clung(side: SideId, amount: Int): Int {
    val holder = active(side)
    val hp = holder.hp
    if (hp == 0 || amount < hp) return amount
    val sash = holder.carries(FOCUS_SASH) && hp == holder.stats.hp
    if (!sash && !(holder.carries("focus-band") && chance(FOCUS_BAND_CHANCE))) return amount
    activateItem(side, spent = sash)
    return hp - 1
}

/** Whether an Air Balloon keeps it in the air */
internal val Combatant.ballooned: Boolean get() = carries(AIR_BALLOON) && !broughtDown

/** Whether the balloon of [target], and nothing else, is what saves it from [move] */
internal fun savedByBalloon(move: Move, user: Combatant, target: Combatant): Boolean =
    move.type == "ground" && target.ballooned && multiplierOf(move, user, target.copy(heldItem = null)) != 0.0

/** Safety Goggles stop the powders of the other side; true when they do */
internal fun BattleTurn.shieldsEyes(side: SideId, move: Move): Boolean {
    if (!active(side).carries("safety-goggles") || !MoveFlags.has(move.id, "powder")) return false
    activateItem(side, spent = false)
    return true
}

/** Whether neither powders nor sand get into its eyes */
internal val Combatant.goggled: Boolean get() = carries("safety-goggles")

internal val Combatant.shieldedAbility: Boolean get() = carries(ABILITY_SHIELD)

/** Whether an Ability Shield keeps the ability of [side] as it is, which is told */
internal fun BattleTurn.shieldsAbility(side: SideId): Boolean {
    if (!active(side).shieldedAbility) return false
    activateItem(side, spent = false)
    return true
}

/** The weather whose effects reach [target], which an umbrella keeps dry and in the shade */
internal fun Conditions.over(target: Combatant): Weather? =
    weather?.takeUnless { (it.rainy || it.sunny) && target.carries("utility-umbrella") }

/** What [side] gets back out of [amount] taken from another one or from its roots */
internal fun BattleTurn.fed(side: SideId, amount: Int): Int =
    if (active(side).carries("big-root")) amount * ROOTED_HEAL / 4096 else amount

/** Shell Bell gives back part of the damage of a whole move */
internal fun BattleTurn.ringBell(side: SideId, dealt: Int) {
    val user = active(side)
    if (dealt <= 0 || !user.carries("shell-bell") || user.fainted || !user.hurt) return
    activateItem(side, spent = false)
    heal(side, maxOf(dealt / BELL_PART, 1))
}

/**
 * Its types as a move of [type] finds them: Ring Target leaves out those it would do nothing to, and
 * Foresight and Miracle Eye one each
 */
internal fun Combatant.typesAgainst(type: String): List<String> {
    val exposed = types.filterNot { seenThrough(it, type) }
    return if (carries("ring-target")) exposed.filter { effectiveness(type, listOf(it)) != 0.0 } else exposed
}

/** The Sticky Barb of [side], even if it has fainted, sticks to who touches it with empty hands */
internal fun BattleTurn.stick(side: SideId, move: String) {
    val attacker = side.other
    val user = active(attacker)
    if (!active(side).carries(STICKY_BARB) || user.fainted || user.heldItem != null || !touches(user, move)) return
    pass(side, attacker)
    activateItem(attacker, spent = false)
    message(MessageKey.BARB_STUCK, attacker)
}
