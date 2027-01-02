package dev.pokegame.battle

import dev.pokegame.captures.speciesOwnedBy
import dev.pokegame.captures.UNIQUE_POKEMON
import dev.pokegame.reputation.battleStreakOf
import dev.pokegame.reputation.reputationOf
import dev.pokegame.shinyshop.LURE
import dev.pokegame.shinyshop.OLD_WHISTLE
import dev.pokegame.shinyshop.ShinyCatalog
import dev.pokegame.shinyshop.hasShinyUpgrade
import dev.pokegame.shinyshop.luresOf
import dev.pokegame.shinyshop.putLure
import dev.pokegame.shinyshop.shinyUpgradesOf
import dev.pokegame.shinyshop.whistlesLeft
import java.time.Clock
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.batchInsert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import dev.pokegame.shinyshop.streakBonusOf

private object SeenZones : Table("seen_zones") {
    val userId = long("user_id")
    val zone = varchar("zone", 20)
    override val primaryKey = PrimaryKey(userId, zone)
}

/**
 * Where a user stands in the zones: the ids of the [open] ones and, among them, of the [new] ones. [lures], the
 * type of the lure of each zone, and [whistlesLeft], the uses of the whistle today, are null without the upgrade.
 */
data class ZoneProgress(
    val reputationLevel: Int,
    val streak: Int,
    /** The percentage of extra money that [streak] gives this user now */
    val streakBonus: Int,
    val open: Set<String>,
    val new: Set<String>,
    val lures: Map<String, String>? = null,
    val whistlesLeft: Int? = null,
)

/**
 * The species the whistle can call in the zone: those of the user's Pokédex that can come out there, never a
 * legendary one. Inside a transaction only.
 */
fun whistleChoices(userId: Long, zone: BattleZone): List<Int> =
    speciesOwnedBy(userId).filter { it !in UNIQUE_POKEMON && zone.canHold(it) }.sorted()

/** What putting a lure came to */
enum class LureResult { PUT, NOT_OWNED, ZONE_CLOSED, BAD_TYPE }

/** Which zones each user has open, and which of them they have already seen. */
class ZoneRepository(
    private val database: Database,
    private val zones: BattleZones,
    private val shop: ShinyCatalog = ShinyCatalog.load(),
    private val clock: Clock = Clock.systemUTC(),
) {
    /** Nothing is new for who has never entered, however many zones they have open */
    suspend fun progress(userId: Long): ZoneProgress = query {
        val level = reputationOf(userId).level
        val open = openAt(level)
        val seen = SeenZones
            .select(SeenZones.zone)
            .where { SeenZones.userId eq userId }
            .map { it[SeenZones.zone] }
            .toSet()
        val owned = shinyUpgradesOf(userId)
        val streak = battleStreakOf(userId)
        ZoneProgress(
            level,
            streak,
            shop.streakBonusOf(userId, zones.streak).of(streak),
            open,
            if (seen.isEmpty()) emptySet() else open - seen,
            if (LURE in owned) luresOf(userId) else null,
            if (OLD_WHISTLE in owned) shop.whistlesLeft(userId, clock.instant()) else null,
        )
    }

    /** Puts a lure of [type] in the zone, one the zone does not already favour */
    suspend fun lure(userId: Long, zone: BattleZone, type: String): LureResult = query {
        when {
            !hasShinyUpgrade(userId, LURE) -> LureResult.NOT_OWNED
            !zone.isOpenFor(userId) -> LureResult.ZONE_CLOSED
            type !in TYPES || type in zone.types -> LureResult.BAD_TYPE
            else -> {
                putLure(userId, zone.id, type)
                LureResult.PUT
            }
        }
    }

    /** What the whistle can call in the zone, or null without the upgrade */
    suspend fun whistle(userId: Long, zone: BattleZone): List<Int>? = query {
        if (!hasShinyUpgrade(userId, OLD_WHISTLE)) null else whistleChoices(userId, zone)
    }

    /** The user has seen every zone they have open */
    suspend fun see(userId: Long): Unit = query {
        SeenZones.batchInsert(
            openAt(reputationOf(userId).level),
            ignore = true,
            shouldReturnGeneratedValues = false,
        ) {
            this[SeenZones.userId] = userId
            this[SeenZones.zone] = it
        }
    }

    private fun openAt(level: Int): Set<String> = zones.zones.filter { it.isOpenAt(level) }.map { it.id }.toSet()

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
