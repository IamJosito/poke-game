package dev.pokegame.battle

import dev.pokegame.pokedex.Move

/** The ends of turn an Embargo lasts, counting that of the turn it is used in */
private const val EMBARGO_TURNS = 5
private const val STUFFED_STAGES = 2

internal const val FLING = "fling"
internal const val NATURAL_GIFT = "natural-gift"
internal const val POLTERGEIST = "poltergeist"
internal const val TEATIME = "teatime"
internal const val STUFF_CHEEKS = "stuff-cheeks"
internal const val MAGIC_ROOM = "magic-room"
internal const val BELCH = "belch"
private const val ACROBATICS = "acrobatics"
private const val KNOCK_OFF = "knock-off"

/** Status moves about what one of the two holds. Teatime and Magic Room, which are for both, are apart */
internal val ITEM_MOVES =
    setOf("bestow", "corrosive-gas", "embargo", "recycle", STUFF_CHEEKS, "switcheroo", "trick")

private val SWAPPING = setOf("switcheroo", "trick")
private val STEALING = setOf("covet", "thief")
private val BITING = setOf("bug-bite", "pluck")

private const val BERRY_POWER = 10
private const val PLATE_POWER = 90
private const val DRIVE_POWER = 70
private const val MEMORY_POWER = 50

/**
 * The power Fling has with each item, from Pokémon Showdown and, for those it says nothing of (the
 * crystals of the Pokémon of Hisui and the three reward ones), from pokeemerald-expansion. The gems,
 * the sword and the shield of Zacian and Zamazenta cannot be thrown, so they are not here.
 */
private val THROWN_POWER: Map<String, Int> = buildMap {
    fun throws(power: Int, vararg items: String) = items.forEach { put(it, power) }
    throws(
        10,
        "silk-scarf", "soft-sand", "silver-powder", "fairy-feather", "sea-incense", "wave-incense", "rose-incense",
        "odd-incense", "rock-incense", "lax-incense", "full-incense", "choice-band", "choice-specs", "choice-scarf",
        "expert-belt", "muscle-band", "wise-glasses", "wide-lens", "zoom-lens", "power-herb", "focus-sash", "focus-band",
        "bright-powder", "air-balloon", "leftovers", "big-root", "white-herb", "mental-herb", "smooth-rock",
        "electric-seed", "grassy-seed", "misty-seed", "psychic-seed", "red-card", "shed-shell", "destiny-knot",
        "lagging-tail", "ring-target", "metal-powder", "quick-powder",
    )
    throws(
        30,
        "charcoal", "mystic-water", "magnet", "miracle-seed", "never-melt-ice", "black-belt", "twisted-spoon", "spell-tag",
        "black-glasses", "metal-coat", "life-orb", "metronome", "punching-glove", "loaded-dice", "scope-lens",
        "kings-rock", "razor-fang", "covert-cloak", "clear-amulet", "ability-shield", "protective-pads", "black-sludge",
        "shell-bell", "berry-juice", "absorb-bulb", "cell-battery", "luminous-moss", "snowball", "adrenaline-orb",
        "throat-spray", "mirror-herb", "light-clay", "eject-button", "binding-band", "float-stone", "flame-orb",
        "toxic-orb", "light-ball", "deep-sea-scale", "soul-dew", "booster-energy", "lucky-egg", "amulet-coin", "everstone",
    )
    throws(40, "eviolite", "icy-rock", "lucky-punch")
    throws(50, "sharp-beak", "eject-pack")
    throws(
        60,
        "rocky-helmet", "utility-umbrella", "damp-rock", "heat-rock", "terrain-extender", "macho-brace", "stick",
        "adamant-orb", "lustrous-orb", "griseous-orb", "adamant-crystal", "lustrous-globe", "griseous-core",
        "wellspring-mask", "hearthflame-mask", "cornerstone-mask",
    )
    throws(
        70,
        "poison-barb", "dragon-fang", "power-weight", "power-bracer", "power-belt", "power-lens", "power-band", "power-anklet",
    )
    throws(
        80,
        "razor-claw", "quick-claw", "assault-vest", "heavy-duty-boots", "safety-goggles", "weakness-policy",
        "blunder-policy", "sticky-barb",
    )
    throws(90, "grip-claw", "thick-club", "deep-sea-tooth")
    throws(100, "hard-stone", "room-service")
    throws(130, "iron-ball")
}

