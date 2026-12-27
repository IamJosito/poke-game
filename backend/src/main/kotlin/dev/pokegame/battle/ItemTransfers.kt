package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.ItemMoved
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.pokedex.Move

private const val HARVEST_CHANCE = 50
internal const val STICKY_HOLD = "sticky-hold"
internal const val PICKPOCKET = "pickpocket"

internal val String?.isBerry: Boolean get() = this != null && HeldItemCatalog.isBerry(this)

/** Who brought the item [side] holds now */
private fun BattleTurn.ownerOf(side: SideId): ItemOwner =
    active(side).itemOwner ?: ItemOwner(side, state.team(side).active)

/** [side] is left with nothing, which both sides know, and with what only came from holding it */
private fun BattleTurn.emptyHands(side: SideId) = update(side) {
    it.copy(
        heldItem = null,
        itemOwner = null,
        itemSeen = true,
        choice = null,
        insisting = null,
        volatiles = if (it.ability == "unburden") it.volatiles + Volatile.UNBURDENED else it.volatiles,
    )
}

/** [side] now holds the [item] that [owner] brought, for both sides to see. It does what it does in its own time */
private fun BattleTurn.receive(side: SideId, item: String, owner: ItemOwner) {
    val own = ItemOwner(side, state.team(side).active) == owner
    update(side) {
        it.copy(
            heldItem = item,
            itemOwner = owner.takeUnless { own },
            itemSeen = true,
            choice = null,
            insisting = null,
        )
    }
    // Had back by one of the player, it is not lost any more
    if (counts(side, owner)) {
        state = state.copy(eatenBerries = state.eatenBerries.orEmpty() - owner.index)
    }
}

/** Whether the berry [owner] brought is one for the user to lose or have back when it is [side] that has it */
private fun BattleTurn.counts(side: SideId, owner: ItemOwner) =
    !state.rules.versus && side == SideId.PLAYER && owner.side == SideId.PLAYER

/** What [from] holds changes hands */
internal fun BattleTurn.pass(from: SideId, to: SideId) {
    val item = checkNotNull(active(from).heldItem) { "There is no item to pass" }
    val owner = ownerOf(from)
    emptyHands(from)
    receive(to, item, owner)
}

/** A berry that [owner] brought is used up by the one out for [side] */
private fun BattleTurn.countBerry(side: SideId, item: String, owner: ItemOwner) {
    if (item.isBerry && counts(side, owner)) {
        state = state.copy(eatenBerries = state.eatenBerries.orEmpty() + owner.index)
    }
}

/** What [side] holds is spent, and may be had back unless it is a balloon that has burst */
internal fun BattleTurn.useUp(side: SideId) {
    val item = checkNotNull(active(side).heldItem) { "There is no item to use" }
    val owner = ownerOf(side)
    emptyHands(side)
    update(side) {
        it.copy(
            spentItem = item,
            usedItem = if (item == AIR_BALLOON) it.usedItem else UsedItem(item, owner, state.turn),
        )
    }
    countBerry(side, item, owner)
}

/** Tells what has happened to an [item], [emptied] being who has none now because of it */
private fun BattleTurn.tellMoved(side: SideId, item: String, fate: ItemFate, emptied: SideId? = null) =
    emit(ItemMoved(side, seenSpecies(side), item, fate, emptied))

/** Whether its Sticky Hold does not let the other side take what this one holds. That of a fainted one lets go */
internal fun Combatant.clings(taker: Combatant): Boolean =
    !fainted && heldItem != STICKY_BARB && abilityAgainst(taker) == STICKY_HOLD

/** [clings], which is told */
internal fun BattleTurn.holdsOn(side: SideId): Boolean {
    if (!active(side).clings(active(side.other))) return false
    announce(side)
    message(MessageKey.ITEM_KEPT, side)
    return true
}

/** What [side] holds is gone for the rest of the battle because of the other one, and cannot be had back */
internal fun BattleTurn.discard(side: SideId, fate: ItemFate) {
    val item = active(side).heldItem ?: return
    if (melded(side) || holdsOn(side)) return
    emptyHands(side)
    tellMoved(side, item, fate, emptied = side)
}

/** [side] takes for itself what the other one holds, with its hands empty */
internal fun BattleTurn.steal(side: SideId) {
    val item = active(side.other).heldItem ?: return
    if (active(side).fainted || active(side).heldItem != null || melded(side.other) || holdsOn(side.other)) return
    pass(side.other, side)
    tellMoved(side, item, ItemFate.STOLEN, emptied = side.other)
}

/**
 * The Pickpocket of [side], with its hands empty, takes what who has touched it with [move] holds, unless
 * one of the two is on its way out. Protective Pads are of no use against it, as they do not stop it in the games
 */
internal fun BattleTurn.pickPocket(side: SideId, move: Move) {
    val victim = side.other
    val holder = active(side)
    if (holder.ability != PICKPOCKET || holder.fainted || holder.heldItem != null || active(victim).heldItem == null) return
    if (!makesContact(active(victim), move.id) || ejected == side || expelled == victim || melded(victim) || holdsOn(victim)) return
    announce(side)
    steal(side)
}

/** [side] eats at once the berry the other one holds */
internal fun BattleTurn.stealBite(side: SideId) {
    val berry = active(side.other).heldItem?.takeIf { it.isBerry } ?: return
    if (active(side).fainted || holdsOn(side.other)) return
    val owner = ownerOf(side.other)
    emptyHands(side.other)
    countBerry(side, berry, owner)
    tellMoved(side, berry, ItemFate.EATEN, emptied = side.other)
    savour(side, berry)
}

