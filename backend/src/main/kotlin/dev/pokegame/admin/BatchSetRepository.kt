package dev.pokegame.admin

import dev.pokegame.database.DateColumnType
import dev.pokegame.database.InstantColumnType
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.statements.UpdateBuilder
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import java.time.Instant

private object BatchSets : Table("batch_sets") {
    val id = long("id").autoIncrement()
    val name = varchar("name", 40)
    val icon = varchar("icon", 208)
    val resources = text("resources")
    val limitUses = integer("limit_uses")
    val limitReset = varchar("limit_reset", 8)
    val limitEvery = integer("limit_every").nullable()
    val limitFrom = registerColumn("limit_from", DateColumnType()).nullable()
    val limitTo = registerColumn("limit_to", DateColumnType()).nullable()

    override val primaryKey = PrimaryKey(id)
}

private object BatchSetUses : Table("batch_set_uses") {
    val setId = long("set_id")
    val userId = long("user_id")
    val used = integer("used")
    val windowStart = registerColumn("window_start", InstantColumnType())

    override val primaryKey = PrimaryKey(setId, userId)
}

private object SetIcons : Table("set_icons") {
    val id = long("id").autoIncrement()
    val path = varchar("path", 200)
    val contentType = varchar("content_type", 32)
    val bytes = binary("bytes")

    override val primaryKey = PrimaryKey(id)
}

private object StartingBatchTable : Table("starting_batch") {
    val resources = text("resources")
}

/** A saved batch. [iconId] is the copy of its PokeAPI sprite, null for an icon of the game. */
data class BatchSet(
    val id: Long,
    val name: String,
    val icon: String,
    val iconId: Long?,
    val resources: List<BatchResource>,
    val limit: SetLimit,
)

/** A set a TESTER may see, with what their account has left of it. */
data class TesterSet(val set: BatchSet, val period: LimitPeriod)

/** What happened when an account asked for a use of a set. */
sealed interface Claim {
    data class Taken(val set: TesterSet) : Claim

    /** There is no such set, or it is not offered now */
    data object NotFound : Claim

    data object NoUses : Claim
}

/** A copy of a PokeAPI sprite. */
class StoredIcon(val contentType: String, val bytes: ByteArray)

private fun encodeResources(resources: List<BatchResource>) =
    JsonArray(resources.map { it.toJson(it.quantity) }).toString()

/** The stored lines, leaving out any that names something the game no longer has. */
private fun decodeResources(text: String): List<BatchResource> =
    Json.decodeFromString<List<BatchResourceRequest>>(text).mapNotNull { it.toResource() }

/** What every new trainer gets. Inside a transaction only. */
fun startingBatch(): List<BatchResource> =
    decodeResources(StartingBatchTable.select(StartingBatchTable.resources).single()[StartingBatchTable.resources])

/** The saved batches and their uses, the copies of their icons and the starting batch. */
class BatchSetRepository(private val database: Database) {
    /** Every set, the oldest first. */
    suspend fun sets(): List<BatchSet> = query {
        toSets(BatchSets.selectAll().orderBy(BatchSets.id to SortOrder.ASC).map(::row))
    }

    suspend fun find(id: Long): BatchSet? = query { setOf(id) }

    /** The sets offered at [now], the oldest first, with what [userId] has left of each. */
    suspend fun testerSets(userId: Long, now: Instant): List<TesterSet> = query {
        val usages = BatchSetUses.selectAll()
            .where { BatchSetUses.userId eq userId }
            .associate { it[BatchSetUses.setId] to usage(it) }
        toSets(BatchSets.selectAll().orderBy(BatchSets.id to SortOrder.ASC).map(::row))
            .mapNotNull { set -> periodOf(set.limit, usages[set.id], now)?.let { TesterSet(set, it) } }
    }

    /**
     * Counts one use of the set by [userId], whose row stays locked until the end. Inside a
     * transaction only, the one that applies the set.
     */
    fun takeUse(setId: Long, userId: Long, now: Instant): Claim {
        val set = setOf(setId) ?: return Claim.NotFound
        if (periodOf(set.limit, null, now) == null) return Claim.NotFound
        val own = (BatchSetUses.setId eq setId) and (BatchSetUses.userId eq userId)
        BatchSetUses.insertIgnore {
            it[BatchSetUses.setId] = setId
            it[BatchSetUses.userId] = userId
            it[used] = 0
            it[windowStart] = now
        }
        // A row with nothing used has no period yet
        val stored = BatchSetUses.selectAll().where { own }.forUpdate().single().let(::usage)
        val before = periodOf(set.limit, stored.takeIf { it.used > 0 }, now) ?: return Claim.NotFound
        if (before.usesLeft == 0) return Claim.NoUses
        val after = Usage((before.current?.used ?: 0) + 1, before.current?.windowStart ?: now)
        BatchSetUses.update({ own }) {
            it[used] = after.used
            it[windowStart] = after.windowStart
        }
        return Claim.Taken(TesterSet(set, checkNotNull(periodOf(set.limit, after, now))))
    }