/** The status some items leave on who they are thrown at */
private val THROWN_STATUS = mapOf(
    "flame-orb" to Status.BURN,
    "light-ball" to Status.PARALYSIS,
    "poison-barb" to Status.POISON,
    "toxic-orb" to Status.BAD_POISON,
)

/** How strong Fling is with [item]; null when it cannot be thrown */
internal fun thrownPower(item: String): Int? = when {
    item.isBerry -> BERRY_POWER
    item.endsWith("-plate") -> PLATE_POWER
    item.endsWith("-drive") -> DRIVE_POWER
    item.endsWith("-memory") -> MEMORY_POWER
    else -> THROWN_POWER[item]
}

private const val COMMON_GIFT = 80
private const val RARE_GIFT = 100

/** The type Natural Gift takes from each berry, by the power it has with them */
private val GIFTS: Map<String, Pair<String, Int>> = buildMap {
    fun gives(power: Int, vararg types: Pair<String, String>) =
        types.forEach { (berry, type) -> put("$berry-berry", type to power) }
    gives(
        COMMON_GIFT,
        "cheri" to "fire", "chesto" to "water", "pecha" to "electric", "rawst" to "grass", "aspear" to "ice",
        "leppa" to "fighting", "oran" to "poison", "persim" to "ground", "lum" to "flying", "sitrus" to "psychic",
        "figy" to "bug", "wiki" to "rock", "mago" to "ghost", "aguav" to "dragon", "iapapa" to "dark",
        "chilan" to "normal", "occa" to "fire", "passho" to "water", "wacan" to "electric", "rindo" to "grass",
        "yache" to "ice", "chople" to "fighting", "kebia" to "poison", "shuca" to "ground", "coba" to "flying",
        "payapa" to "psychic", "tanga" to "bug", "charti" to "rock", "kasib" to "ghost", "haban" to "dragon",
        "colbur" to "dark", "babiri" to "steel", "roseli" to "fairy",
    )
    gives(
        RARE_GIFT,
        "liechi" to "grass", "ganlon" to "ice", "salac" to "fighting", "petaya" to "poison", "apicot" to "ground",
        "lansat" to "flying", "starf" to "psychic", "enigma" to "bug", "micle" to "rock", "custap" to "ghost",
        "jaboca" to "dragon", "rowap" to "dark", "kee" to "fairy", "maranga" to "dark",
    )
}

/** The type and the power of Natural Gift with [item]; null when it is not a berry */
internal fun giftOf(item: String): Pair<String, Int>? = GIFTS[item]

/** The type Techno Blast takes from each drive */
private val DRIVES = mapOf("douse-drive" to "water", "shock-drive" to "electric", "burn-drive" to "fire", "chill-drive" to "ice")

/** The type Ivy Cudgel takes from each mask, which only Ogerpon can wear */
private val MASKS = mapOf("wellspring-mask" to "water", "hearthflame-mask" to "fire", "cornerstone-mask" to "rock")

/** The type of the plate [item] is */
internal fun typeOfPlate(item: String): String? =
    item.takeIf { it.endsWith("-plate") }?.let { plate -> BOOSTERS.entries.first { plate in it.value }.key }

/** This move as [user] would use it now: Fling, Natural Gift and the like are what their user holds */
internal fun Move.inHandsOf(user: Combatant): Move = when (id) {
    "judgment" -> user.workingItem?.let(::typeOfPlate)?.let { copy(type = it) }
    "multi-attack" -> user.workingItem?.takeIf { it.endsWith("-memory") }?.let { copy(type = it.removeSuffix("-memory")) }
    "techno-blast" -> user.workingItem?.let(DRIVES::get)?.let { copy(type = it) }
    "ivy-cudgel" -> user.workingItem?.takeIf { user.itemRules != null }?.let(MASKS::get)?.let { copy(type = it) }
    // Not even what a Klutz gets right can be thrown by it, nor the plate that is part of a Multitype
    FLING -> user.workingItem?.takeUnless { user.ability == KLUTZ || user.melds(it) }?.let(::thrownPower)?.let { copy(power = it) }
    NATURAL_GIFT -> user.workingItem?.let(::giftOf)?.let { (type, power) -> copy(type = type, power = power) }
    else -> null
} ?: this

