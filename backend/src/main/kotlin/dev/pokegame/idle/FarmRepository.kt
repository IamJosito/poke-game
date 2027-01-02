package dev.pokegame.idle

import dev.pokegame.shinyshop.hasShinyUpgrade
import dev.pokegame.shinyshop.boughtFigure
import dev.pokegame.shinyshop.ShinyCatalog
import dev.pokegame.captures.copiesWithIds
import dev.pokegame.database.InstantColumnType
import dev.pokegame.daycare.daycareCopiesOf
import dev.pokegame.shop.itemsOf
import dev.pokegame.shop.setItem
import dev.pokegame.users.lockUser
import dev.pokegame.wallet.Limits
import dev.pokegame.wallet.Rarity
import dev.pokegame.wallet.addCapped
import dev.pokegame.wallet.lockWallet
import dev.pokegame.wallet.rarityOf
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.batchInsert
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import java.time.Clock
import java.time.Instant
import java.time.temporal.ChronoUnit

private object FarmTrees : Table("farm_trees") {
    val userId = long("user_id")
    val slot = integer("slot")
    val readyAt = registerColumn("ready_at", InstantColumnType())
    override val primaryKey = PrimaryKey(userId, slot)
}

private object FarmWorkers : Table("farm_workers") {
    val copyId = long("copy_id")
    val userId = long("user_id")
    val id = long("id").autoIncrement()
    override val primaryKey = PrimaryKey(copyId)
}

data class FarmTree(val slot: Int, val itemId: String, val secondsLeft: Int)

data class FarmWorker(val copyId: Long, val pokemonId: Int, val shiny: Boolean, val rarity: Rarity)

/** With [autoHarvest] the ready trees are collected by themselves. */
data class FarmState(
    val trees: List<FarmTree>,
    val workers: List<FarmWorker>,
    val secondsPerTree: Int,
    val maxWorkers: Int = Farm.MAX_WORKERS,
    val autoHarvest: Boolean = false,
    /** How much faster the fertilizer makes the trees grow */
    val fasterPercent: Int = 0,
)

/** The Apricorns added to the inventory from one tree. */
data class Harvested(val itemId: String, val quantity: Int)

/** What happened when copies were put to work: either all of them or none. */
sealed interface HireResult {
    data class Hired(val farm: FarmState) : HireResult
    data object NotOwned : HireResult
    data object AlreadyWorking : HireResult
    data object InTeam : HireResult
    data object Reserved : HireResult
    /** The farm has room for [max] */
    data class TooMany(val max: Int) : HireResult
}

/** What happened when one tree or every ready tree was collected. */
sealed interface CollectResult {
    data class Collected(val collected: List<Harvested>, val farm: FarmState) : CollectResult
    data object NotReady : CollectResult
    data object Full : CollectResult
}

/**
 * The copies of the user that are busy, on the farm or at the daycare: they can do nothing else meanwhile.
 * Inside a transaction only.
 */
fun workingCopiesOf(userId: Long): Set<Long> = farmCopiesOf(userId) + daycareCopiesOf(userId)

/** The copies of the user working on the farm, in the order they were hired */
private fun farmCopiesOf(userId: Long): Set<Long> = FarmWorkers
    .select(FarmWorkers.copyId)
    .where { FarmWorkers.userId eq userId }
    .orderBy(FarmWorkers.id, SortOrder.ASC)
    .mapTo(LinkedHashSet()) { it[FarmWorkers.copyId] }

/**
 * Sends every worker of the user home, and the trees still growing slow down accordingly. Inside a
 * transaction that holds the user's row only.
 */
fun dismissWorkers(userId: Long, now: Instant) {
    val before = secondsPerTreeOf(workersOf(userId))
    FarmWorkers.deleteWhere { FarmWorkers.userId eq userId }
    rescaleTrees(userId, now.truncatedTo(ChronoUnit.MILLIS), before, secondsPerTreeOf(emptyList()))
}

private fun workersOf(userId: Long): List<FarmWorker> {
    val ids = farmCopiesOf(userId)
    val copies = copiesWithIds(userId, ids).associateBy { it.id }
    return ids.mapNotNull { id ->
        copies[id]?.let { FarmWorker(id, it.pokemonId, it.shiny, rarityOf(it.pokemonId)) }
    }
}

private fun secondsPerTreeOf(workers: List<FarmWorker>, fasterPercent: Int = 0) =
    Farm.secondsPerTree(workers.map { it.rarity }, fasterPercent)

private fun readyAtOf(userId: Long): Map<Int, Instant> = FarmTrees
    .select(FarmTrees.slot, FarmTrees.readyAt)
    .where { FarmTrees.userId eq userId }
    .orderBy(FarmTrees.slot, SortOrder.ASC)
    .associate { it[FarmTrees.slot] to it[FarmTrees.readyAt] }

