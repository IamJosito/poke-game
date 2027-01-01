package dev.pokegame.gift

import dev.pokegame.items.HeldItem
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.items.ItemRarity
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlin.random.Random

/** The day of the gift changes at midnight in Spain, for everyone */
val GIFT_ZONE: ZoneId = ZoneId.of("Europe/Madrid")

/** Out of a hundred, how often the gift is of each rarity. The one place the odds are set. */
val GIFT_ODDS: Map<ItemRarity, Int> = mapOf(
    ItemRarity.COMMON to 70,
    ItemRarity.UNCOMMON to 27,
    ItemRarity.RARE to 3,
)

/** Only sold, never given away */
private val LEFT_OUT = setOf("lucky-egg", "amulet-coin")

/** What the gift can be: every item to hold, berries too, but for the ones left out. */
val GIFT_POOL: Map<ItemRarity, List<HeldItem>> by lazy {
    HeldItemCatalog.ITEMS.filterNot { it.id in LEFT_OUT }.groupBy { it.rarity }
}

/** The rarity first, and then any of its items, all alike. */
fun drawGift(random: Random): HeldItem {
    var roll = random.nextInt(GIFT_ODDS.values.sum())
    val rarity = GIFT_ODDS.entries.first { (_, weight) ->
        roll -= weight
        roll < 0
    }.key
    return GIFT_POOL.getValue(rarity).random(random)
}

fun giftDay(now: Instant): LocalDate = now.atZone(GIFT_ZONE).toLocalDate()

/** Seconds until the next day begins, which is not always 24 hours after the last one */
fun secondsToNextGift(now: Instant): Long {
    val next = giftDay(now).plusDays(1).atStartOfDay(GIFT_ZONE).toInstant()
    // Rounded up, so asking again then finds the new day
    return Duration.between(now, next).toMillis().plus(999) / 1000
}
