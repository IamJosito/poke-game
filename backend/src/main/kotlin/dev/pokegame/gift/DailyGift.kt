package dev.pokegame.gift

import dev.pokegame.candy.RARE_CANDY
import dev.pokegame.items.HeldItem
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.items.ItemRarity
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlin.random.Random

/** The day of the gift changes at midnight in Spain, for everyone */
val GIFT_ZONE: ZoneId = ZoneId.of("Europe/Madrid")

/** What the gift shows it is: the rarity of an item to hold, or [SPECIAL] for the Rare Candy */
@Serializable
enum class GiftRarity(val items: ItemRarity?) {
    @SerialName("common") COMMON(ItemRarity.COMMON),
    @SerialName("uncommon") UNCOMMON(ItemRarity.UNCOMMON),
    @SerialName("rare") RARE(ItemRarity.RARE),
    @SerialName("special") SPECIAL(null),
}

/** Out of a hundred, how often the gift is of each rarity. The one place the odds are set. */
val GIFT_ODDS: Map<GiftRarity, Int> = mapOf(
    GiftRarity.COMMON to 60,
    GiftRarity.UNCOMMON to 27,
    GiftRarity.RARE to 3,
    GiftRarity.SPECIAL to 10,
)

/** Only sold, never given away */
private val LEFT_OUT = setOf("lucky-egg", "amulet-coin")

/** What the gift can be: every item to hold, berries too, but for the ones left out. */
val GIFT_POOL: Map<ItemRarity, List<HeldItem>> by lazy {
    HeldItemCatalog.ITEMS.filterNot { it.id in LEFT_OUT }.groupBy { it.rarity }
}

/** What came out of the draw */
data class DrawnGift(val itemId: String, val rarity: GiftRarity)

/** The rarity first, and then any of its items, all alike. */
fun drawGift(random: Random): DrawnGift {
    var roll = random.nextInt(GIFT_ODDS.values.sum())
    val rarity = GIFT_ODDS.entries.first { (_, weight) ->
        roll -= weight
        roll < 0
    }.key
    val items = rarity.items ?: return DrawnGift(RARE_CANDY, rarity)
    return DrawnGift(GIFT_POOL.getValue(items).random(random).id, rarity)
}

fun giftDay(now: Instant): LocalDate = now.atZone(GIFT_ZONE).toLocalDate()

/** Seconds until the next day begins, which is not always 24 hours after the last one */
fun secondsToNextGift(now: Instant): Long {
    val next = giftDay(now).plusDays(1).atStartOfDay(GIFT_ZONE).toInstant()
    // Rounded up, so asking again then finds the new day
    return Duration.between(now, next).toMillis().plus(999) / 1000
}
