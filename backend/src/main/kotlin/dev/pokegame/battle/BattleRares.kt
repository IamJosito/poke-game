package dev.pokegame.battle

import dev.pokegame.items.ChosenRare
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.items.ItemGain
import dev.pokegame.items.gainItem
import dev.pokegame.items.giveChosenRare
import dev.pokegame.items.isOption
import dev.pokegame.items.optionsOf
import dev.pokegame.items.rareOptions
import dev.pokegame.items.toColumn
import dev.pokegame.prices.PriceList
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.plus
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.update
import kotlin.random.Random

/** Out of 100, how often a win gives a rare item at random */
const val RARE_CHANCE = 5

/** Every how many wins there is a rare item to choose */
const val WINS_PER_RARE = 10

private object BattleRares : Table("battle_rares") {
    val userId = long("user_id")
    val wins = integer("wins").default(0)
    val chosen = integer("chosen").default(0)
    val optionIds = text("options").nullable()
    override val primaryKey = PrimaryKey(userId)
}

/** Whether winning a battle by these rules counts for the rare items: the gym leaders and the tournament have their own rewards */
internal val BattleRules.givesRares: Boolean
    get() = opponent == OpponentKind.TRAINER && difficulty >= Difficulty.VERY_HARD && tournament == null

/**
 * Where a user stands with the rare items of the battles: the [wins] counted for the next one to
 * choose, from 1 to [WINS_PER_RARE] once there is any, and the [options] of the pending one, null when
 * there is none. No options left means that it pays money instead.
 */
data class RareStanding(val wins: Int, val options: List<String>?)

/** What a win gave: the item at random, if there was any, and how it leaves the ones to choose */
data class RareWin(val won: ItemGain?, val standing: RareStanding)

/** What happened when the pending rare item was chosen. Nothing is given unless it is [Chosen]. */
sealed interface ChooseBattleRareResult {
    data class Chosen(val rare: ChosenRare, val standing: RareStanding) : ChooseBattleRareResult
    data object NotAnOption : ChooseBattleRareResult
    data object NonePending : ChooseBattleRareResult
}

/**
 * Counts a win that [givesRares] and rolls for a rare item, paid when it is a repeated one. The options
 * come after it, so they never have the one just won. Inside a transaction that holds the user only.
 */
internal fun winRare(userId: Long, prices: PriceList, random: Random): RareWin {
    BattleRares.insertIgnore { it[BattleRares.userId] = userId }
    BattleRares.update({ BattleRares.userId eq userId }) { it[wins] = BattleRares.wins + 1 }
    val won = if (random.nextInt(100) < RARE_CHANCE) {
        gainItem(userId, HeldItemCatalog.RARE_IDS.random(random), prices)
    } else {
        null
    }
    return RareWin(won, rareStanding(userId, random))
}

/** Inside a transaction that holds the user only, as it may pick options. */
internal fun rareStanding(userId: Long, random: Random): RareStanding {
    val row = BattleRares.selectAll().where { BattleRares.userId eq userId }.singleOrNull()
        ?: return RareStanding(0, null)
    val wins = row[BattleRares.wins]
    // The tenth one is told as such, and not as none of the next ten
    val counted = if (wins == 0) 0 else (wins - 1) % WINS_PER_RARE + 1
    if (wins / WINS_PER_RARE <= row[BattleRares.chosen]) return RareStanding(counted, null)

    val kept = row[BattleRares.optionIds]?.let(::optionsOf)
    val options = rareOptions(userId, kept, random)
    if (options != kept) {
        BattleRares.update({ BattleRares.userId eq userId }) { it[optionIds] = options.toColumn() }
    }
    return RareStanding(counted, options)
}

/** Gives [itemId], or the money when it is null and there was nothing to choose. As [rareStanding]. */
internal fun chooseRare(userId: Long, itemId: String?, prices: PriceList, random: Random): ChooseBattleRareResult {
    val options = rareStanding(userId, random).options ?: return ChooseBattleRareResult.NonePending
    if (!isOption(itemId, options)) return ChooseBattleRareResult.NotAnOption
    BattleRares.update({ BattleRares.userId eq userId }) {
        it[chosen] = BattleRares.chosen + 1
        it[optionIds] = null
    }
    return ChooseBattleRareResult.Chosen(giveChosenRare(userId, itemId, prices), rareStanding(userId, random))
}
