package dev.pokegame.items

import dev.pokegame.prices.PriceList
import dev.pokegame.wallet.Currency
import dev.pokegame.wallet.changeWallet
import kotlin.random.Random

/** How many rare items there are to choose from, while the user is missing that many */
private const val RARE_OPTIONS = 3

/**
 * The rare items to choose from, none of which the user has: the [kept] ones, as asking again must
 * not change them, with others in the place of those won since. Fewer than three when the user has
 * almost every one, and none when they have them all. Inside a transaction only.
 */
internal fun rareOptions(userId: Long, kept: List<String>?, random: Random): List<String> {
    val missing = HeldItemCatalog.RARE_IDS - ownedObjectsOf(userId)
    val others = ArrayDeque((missing - kept.orEmpty().toSet()).shuffled(random))
    val options = kept.orEmpty().mapNotNull { if (it in missing) it else others.removeFirstOrNull() }.toMutableList()
    while (options.size < RARE_OPTIONS && others.isNotEmpty()) options += others.removeFirst()
    return options
}

/** The options as they are kept in a column. */
internal fun List<String>.toColumn(): String = joinToString(",")

internal fun optionsOf(column: String): List<String> = column.split(',').filter { it.isNotEmpty() }

/** Whether [itemId] is one of [options] or, with none left, nothing, which is asking for the money. */
internal fun isOption(itemId: String?, options: List<String>): Boolean =
    if (options.isEmpty()) itemId == null else itemId in options

/** Gives the rare item chosen or, when there was none to choose, pays for it. Inside a transaction only. */
internal fun giveChosenRare(userId: Long, itemId: String?, prices: PriceList): ChosenRare =
    if (itemId == null) {
        ChosenRare(null, changeWallet(userId, Currency.POKEDOLLARS, REPEATED_RARE_PAY, true).applied)
    } else {
        gainItem(userId, itemId, prices).let { ChosenRare(it.itemId, it.money) }
    }

/** Whether there is no rare item left to give to the user. Inside a transaction only. */
internal fun hasEveryRare(userId: Long): Boolean = ownedObjectsOf(userId).containsAll(HeldItemCatalog.RARE_IDS)

/** Gives a rare item the user does not have or, when they have them all, [money] in its place. Inside a transaction only. */
internal fun giveMissingRare(userId: Long, money: Long, random: Random): ChosenRare {
    val itemId = rareOptions(userId, null, random).firstOrNull()?.takeIf { giveObject(userId, it) }
    return ChosenRare(itemId, if (itemId != null) null else changeWallet(userId, Currency.POKEDOLLARS, money, true).applied)
}

/** The rare item given, or none as the user had them all, and the [money] paid instead */
data class ChosenRare(val itemId: String?, val money: Long?)