/**
 * [power] by who holds something, whether it does anything or not: Acrobatics with empty hands, and Knock
 * Off against somebody without them
 */
internal fun armedPower(move: Move, power: Int, user: Combatant, target: Combatant): Int = when {
    move.id == ACROBATICS && user.heldItem == null -> power * 2
    move.id == KNOCK_OFF && target.heldItem != null -> power * 3 / 2
    else -> power
}

/** Whether what [user] and [target] hold, or have eaten, keeps [move] from ever working as things are */
internal fun lacksItem(move: Move, user: Combatant, target: Combatant): Boolean = when (move.id) {
    FLING, NATURAL_GIFT -> move.inHandsOf(user).power == null
    POLTERGEIST -> target.heldItem == null
    BELCH -> !user.ateBerry
    STUFF_CHEEKS -> !user.heldItem.isBerry
    else -> false
}

/** Nobody may choose a move that needs a berry it does not have, or has not eaten */
internal fun needsBerry(move: String, user: Combatant): Boolean =
    (move == BELCH && !user.ateBerry) || (move == STUFF_CHEEKS && !user.heldItem.isBerry)

/** Fling and Natural Gift use up what [side] holds as soon as they have somebody in front, even if they miss */
internal fun BattleTurn.armWith(side: SideId, move: Move) {
    when (move.id) {
        FLING -> throwItem(side)
        NATURAL_GIFT -> offerBerry(side)
    }
}

/**
 * What a hit of [move] does with the items at once, before anything answers to it. When it has not been
 * [direct], as a Substitute has taken it, what is thrown is lost and nothing else happens
 */
internal fun BattleTurn.handleItems(side: SideId, move: Move, direct: Boolean) {
    val target = side.other
    if (!direct) {
        if (move.id == FLING) letGo(side)
        return
    }
    when (move.id) {
        in BITING -> stealBite(side)
        "incinerate" -> if (active(target).heldItem.run { isBerry || this?.endsWith("-gem") == true }) {
            discard(target, ItemFate.BURNED)
        }
        FLING -> {
            val item = active(side).heldItem ?: return
            letGo(side)
            strikeWith(item, target)
        }
    }
}

/** What an [item] thrown at [target] does besides the damage */
private fun BattleTurn.strikeWith(item: String, target: SideId) {
    val from = target.other
    if (active(target).fainted) return
    when {
        item.isBerry -> savour(target, item)
        item == "white-herb" || item == "mental-herb" ->
            if (HELD_ITEMS.getValue(item).run { wants?.invoke(this@strikeWith, target) == true }) {
                HELD_ITEMS.getValue(item).eaten?.invoke(this, target)
            }
        active(target).shrugsOff(active(from)) -> {}
        item in THROWN_STATUS -> inflict(target, THROWN_STATUS.getValue(item), from)
        item == "kings-rock" || item == "razor-fang" ->
            if (active(target).abilityAgainst(active(from)) != "inner-focus") flinched += target
    }
}

/** What a hit of [move] takes once its target has answered to it. Whoever has just spent a gem steals nothing */
internal fun BattleTurn.seizeItem(side: SideId, move: Move, spentGem: Boolean) {
    when (move.id) {
        KNOCK_OFF -> discard(side.other, ItemFate.REMOVED)
        in STEALING -> if (!spentGem) steal(side)
    }
}

/** One of [ITEM_MOVES]. False when it does nothing; what stops it is told here */
internal fun BattleTurn.useItemMove(side: SideId, move: Move): Boolean {
    val target = side.other
    val taking = move.id in SWAPPING || move.id == "corrosive-gas"
    if (taking && (active(target).heldItem != null || active(side).heldItem != null) && holdsOn(target)) return false
    val worked = when (move.id) {
        "bestow" -> give(side)
        "corrosive-gas" -> (active(target).heldItem != null).also { if (it) discard(target, ItemFate.CORRODED) }
        "embargo" -> forbid(target)
        "recycle" -> recover(side, side, ItemFate.RECYCLED)
        STUFF_CHEEKS -> stuff(side)
        else -> exchange(side)
    }
    if (!worked) message(MessageKey.FAILED, side)
    // Failing for this, everybody knows the one in front has nothing
    if (!worked && taking && active(target).heldItem == null) reveal(target)
    return worked
}

