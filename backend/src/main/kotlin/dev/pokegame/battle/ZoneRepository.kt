package dev.pokegame.battle

import dev.pokegame.reputation.battleStreakOf
import dev.pokegame.reputation.reputationOf
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.batchInsert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import dev.pokegame.shinyshop.ShinyCatalog
import dev.pokegame.shinyshop.streakBonusOf

private object SeenZones : Table("seen_zones") {
    val userId = long("user_id")
    val zone = varchar("zone", 20)
    override val primaryKey = PrimaryKey(userId, zone)
}

/** Where a user stands in the zones: the ids of the [open] ones and, among them, of the [new] ones. */
data class ZoneProgress(
    val reputationLevel: Int,
    val streak: Int,
    /** The percentage of extra money that [streak] gives this user now */
    val streakBonus: Int,
    val open: Set<String>,
    val new: Set<String>,
)

/** Which zones each user has open, and which of them they have already seen. */
class ZoneRepository(
    private val database: Database,
    private val zones: BattleZones,
    private val shiny: ShinyCatalog = ShinyCatalog.load(),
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
        val streak = battleStreakOf(userId)
        val bonus = shiny.streakBonusOf(userId, zones.streak).of(streak)
        ZoneProgress(level, streak, bonus, open, if (seen.isEmpty()) emptySet() else open - seen)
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
