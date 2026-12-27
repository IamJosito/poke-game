package dev.pokegame.battle

import dev.pokegame.pokedex.Move

private const val BOOSTED = 1.2
private const val GEM_BOOST = 1.3

/** Lax Incense, out of 4096 */
private const val INCENSE_ACCURACY = 3686

/** What one item does while it is held, as hooks the battle calls */
internal class ItemRules(
    /** The only species it does something for, if it is not for all of them */
    val holders: Set<Int>? = null,
    /** What multiplies the power of the moves of its holder */
    val power: (BattleTurn.(SideId, Move) -> Double)? = null,
    /** What multiplies the power of the one damaging move it is spent on */
    val spentOn: ((Move) -> Double)? = null,
    /** What multiplies the damage of a hit its holder takes, on which it is spent unless it is 1 */
    val softens: ((Strike) -> Double)? = null,
    /** What multiplies the accuracy of the moves aimed at its holder, out of 4096 */
    val aimedAt: Int = 4096,
    /** Goes before others of its same priority above 0, and after them below */
    val order: (BattleTurn.(SideId) -> Int)? = null,
    /** What multiplies the accuracy of its moves, out of 4096, knowing whether the other side has already acted */
    val aims: ((Boolean) -> Int)? = null,
    /** What it adds to the critical rate of its moves */
    val critRate: Int = 0,
    /** Its moves may make the target flinch */
    val startles: Boolean = false,
    /** What multiplies the Attack, or the Special Attack, that a physical move, or a special one, uses */
    val attack: ((Boolean) -> Double)? = null,
    /** What multiplies the Defense of its holder, or its Special Defense when it is not that one that is hit */
    val defense: ((Combatant, Boolean) -> Double)? = null,
    /** What multiplies its Speed */
    val speed: ((Combatant) -> Double)? = null,
    /** What multiplies the damage of each of its hits, knowing how effective it is */
    val hits: ((Double) -> Double)? = null,
    /** Whether its holder, which has HP left, eats it or uses it up as things are, and what it does then */
    val wants: (BattleTurn.(SideId) -> Boolean)? = null,
    val eaten: (BattleTurn.(SideId) -> Unit)? = null,
    /** Eaten, or broken, because of a hit */
    val reaction: Reaction? = null,
    /** Whether as the turn begins it makes its holder go before the others of its same priority */
    val rushes: (BattleTurn.(SideId) -> Boolean)? = null,
    /** It is still there after that */
    val lasts: Boolean = false,
    val turnEnd: TurnEnd? = null,
)

private fun boosts(type: String) = ItemRules(power = { _, move -> if (move.type == type) BOOSTED else 1.0 })

private fun gem(type: String) = ItemRules(spentOn = { if (it.type == type) GEM_BOOST else 1.0 })

private fun softens(type: String) =
    ItemRules(softens = { if (it.type == type && it.multiplier > 1) 0.5 else 1.0 })

/** The type of the moves that Silk Scarf and the like, the plates and the incenses power up */
internal val BOOSTERS = mapOf(
    "normal" to listOf("silk-scarf"),
    "fire" to listOf("charcoal", "flame-plate"),
    "water" to listOf("mystic-water", "splash-plate", "sea-incense", "wave-incense"),
    "electric" to listOf("magnet", "zap-plate"),
    "grass" to listOf("miracle-seed", "meadow-plate", "rose-incense"),
    "ice" to listOf("never-melt-ice", "icicle-plate"),
    "fighting" to listOf("black-belt", "fist-plate"),
    "poison" to listOf("poison-barb", "toxic-plate"),
    "ground" to listOf("soft-sand", "earth-plate"),
    "flying" to listOf("sharp-beak", "sky-plate"),
    "psychic" to listOf("twisted-spoon", "mind-plate", "odd-incense"),
    "bug" to listOf("silver-powder", "insect-plate"),
    "rock" to listOf("hard-stone", "stone-plate", "rock-incense"),
    "ghost" to listOf("spell-tag", "spooky-plate"),
    "dragon" to listOf("dragon-fang", "draco-plate"),
    "dark" to listOf("black-glasses", "dread-plate"),
    "steel" to listOf("metal-coat", "iron-plate"),
    "fairy" to listOf("fairy-feather", "pixie-plate"),
)

/** The berries that halve a super effective hit, by its type */
internal val TYPE_BERRIES = mapOf(
    "fire" to "occa-berry",
    "water" to "passho-berry",
    "electric" to "wacan-berry",
    "grass" to "rindo-berry",
    "ice" to "yache-berry",
    "fighting" to "chople-berry",
    "poison" to "kebia-berry",
    "ground" to "shuca-berry",
    "flying" to "coba-berry",
    "psychic" to "payapa-berry",
    "bug" to "tanga-berry",
    "rock" to "charti-berry",
    "ghost" to "kasib-berry",
    "dragon" to "haban-berry",
    "dark" to "colbur-berry",
    "steel" to "babiri-berry",
    "fairy" to "roseli-berry",
)