private fun setReadyAt(userId: Long, slot: Int, readyAt: Instant) {
    FarmTrees.update({ (FarmTrees.userId eq userId) and (FarmTrees.slot eq slot) }) {
        it[FarmTrees.readyAt] = readyAt
    }
}

/** What is left of each tree still growing changes with the duration; the ready ones stay ready. */
private fun rescaleTrees(userId: Long, now: Instant, before: Int, after: Int) {
    readyAtOf(userId)
        .filterValues { it > now }
        .forEach { (slot, readyAt) -> setReadyAt(userId, slot, Farm.rescale(readyAt, now, before, after)) }
}

private const val FERTILIZER = "special-fertilizer"
private const val AUTO_HARVEST = "auto-harvest"
private const val EXTRA_HANDS = "extra-hands"

/**
 * The farm of each user. The user's row is locked while it changes, so no tree is collected twice
 * and no copy is hired while it is released or moved. [clock] says when trees are ready and
 * [harvest] how many Apricorns one gives. The upgrades of the shiny token shop have their figures in [catalog].
 */
class FarmRepository(
    private val database: Database,
    private val clock: Clock = Clock.systemUTC(),
    private val harvest: () -> Int = { Farm.HARVEST.random() },
    private val catalog: ShinyCatalog = ShinyCatalog.load(),
) {
    suspend fun farm(userId: Long): FarmState = query(userId) { now -> stateOf(userId, now) }

    /** Puts those copies to work, or none of them. */
    suspend fun hire(userId: Long, copyIds: Set<Long>): HireResult = query(userId) { now ->
        val workers = workersOf(userId)
        val working = workers.map { it.copyId }.toSet()
        val copies = copiesWithIds(userId, copyIds)
        when {
            copies.size != copyIds.size -> HireResult.NotOwned
            copyIds.any { it in working } || copies.any { it.working } -> HireResult.AlreadyWorking
            copies.any { it.teamSlot != null } -> HireResult.InTeam
            copies.any { it.reserved } -> HireResult.Reserved
            workers.size + copyIds.size > maxWorkersOf(userId) -> HireResult.TooMany(maxWorkersOf(userId))
            else -> {
                val before = durationOf(userId, workers)
                plantMissing(userId, now, before)
                copyIds.forEach { id ->
                    FarmWorkers.insert {
                        it[copyId] = id
                        it[FarmWorkers.userId] = userId
                    }
                }
                rescaleTrees(userId, now, before, durationOf(userId, workersOf(userId)))
                HireResult.Hired(stateOf(userId, now))
            }
        }
    }

    /** Sends that copy home: the farm after it, or null when it was not working. */
    suspend fun dismiss(userId: Long, copyId: Long): FarmState? = query(userId) { now ->
        val before = durationOf(userId, workersOf(userId))
        val dismissed = FarmWorkers.deleteWhere {
            (FarmWorkers.copyId eq copyId) and (FarmWorkers.userId eq userId)
        }
        if (dismissed == 0) {
            return@query null
        }
        rescaleTrees(userId, now, before, durationOf(userId, workersOf(userId)))
        stateOf(userId, now)
    }

    /** Collects the tree of that [slot], which has to be one of the farm, and replants it. */
    suspend fun collect(userId: Long, slot: Int): CollectResult = query(userId) { now ->
        val duration = durationOf(userId, workersOf(userId))
        plantMissing(userId, now, duration)
        if (readyAtOf(userId).getValue(slot) > now) {
            return@query CollectResult.NotReady
        }
        val harvested = collectTree(userId, slot, now, duration) ?: return@query CollectResult.Full
        CollectResult.Collected(listOf(harvested), stateOf(userId, now))
    }

    /** Collects every ready tree whose Apricorn still fits. */
    suspend fun collectAll(userId: Long): CollectResult.Collected = query(userId) { now ->
        val duration = durationOf(userId, workersOf(userId))
        plantMissing(userId, now, duration)
        val collected = readyAtOf(userId)
            .filterValues { it <= now }
            .keys
            .mapNotNull { collectTree(userId, it, now, duration) }
        CollectResult.Collected(collected, stateOf(userId, now))
    }

    /** Adds the Apricorns of a ready tree and replants it, or null when no more of them fit. */
    private fun collectTree(userId: Long, slot: Int, now: Instant, duration: Int): Harvested? {
        // The wallet is what the shop and the Workshop lock while they change the inventory
        lockWallet(userId)
        val itemId = Farm.TREES[slot]
        val current = itemsOf(userId)[itemId] ?: 0
        if (current >= Limits.MAX_ITEMS) {
            return null
        }
        val total = addCapped(current, harvest(), Limits.MAX_ITEMS)
        setItem(userId, itemId, total)
        setReadyAt(userId, slot, now.plusSeconds(duration.toLong()))
        return Harvested(itemId, total - current)
    }

    /** Plants the trees the user does not have yet, which is all of them the first time. */
    private fun plantMissing(userId: Long, now: Instant, duration: Int) {
        val planted = readyAtOf(userId).keys
        FarmTrees.batchInsert(Farm.TREES.indices - planted, shouldReturnGeneratedValues = false) {
            this[FarmTrees.userId] = userId
            this[FarmTrees.slot] = it
            this[FarmTrees.readyAt] = now.plusSeconds(duration.toLong())
        }
    }

    /**
     * With the automatic harvest, collects what has been ready since the last time, one cycle after another, and
     * replants it. Whatever reads or spends Apricorns calls this first, so the inventory is as if each tree had been
     * collected the moment it was ready. Inside a transaction that holds the user's row and not yet their wallet.
     */
    fun collectByItself(userId: Long) {
        if (hasShinyUpgrade(userId, AUTO_HARVEST)) collectByItself(userId, now())
    }

    private fun collectByItself(userId: Long, now: Instant) {
        val duration = durationOf(userId, workersOf(userId))
        plantMissing(userId, now, duration)
        val ready = readyAtOf(userId).filterValues { it <= now }
        if (ready.isEmpty()) return
        lockWallet(userId)
        val items = itemsOf(userId)
        ready.forEach { (slot, first) ->
            val itemId = Farm.TREES[slot]
            val current = items[itemId] ?: 0
            var total = current
            var readyAt = first
            // Only a harvest that fits whole: what does not waits in the tree
            while (readyAt <= now && total + Farm.HARVEST.last <= Limits.MAX_ITEMS) {
                total = addCapped(total, harvest(), Limits.MAX_ITEMS)
                readyAt = readyAt.plusSeconds(duration.toLong())
            }
            if (total != current) setItem(userId, itemId, total)
            // A waiting one is ready since now: once there is room it is collected and grows again from then
            setReadyAt(userId, slot, if (readyAt <= now) now else readyAt)
        }
    }

    /**
     * Around a purchase of the shiny token shop: the fertilizer keeps what each tree has grown, and the automatic
     * harvest starts now, whatever a ready tree has waited. Inside a transaction that holds the user's row.
     */
    fun aroundPurchase(userId: Long, upgradeId: String, grant: () -> Unit) {
        if (upgradeId != FERTILIZER && upgradeId != AUTO_HARVEST) return grant()
        val now = now()
        if (hasShinyUpgrade(userId, AUTO_HARVEST)) collectByItself(userId, now)
        val before = durationOf(userId, workersOf(userId))
        plantMissing(userId, now, before)
        grant()
        rescaleTrees(userId, now, before, durationOf(userId, workersOf(userId)))
        if (upgradeId == AUTO_HARVEST) {
            readyAtOf(userId).filterValues { it < now }.keys.forEach { setReadyAt(userId, it, now) }
            collectByItself(userId, now)
        }
    }

    private fun maxWorkersOf(userId: Long) = catalog.boughtFigure(userId, EXTRA_HANDS, "workers") ?: Farm.MAX_WORKERS

    private fun fasterPercentOf(userId: Long) = catalog.boughtFigure(userId, FERTILIZER, "fasterPercent") ?: 0

    private fun durationOf(userId: Long, workers: List<FarmWorker>) =
        secondsPerTreeOf(workers, fasterPercentOf(userId))

    private fun stateOf(userId: Long, now: Instant): FarmState {
        val workers = workersOf(userId)
        val duration = durationOf(userId, workers)
        plantMissing(userId, now, duration)
        val trees = readyAtOf(userId).map { (slot, readyAt) ->
            FarmTree(slot, Farm.TREES[slot], Farm.secondsLeft(readyAt, now))
        }
        val autoHarvest = hasShinyUpgrade(userId, AUTO_HARVEST)
        return FarmState(trees, workers, duration, maxWorkersOf(userId), autoHarvest, fasterPercentOf(userId))
    }

    // The database keeps less precision than the clock, which would round a second up
    private fun now(): Instant = clock.instant().truncatedTo(ChronoUnit.MILLIS)

    private suspend fun <T> query(userId: Long, block: (Instant) -> T): T = withContext(Dispatchers.IO) {
        transaction(database) {
            lockUser(userId)
            val now = now()
            if (hasShinyUpgrade(userId, AUTO_HARVEST)) collectByItself(userId, now)
            block(now)
        }
    }
}
