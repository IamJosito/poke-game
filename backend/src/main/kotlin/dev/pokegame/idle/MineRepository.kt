package dev.pokegame.idle

import java.time.Duration
import dev.pokegame.shinyshop.hasShinyUpgrade
import dev.pokegame.shinyshop.boughtFigure
import dev.pokegame.shinyshop.ShinyCatalog
import dev.pokegame.prices.shopPercentOf
import dev.pokegame.prices.percentOf
import dev.pokegame.database.InstantColumnType
import dev.pokegame.prices.PriceList
import dev.pokegame.shop.itemsOf
import dev.pokegame.shop.setItem
import dev.pokegame.users.lockUser
import dev.pokegame.wallet.Limits
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.addCapped
import dev.pokegame.wallet.addToWallet
import dev.pokegame.wallet.lockWallet
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.batchInsert
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import org.jetbrains.exposed.v1.jdbc.upsert
import java.time.Clock
import java.time.Instant
import java.time.temporal.ChronoUnit
import kotlin.random.Random

private object Mines : Table("mines") {
    val userId = long("user_id")
    val energy = integer("energy")
    val energyAt = registerColumn("energy_at", InstantColumnType())
    val pickaxeLevel = integer("pickaxe_level")
    val equipped = integer("equipped")
    override val primaryKey = PrimaryKey(userId)
}

private object MineExpeditions : Table("mine_expeditions") {
    val userId = long("user_id")
    val board = text("board")
    override val primaryKey = PrimaryKey(userId)
}

private object MineDiscoveries : Table("mine_discoveries") {
    val userId = long("user_id")
    val itemId = varchar("item_id", 32)
    override val primaryKey = PrimaryKey(userId, itemId)
}

/** [level] and [equipped] are positions in [Mine.PICKAXES]. */
data class MineState(
    val energy: Int,
    val secondsToNext: Int,
    val level: Int,
    val equipped: Int,
    val discovered: Set<String>,
    val expedition: Board?,
    val rules: MineRules = MineRules(),
    /** What the user pays of the price of a pickaxe, in percent */
    val shopPercent: Int = 100,
)

/** How an expedition ended and what was added to the inventory from it. */
data class ExpeditionResult(val reason: EndReason, val collected: List<Harvested>)

enum class EndReason { LEFT, COLLAPSED, CLEARED }

sealed interface StartResult {
    data class Started(val mine: MineState) : StartResult
    data object NoEnergy : StartResult
    data object AlreadyDigging : StartResult
}

sealed interface HitResult {
    /** [result] is set when that hit ended the expedition. */
    data class Hit(val mine: MineState, val result: ExpeditionResult?) : HitResult
    data object NoExpedition : HitResult
    data object OffBoard : HitResult
}

data class Left(val mine: MineState, val result: ExpeditionResult)

sealed interface BuyResult {
    data class Bought(val mine: MineState) : BuyResult
    data object AlreadyOwned : BuyResult
    data object OutOfOrder : BuyResult
    data object NotEnoughMoney : BuyResult
    data object MissingMaterials : BuyResult
    data object PriceChanged : BuyResult
}

/** Takes the pickaxes, the energy spent, the open expedition and what was discovered. Inside a transaction only. */
fun resetMine(userId: Long) {
    Mines.deleteWhere { Mines.userId eq userId }
    MineExpeditions.deleteWhere { MineExpeditions.userId eq userId }
    MineDiscoveries.deleteWhere { MineDiscoveries.userId eq userId }
}

private const val LANTERN = "miner-lantern"
private const val DETECTOR = "ore-detector"
private const val HELMET = "miner-helmet"
private const val ENERGY_DRINK = "energy-drink"

/**
 * The mine of each user. The user's row is locked while it changes. [clock] refills the energy and
 * [random] makes the boards and the units of each mineral. The upgrades of the shiny token shop have
 * their figures in [catalog].
 */