/** False when it holds something or has nothing to give */
internal fun BattleTurn.give(side: SideId): Boolean {
    val item = active(side).heldItem ?: return false
    if (melded(side)) return false
    if (active(side.other).heldItem != null) return false
    pass(side, side.other)
    tellMoved(side.other, item, ItemFate.GIVEN, emptied = side)
    return true
}

/** Each one takes what the other holds; false when neither has anything */
internal fun BattleTurn.exchange(side: SideId): Boolean {
    val other = side.other
    val own = active(side).heldItem
    val theirs = active(other).heldItem
    if (own == null && theirs == null) return false
    if (melded(side) || melded(other)) return false
    if (own == null || theirs == null) {
        val giver = if (own == null) other else side
        pass(giver, giver.other)
        tellMoved(giver.other, checkNotNull(own ?: theirs), ItemFate.SWAPPED, emptied = giver)
        return true
    }
    val (ownOwner, theirOwner) = ownerOf(side) to ownerOf(other)
    SideId.entries.forEach(::emptyHands)
    receive(other, own, ownOwner)
    receive(side, theirs, theirOwner)
    tellMoved(side, theirs, ItemFate.SWAPPED)
    tellMoved(other, own, ItemFate.SWAPPED)
    return true
}

/** [side] throws what it holds, which it still has in its hands until [letGo] */
internal fun BattleTurn.throwItem(side: SideId) {
    val item = checkNotNull(active(side).heldItem) { "There is nothing to throw" }
    flinging = side
    tellMoved(side, item, ItemFate.THROWN, emptied = side)
}

/** The berry [side] holds goes into its Natural Gift, which is not eating it */
internal fun BattleTurn.offerBerry(side: SideId) {
    val berry = checkNotNull(active(side).heldItem) { "There is no berry to use" }
    useUp(side)
    tellMoved(side, berry, ItemFate.OFFERED, emptied = side)
}

/** What was thrown is gone, whether it has hit or not */
internal fun BattleTurn.letGo(side: SideId) {
    if (flinging != side) return
    flinging = null
    useUp(side)
}

/** The other side gets to see what [side] holds, or that it holds nothing, which is not told */
internal fun BattleTurn.reveal(side: SideId) {
    val item = active(side).heldItem
    update(side) { it.copy(itemSeen = true) }
    if (item != null) tellMoved(side, item, ItemFate.REVEALED)
}

/** Frisk looks at what is in front as it comes out */
internal fun BattleTurn.frisk(side: SideId) {
    if (active(side.other).heldItem != null) announce(side)
    reveal(side.other)
}

/** [side] has back what [from] used up; false when it has its hands full or there is nothing */
internal fun BattleTurn.recover(side: SideId, from: SideId, fate: ItemFate): Boolean {
    val used = active(from).usedItem ?: return false
    if (active(side).heldItem != null) return false
    update(from) { it.copy(usedItem = null, spentItem = null) }
    receive(side, used.item, used.owner)
    tellMoved(side, used.item, fate)
    return true
}

/** What the ability of [side] would get for it at the end of the turn: from itself or, with Pickup, from the other one */
private fun BattleTurn.gatheredFrom(side: SideId): SideId? {
    val holder = active(side)
    if (holder.fainted || holder.heldItem != null) return null
    val foe = active(side.other)
    return when (holder.ability) {
        "harvest" -> side.takeIf { holder.usedItem?.item.isBerry }
        // Only what has been used in this very turn
        "pickup" -> side.other.takeIf { !foe.fainted && foe.usedItem?.turn == state.turn }
        else -> null
    }
}

/**
 * Harvest, which never fails in the sun, and Pickup, the faster one first. As with the berries, the
 * speed is only looked at when both have something to get. A berry may be eaten at once.
 */
internal fun BattleTurn.gatherItems() {
    val gatherers = SideId.entries.filter { gatheredFrom(it) != null }
    if (gatherers.isEmpty()) return
    for (side in if (gatherers.size == 2) bySpeed() else gatherers) {
        val from = gatheredFrom(side) ?: continue
        val harvests = from == side
        if (harvests && conditions.weather?.sunny != true && !chance(HARVEST_CHANCE)) continue
        announce(side)
        recover(side, from, if (harvests) ItemFate.HARVESTED else ItemFate.PICKED_UP)
    }
    eatBerries()
}

/** At the end of a turn, an Embargo gets closer to its end */
internal fun BattleTurn.wearOffEmbargo(side: SideId) {
    val left = active(side).embargo - 1
    if (left < 0 || active(side).fainted) return
    update(side) { it.copy(embargo = left) }
    if (left == 0) message(MessageKey.EMBARGO_ENDED, side)
}

/** By the index of each member of the player, the berry it brought and has been used up by its own team */
fun BattleState.berriesEaten(): Map<Int, String> =
    eatenBerries.orEmpty().sorted()
        .mapNotNull { index -> player.members[index].pokemon.heldItem?.let { index to it } }.toMap()

/** What each member of the player still holds and was of a wild Pokémon, which is for the user to keep */
fun BattleState.spoils(): List<Pair<Int, String>> =
    if (rules.opponent != OpponentKind.WILD) {
        emptyList()
    } else {
        player.members.withIndex()
            .filter { (_, member) -> member.itemOwner?.side == SideId.RIVAL }
            .mapNotNull { (index, member) -> member.heldItem?.let { index to it } }
    }

/** A battle saved before the items could change hands: the berry each one has spent was its own, and already paid */
internal fun BattleState.withBerries(): BattleState {
    if (eatenBerries != null) return this
    val eaten = player.members.indices.filter { player.members[it].run { spentItem.isBerry && spentItem == pokemon.heldItem } }
    return copy(eatenBerries = eaten.toSet(), paidBerries = eaten.toSet())
}
