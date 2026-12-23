package dev.pokegame.items

import dev.pokegame.prices.PriceList
import dev.pokegame.shop.changeItem
import dev.pokegame.wallet.Currency
import dev.pokegame.wallet.changeWallet

/** What a rare item the user already has pays, as it has no price */
const val REPEATED_RARE_PAY = 10_000L

/** An item won: [money] is null when it is now the user's, or what was paid as they already had it. */
data class ItemGain(val itemId: String, val money: Long?)

/**
 * Gives the user an item to hold they won or, when they already have it, pays them for it, up to the
 * limit of the wallet. The berries pile up, so they are always given. Inside a transaction only.
 */
fun gainItem(userId: Long, itemId: String, prices: PriceList): ItemGain {
    val item = requireNotNull(HeldItemCatalog.item(itemId)) { "$itemId cannot be held" }
    if (HeldItemCatalog.isBerry(itemId)) {
        changeItem(userId, itemId, 1, true)
        return ItemGain(itemId, null)
    }
    if (giveObject(userId, itemId)) return ItemGain(itemId, null)
    return ItemGain(itemId, changeWallet(userId, Currency.POKEDOLLARS, repeatedPay(item, prices), true).applied)
}

/** Half of what the item costs now, rounded down, or [REPEATED_RARE_PAY]. */
internal fun repeatedPay(item: HeldItem, prices: PriceList): Long =
    if (item.rarity == ItemRarity.RARE) REPEATED_RARE_PAY else currentPrice(item, prices) / 2

/**
 * What the item costs now. The admins cannot change it yet: once [prices] has the items to hold, this
 * is the only place to ask it.
 */
@Suppress("UNUSED_PARAMETER")
private fun currentPrice(item: HeldItem, prices: PriceList): Long =
    checkNotNull(item.price) { "${item.id} is not sold" }
