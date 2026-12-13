package dev.pokegame.admin

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update

private object BatchSets : Table("batch_sets") {
    val id = long("id").autoIncrement()
    val name = varchar("name", 40)
    val icon = varchar("icon", 208)
    val resources = text("resources")

    override val primaryKey = PrimaryKey(id)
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
)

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

/** The saved batches, the copies of their icons and the starting batch. */
class BatchSetRepository(private val database: Database) {
    /** Every set, the oldest first. */
    suspend fun sets(): List<BatchSet> = query {
        toSets(BatchSets.selectAll().orderBy(BatchSets.id to SortOrder.ASC).map(::row))
    }

    suspend fun find(id: Long): BatchSet? = query { setOf(id) }

    suspend fun create(name: String, icon: String, resources: List<BatchResource>): BatchSet = query {
        val id = BatchSets.insert {
            it[BatchSets.name] = name
            it[BatchSets.icon] = icon
            it[BatchSets.resources] = encodeResources(resources)
        }[BatchSets.id]
        checkNotNull(setOf(id))
    }

    /** The set after the change, or null when there is none with that [id]. */
    suspend fun update(id: Long, name: String, icon: String, resources: List<BatchResource>): BatchSet? = query {
        BatchSets.update({ BatchSets.id eq id }) {
            it[BatchSets.name] = name
            it[BatchSets.icon] = icon
            it[BatchSets.resources] = encodeResources(resources)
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

    private class Row(val id: Long, val name: String, val icon: String, val resources: String)

    private fun row(row: org.jetbrains.exposed.v1.core.ResultRow) =
        Row(row[BatchSets.id], row[BatchSets.name], row[BatchSets.icon], row[BatchSets.resources])

    private fun setOf(id: Long): BatchSet? =
        toSets(BatchSets.selectAll().where { BatchSets.id eq id }.map(::row)).singleOrNull()

    private fun toSets(rows: List<Row>): List<BatchSet> {
        val paths = rows.mapNotNull { spritePath(it.icon) }
        val iconIds = SetIcons.select(SetIcons.id, SetIcons.path)
            .where { SetIcons.path inList paths }
            .associate { it[SetIcons.path] to it[SetIcons.id] }
        return rows.map {
            BatchSet(it.id, it.name, it.icon, spritePath(it.icon)?.let(iconIds::get), decodeResources(it.resources))
        }
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