private fun BattleTurn.forbid(side: SideId): Boolean {
    if (active(side).embargo > 0) return false
    update(side) { it.copy(embargo = EMBARGO_TURNS) }
    message(MessageKey.EMBARGOED, side)
    return true
}

/** The berry is only eaten if its Defense can go up */
private fun BattleTurn.stuff(side: SideId): Boolean {
    if (!active(side).canRaise(Stat.DEFENSE)) return false
    boost(side, listOf(Stat.DEFENSE to STUFFED_STAGES), side)
    eatNow(side)
    return true
}

/** [side] eats the berry it holds whether it needs it or not, and whoever is in front */
private fun BattleTurn.eatNow(side: SideId) {
    val berry = checkNotNull(active(side).heldItem) { "There is no berry to eat" }
    activateItem(side, spent = true)
    savour(side, berry)
}

/** Everybody out that can be reached eats its berry, first who invites them */
internal fun BattleTurn.serveTea(side: SideId, move: Move): Boolean {
    val foe = active(side.other)
    val sure = active(side).ability == "no-guard" || foe.ability == "no-guard"
    val guests = listOfNotNull(side, side.other.takeIf { !foe.fainted && (sure || reaches(move, foe)) })
        .filter { active(it).heldItem.isBerry }
    if (guests.isEmpty()) {
        message(MessageKey.FAILED, side)
        return false
    }
    message(MessageKey.TEATIME, side)
    guests.forEach(::eatNow)
    return true
}

/** What is better on the other side */
private val BURDENS = CHOICE_ITEMS + setOf(
    STICKY_BARB, IRON_BALL, LAGGING_TAIL, "flame-orb", "toxic-orb", "ring-target", "full-incense", "macho-brace",
    "power-weight", "power-bracer", "power-belt", "power-lens", "power-band", "power-anklet",
)

/** The rival has seen that this one holds nothing. An item it has not seen is hidden from it but still a chance */
private val Combatant.knownEmpty: Boolean get() = itemSeen && heldItem == null

/** Whether there is no use at all in the rival using [move] now, for what each one holds as far as it knows */
internal fun pointlessWithItems(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    val foe = state.player.current
    val holdsOn = abilityKeeps(foe, self)
    return when (move.id) {
        in SWAPPING -> holdsOn || (self.heldItem == null && foe.knownEmpty)
        "bestow" -> self.heldItem !in BURDENS || foe.heldItem != null
        "corrosive-gas" -> holdsOn || foe.knownEmpty
        "embargo" -> foe.embargo > 0 || foe.knownEmpty
        "recycle" -> self.heldItem != null || self.usedItem == null
        STUFF_CHEEKS -> !self.heldItem.isBerry || !self.gains(Stat.DEFENSE)
        TEATIME -> !self.heldItem.isBerry && !foe.heldItem.isBerry
        MAGIC_ROOM -> self.heldItem != null || foe.knownEmpty
        FLING, NATURAL_GIFT, POLTERGEIST, BELCH -> lacksItem(move, self, foe)
        else -> false
    }
}

private fun abilityKeeps(foe: Combatant, self: Combatant) = foe.abilityAgainst(self) == STICKY_HOLD

/** Whether a rival that thinks finds [move], which is not [pointlessWithItems], worth a turn */
internal fun worthwhileWithItems(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    val foe = state.player.current
    return when (move.id) {
        in SWAPPING -> self.heldItem in BURDENS || (self.heldItem == null && foe.heldItem != null && foe.heldItem !in BURDENS)
        "bestow", "recycle", STUFF_CHEEKS -> true
        "corrosive-gas", "embargo", MAGIC_ROOM -> foe.heldItem != null && foe.heldItem !in BURDENS
        else -> false
    }
}

/** Whether [move] of the rival would also leave the foe without the item it has been seen to hold */
internal fun disarms(move: Move, self: Combatant, foe: Combatant): Boolean {
    val item = foe.heldItem ?: return false
    if (abilityKeeps(foe, self)) return false
    return when (move.id) {
        KNOCK_OFF -> true
        in STEALING -> self.heldItem == null
        in BITING -> item.isBerry
        "incinerate" -> item.isBerry || item.endsWith("-gem")
        else -> false
    }
}