class MineRepository(
    private val database: Database,
    private val clock: Clock = Clock.systemUTC(),
    private val random: Random = Random.Default,
    private val catalog: ShinyCatalog = ShinyCatalog.load(),
) {
    private data class Row(val energy: Energy, val level: Int, val equipped: Int)

    suspend fun mine(userId: Long): MineState = query(userId) { now -> stateOf(userId, now) }

    /** Spends the energy and opens an expedition with the equipped pickaxe. */
    suspend fun start(userId: Long, layout: BoardLayout): StartResult = query(userId) { now ->
        val row = rowOf(userId, now)
        when {
            boardOf(userId) != null -> StartResult.AlreadyDigging
            row.energy.amount < Mine.COST -> StartResult.NoEnergy
            else -> {
                // A full bar starts counting the next refill from now, which is what it says
                save(userId, row.copy(energy = row.energy.copy(amount = row.energy.amount - Mine.COST)))
                val rules = rulesOf(userId)
                val board = Mine.board(Mine.PICKAXES[row.equipped], layout, random, rules.spareClicks)
                setBoard(userId, if (rules.detector) board.detect(random) else board)
                StartResult.Started(stateOf(userId, now))
            }
        }
    }

    /** One hit of the pickaxe. The last one, or the one that unearths everything, ends it. */
    suspend fun hit(userId: Long, cell: Int): HitResult = query(userId) { now ->
        val board = boardOf(userId) ?: return@query HitResult.NoExpedition
        if (cell !in board.hardness.indices) {
            return@query HitResult.OffBoard
        }
        val next = board.dig(cell)
        val reason = when {
            next.unearthed().size == next.minerals.size -> EndReason.CLEARED
            next.collapsed -> EndReason.COLLAPSED
            else -> null
        }
        if (reason == null) {
            setBoard(userId, next)
            HitResult.Hit(stateOf(userId, now), null)
        } else {
            val result = close(userId, next, reason)
            HitResult.Hit(stateOf(userId, now), result)
        }
    }

    /** Ends the expedition by choice, or null when there is none. */
    suspend fun leave(userId: Long): Left? = query(userId) { now ->
        val board = boardOf(userId) ?: return@query null
        val result = close(userId, board, EndReason.LEFT)
        Left(stateOf(userId, now), result)
    }

    /**
     * Buys the pickaxe at [level] with money, as [prices] say, and materials, and equips it.
     * Nothing is bought when [expectedPrice] is given and is not its price.
     */
    suspend fun buy(
        userId: Long,
        level: Int,
        prices: PriceList = PriceList(),
        expectedPrice: Long? = null,
    ): BuyResult = query(userId) { now ->
        val row = rowOf(userId, now)
        val pickaxe = Mine.PICKAXES[level]
        if (level <= row.level) {
            return@query BuyResult.AlreadyOwned
        }
        if (level > row.level + 1) {
            return@query BuyResult.OutOfOrder
        }
        val price = percentOf(prices.pickaxe(pickaxe), catalog.shopPercentOf(userId))
        if (expectedPrice != null && expectedPrice != price) {
            return@query BuyResult.PriceChanged
        }
        val money = lockWallet(userId)
        val items = itemsOf(userId)
        when {
            money.pokedollars < price -> BuyResult.NotEnoughMoney
            pickaxe.materials.any { (id, quantity) -> (items[id] ?: 0) < quantity } -> BuyResult.MissingMaterials
            else -> {
                addToWallet(userId, Money(-price))
                pickaxe.materials.forEach { (id, quantity) -> setItem(userId, id, items.getValue(id) - quantity) }
                save(userId, row.copy(level = level, equipped = level))
                BuyResult.Bought(stateOf(userId, now))
            }
        }
    }

    /** Equips the pickaxe at [level], or null when the user does not have it. */
    suspend fun equip(userId: Long, level: Int): MineState? = query(userId) { now ->
        val row = rowOf(userId, now)
        if (level > row.level) {
            return@query null
        }
        save(userId, row.copy(equipped = level))
        stateOf(userId, now)
    }

    /** Adds the units of every unearthed mineral, up to the maximum, and forgets the expedition. */
    private fun close(userId: Long, board: Board, reason: EndReason): ExpeditionResult {
        MineExpeditions.deleteWhere { MineExpeditions.userId eq userId }
        val found = board.unearthed().groupBy { it.itemId }
            .mapValues { (_, minerals) -> minerals.sumOf { Mine.units(random) } }
        if (found.isEmpty()) {
            return ExpeditionResult(reason, emptyList())
        }
        MineDiscoveries.batchInsert(found.keys, ignore = true, shouldReturnGeneratedValues = false) {
            this[MineDiscoveries.userId] = userId
            this[MineDiscoveries.itemId] = it
        }
        // The wallet is what the shop and the Workshop lock while they change the inventory
        lockWallet(userId)
        val items = itemsOf(userId)
        val collected = found.map { (id, units) ->
            val current = items[id] ?: 0
            val total = addCapped(current, units, Limits.MAX_ITEMS)
            setItem(userId, id, total)
            Harvested(id, total - current)
        }
        return ExpeditionResult(reason, collected.sortedBy { Mine.MATERIALS.indexOf(it.itemId) })
    }

    /**
     * Around a purchase of the shiny token shop: the energy already counted stays as it is, so the lantern and the
     * drink only change what refills from now, and the detector also points in the open expedition. Inside a
     * transaction that holds the user's row.
     */
    fun aroundPurchase(userId: Long, upgradeId: String, grant: () -> Unit) {
        when (upgradeId) {
            LANTERN, ENERGY_DRINK -> {
                val now = clock.instant().truncatedTo(ChronoUnit.MILLIS)
                val before = rulesOf(userId)
                val row = rowOf(userId, now)
                grant()
                val after = rulesOf(userId)
                // What the next refill had waited stays as the same part of the new wait
                val waited = Duration.between(row.energy.since, now)
                    .multipliedBy(after.regenPeriod.seconds)
                    .dividedBy(before.regenPeriod.seconds)
                save(userId, row.copy(energy = row.energy.copy(since = now.minus(waited))))
            }
            DETECTOR -> {
                grant()
                boardOf(userId)?.let { setBoard(userId, it.detect(random)) }
            }
            else -> grant()
        }
    }

    private fun rulesOf(userId: Long) = MineRules(
        catalog.boughtFigure(userId, LANTERN, "maxEnergy") ?: Mine.MAX_ENERGY,
        catalog.boughtFigure(userId, ENERGY_DRINK, "rechargeMinutes")?.let { Duration.ofMinutes(it.toLong()) }
            ?: Mine.REGEN_PERIOD,
        catalog.boughtFigure(userId, HELMET, "hits") ?: Mine.SPARE_CLICKS,
        hasShinyUpgrade(userId, DETECTOR),
    )

    private fun rowOf(userId: Long, now: Instant): Row {
        Mines.insertIgnore {
            it[Mines.userId] = userId
            it[energy] = Mine.MAX_ENERGY
            it[energyAt] = now
            it[pickaxeLevel] = 0
            it[equipped] = 0
        }
        val row = Mines.select(Mines.energy, Mines.energyAt, Mines.pickaxeLevel, Mines.equipped)
            .where { Mines.userId eq userId }
            .single()
        val energy = Mine.recharge(Energy(row[Mines.energy], row[Mines.energyAt]), now, rulesOf(userId))
        return Row(energy, row[Mines.pickaxeLevel], row[Mines.equipped])
    }

    private fun save(userId: Long, row: Row) {
        Mines.update({ Mines.userId eq userId }) {
            it[energy] = row.energy.amount
            it[energyAt] = row.energy.since
            it[pickaxeLevel] = row.level
            it[equipped] = row.equipped
        }
    }

    private fun boardOf(userId: Long): Board? = MineExpeditions
        .select(MineExpeditions.board)
        .where { MineExpeditions.userId eq userId }
        .singleOrNull()
        ?.let { Json.decodeFromString<Board>(it[MineExpeditions.board]) }

    private fun setBoard(userId: Long, board: Board) {
        MineExpeditions.upsert {
            it[MineExpeditions.userId] = userId
            it[MineExpeditions.board] = Json.encodeToString(board)
        }
    }

    private fun stateOf(userId: Long, now: Instant): MineState {
        val row = rowOf(userId, now)
        val discovered = MineDiscoveries
            .select(MineDiscoveries.itemId)
            .where { MineDiscoveries.userId eq userId }
            .mapTo(mutableSetOf()) { it[MineDiscoveries.itemId] }
        val rules = rulesOf(userId)
        // Once the cell it points at is open there is nothing left to tell
        val board = boardOf(userId)?.let { it.copy(detected = it.detected?.takeIf { cell -> it.hardness[cell] > 0 }) }
        return MineState(
            row.energy.amount,
            Mine.secondsToNext(row.energy, now, rules),
            row.level,
            row.equipped,
            discovered,
            board,
            rules,
            catalog.shopPercentOf(userId),
        )
    }

    private suspend fun <T> query(userId: Long, block: (Instant) -> T): T = withContext(Dispatchers.IO) {
        transaction(database) {
            lockUser(userId)
            block(clock.instant().truncatedTo(ChronoUnit.MILLIS))
        }
    }
}