/** Every item that does something in a battle, by its id. Those of the catalog that are not here are in [AWAITING_THEIR_POKEMON] */
internal val HELD_ITEMS: Map<String, ItemRules> = buildMap {
    for ((type, items) in BOOSTERS) {
        items.forEach { put(it, boosts(type)) }
        put("$type-gem", gem(type))
    }
    TYPE_BERRIES.forEach { (type, berry) -> put(berry, softens(type)) }
    // Nothing is weak to Normal, so any hit will do
    put("chilan-berry", ItemRules(softens = { if (it.type == "normal") 0.5 else 1.0 }))
    put("lax-incense", ItemRules(aimedAt = INCENSE_ACCURACY))
    put("full-incense", ItemRules(order = { -1 }))
    putAll(BERRIES)
    putAll(SUPPORT_ITEMS)
    putAll(TACTICAL_ITEMS)
    putAll(RARE_ITEMS)
    putAll(SPECIES_ITEMS)
    putAll(REWARD_ITEMS)
}

/**
 * The item it holds, when it can do something: neither an Embargo, a Magic Room nor its own Klutz let it. Everything
 * an item does goes through here, by [itemRules] or by [carries], but for what still counts then: what
 * a battle gives, evolving and what only needs there to be one, which look at [Combatant.heldItem].
 */
internal val Combatant.workingItem: String? get() = heldItem?.takeUnless { itemStopped }

internal val Combatant.itemStopped: Boolean
    get() = embargo > 0 || Volatile.SPELLBOUND in volatiles || (ability == KLUTZ && heldItem !in KLUTZ_PROOF)

internal const val KLUTZ = "klutz"

/** What a Klutz gets right all the same: what only slows it down, and what looks after its ability */
private val KLUTZ_PROOF = setOf(
    "ability-shield", "macho-brace", "power-weight", "power-bracer", "power-belt", "power-lens", "power-band", "power-anklet",
)

/** Whether it holds [item] and it can do something */
internal fun Combatant.carries(item: String): Boolean = workingItem == item

/** What the item it holds does for it, if anything */
internal val Combatant.itemRules: ItemRules?
    get() = workingItem?.let(HELD_ITEMS::get)?.takeIf { it.holders == null || pokemon.pokemonId in it.holders }

/** [itemRules] as things are for [side]: with an Unnerve in front nobody eats the berry they hold by themselves */
internal fun BattleTurn.usableItem(side: SideId): ItemRules? =
    active(side).itemRules?.takeUnless { active(side).heldItem.isBerry && unnerved(side) }

private fun BattleTurn.unnerved(side: SideId) = active(side.other).run { !fainted && ability == "unnerve" }

/** What the item of [holder] multiplies the damage of a hit by, which is as effective as [multiplier] */
internal fun itemHit(holder: Combatant, multiplier: Double): Double = holder.itemRules?.hits?.invoke(multiplier) ?: 1.0

/** The item of the active Pokémon of [side] goes off, and from then on both sides know of it */
internal fun BattleTurn.activateItem(side: SideId, spent: Boolean) {
    val holder = active(side)
    val item = checkNotNull(holder.heldItem) { "There is no item to use" }
    if (spent) {
        useUp(side)
        if (item.isBerry) update(side) { it.copy(ateBerry = true) }
    } else {
        update(side) { it.copy(itemSeen = true) }
    }
    emit(BattleEvent.Item(side, seenSpecies(side), item, spent))
}

/** What the item of [side] multiplies the power of [move] by, without being spent */
internal fun BattleTurn.itemPower(side: SideId, move: Move): Double =
    active(side).itemRules?.power?.invoke(this, side, move) ?: 1.0

/** Spends the item of [side] on [move], which is about to hit, and returns what it multiplies its power by */
internal fun BattleTurn.spendOn(side: SideId, move: Move): Double {
    val boost = active(side).itemRules?.spentOn?.invoke(move) ?: return 1.0
    if (boost != 1.0) activateItem(side, spent = true)
    return boost
}

/** Spends the item of [side] on a hit it is about to take, and returns what it multiplies the damage by */
internal fun BattleTurn.softenedByItem(side: SideId, strike: Strike): Double {
    val left = usableItem(side)?.softens?.invoke(strike) ?: return 1.0
    if (left != 1.0) activateItem(side, spent = true)
    return left
}

/** Where the item of [side] leaves it among the moves of the same priority */
internal fun BattleTurn.itemOrder(side: SideId): Int = active(side).itemRules?.order?.invoke(this, side) ?: 0
