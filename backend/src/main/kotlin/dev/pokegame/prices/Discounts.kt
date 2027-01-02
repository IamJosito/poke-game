package dev.pokegame.prices

import dev.pokegame.shinyshop.ShinyCatalog
import dev.pokegame.shinyshop.boughtFigure

/** The upgrade that takes something off what is bought with money in the shop */
const val REGULAR_CUSTOMER = "regular-customer"

/** The upgrade that makes the training zone cheaper */
const val PERSONAL_TRAINER = "personal-trainer"

/**
 * [percent] of a price, rounded once to the nearest pokédollar, halves up. The app does the same in
 * `store/price.store.ts`.
 */
fun percentOf(price: Long, percent: Int): Long = (price * percent + 50) / 100

/** What the user pays of each price of the shop, in percent. Inside a transaction only. */
fun ShinyCatalog.shopPercentOf(userId: Long): Int =
    100 - (boughtFigure(userId, REGULAR_CUSTOMER, "discountPercent") ?: 0)

/** What the user pays of each price of the training zone, in percent. Inside a transaction only. */
fun ShinyCatalog.trainingPercentOf(userId: Long): Int = boughtFigure(userId, PERSONAL_TRAINER, "pricePercent") ?: 100