    suspend fun create(name: String, icon: String, resources: List<BatchResource>, limit: SetLimit): BatchSet = query {
        val id = BatchSets.insert {
            it[BatchSets.name] = name
            it[BatchSets.icon] = icon
            it[BatchSets.resources] = encodeResources(resources)
            it.setLimit(limit)
        }[BatchSets.id]
        checkNotNull(setOf(id))
    }

    /**
     * The set after the change, or null when there is none with that [id]. A null [limit] keeps the
     * one it has. The uses already made still count.
     */
    suspend fun update(
        id: Long,
        name: String,
        icon: String,
        resources: List<BatchResource>,
        limit: SetLimit?,
    ): BatchSet? = query {
        BatchSets.update({ BatchSets.id eq id }) {
            it[BatchSets.name] = name
            it[BatchSets.icon] = icon
            it[BatchSets.resources] = encodeResources(resources)
            if (limit != null) it.setLimit(limit)
        }
        setOf(id)
    }

    /** False when there is no set with that [id]. */
    suspend fun delete(id: Long): Boolean = query { BatchSets.deleteWhere { BatchSets.id eq id } > 0 }

    suspend fun hasIcon(path: String): Boolean = query {
        !SetIcons.select(SetIcons.id).where { SetIcons.path eq path }.empty()
    }

    /** Keeps the copy of a sprite, unless there is one of that [path] already. */
    suspend fun saveIcon(path: String, contentType: String, bytes: ByteArray): Unit = query {
        SetIcons.insertIgnore {
            it[SetIcons.path] = path
            it[SetIcons.contentType] = contentType
            it[SetIcons.bytes] = bytes
        }
    }

    suspend fun icon(id: Long): StoredIcon? = query {
        SetIcons.select(SetIcons.contentType, SetIcons.bytes)
            .where { SetIcons.id eq id }
            .singleOrNull()
            ?.let { StoredIcon(it[SetIcons.contentType], it[SetIcons.bytes]) }
    }

    suspend fun starting(): List<BatchResource> = query { startingBatch() }

    suspend fun saveStarting(resources: List<BatchResource>): Unit = query {
        StartingBatchTable.update { it[StartingBatchTable.resources] = encodeResources(resources) }
    }

    private fun UpdateBuilder<*>.setLimit(limit: SetLimit) {
        this[BatchSets.limitUses] = limit.uses
        this[BatchSets.limitReset] = limit.reset.name
        this[BatchSets.limitEvery] = limit.every
        this[BatchSets.limitFrom] = limit.from
        this[BatchSets.limitTo] = limit.to
    }

    private fun usage(row: ResultRow) = Usage(row[BatchSetUses.used], row[BatchSetUses.windowStart])

    private class Row(val id: Long, val name: String, val icon: String, val resources: String, val limit: SetLimit)

    private fun row(row: ResultRow) = Row(
        row[BatchSets.id],
        row[BatchSets.name],
        row[BatchSets.icon],
        row[BatchSets.resources],
        SetLimit(
            row[BatchSets.limitUses],
            LimitReset.valueOf(row[BatchSets.limitReset]),
            row[BatchSets.limitEvery],
            row[BatchSets.limitFrom],
            row[BatchSets.limitTo],
        ),
    )

    private fun setOf(id: Long): BatchSet? =
        toSets(BatchSets.selectAll().where { BatchSets.id eq id }.map(::row)).singleOrNull()

    private fun toSets(rows: List<Row>): List<BatchSet> {
        val paths = rows.mapNotNull { spritePath(it.icon) }
        val iconIds = SetIcons.select(SetIcons.id, SetIcons.path)
            .where { SetIcons.path inList paths }
            .associate { it[SetIcons.path] to it[SetIcons.id] }
        return rows.map {
            val iconId = spritePath(it.icon)?.let(iconIds::get)
            BatchSet(it.id, it.name, it.icon, iconId, decodeResources(it.resources), it.limit)
        }
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
