package dev.pokegame.notices

import dev.pokegame.database.InstantColumnType
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.isNull
import org.jetbrains.exposed.v1.core.neq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import java.time.Clock
import java.time.Instant

/**
 * What a notice tells: something an admin gave, that the account was reset, or what a friend
 * answered to a trade or a gift.
 */
enum class NoticeKind { GIFT, RESET, TRADE_ACCEPTED, TRADE_REJECTED, GIFT_ACCEPTED, GIFT_REJECTED }

private object UserNotices : Table("user_notices") {
    val id = long("id").autoIncrement()
    val userId = long("user_id")
    val kind = varchar("kind", 16)
    val details = text("details")
    val createdAt = registerColumn("created_at", InstantColumnType())
    val readAt = registerColumn("read_at", InstantColumnType()).nullable()

    override val primaryKey = PrimaryKey(id)
}

/**
 * Records that [userId] was given something, described by [details] (such as
 * `{"itemId":"master-ball","quantity":3}`). Inside the transaction of the gift only.
 */
fun addGiftNotice(userId: Long, details: JsonObject, at: Instant) {
    insertNotice(userId, NoticeKind.GIFT, details, at)
}

/**
 * Records what a friend answered to [userId]: [details] says who they are and which Pokémon it is
 * about. Inside the transaction of the answer only.
 */
fun addAnswerNotice(userId: Long, kind: NoticeKind, details: JsonObject, at: Instant) {
    insertNotice(userId, kind, details, at)
}

/**
 * Records that [userId] was reset, discarding the gifts and answers not read yet: what they tell
 * about is gone with the reset.
 * Inside the transaction of the reset only.
 */
fun addResetNotice(userId: Long, at: Instant) {
    UserNotices.update({
        (UserNotices.userId eq userId) and (UserNotices.kind neq NoticeKind.RESET.name) and UserNotices.readAt.isNull()
    }) { it[readAt] = at }
    insertNotice(userId, NoticeKind.RESET, JsonObject(emptyMap()), at)
}

private fun insertNotice(userId: Long, kind: NoticeKind, details: JsonObject, at: Instant) {
    UserNotices.insert {
        it[UserNotices.userId] = userId
        it[UserNotices.kind] = kind.name
        it[UserNotices.details] = details.toString()
        it[createdAt] = at
    }
}

/** The notices of each user. [clock] dates when they are read. */
class NoticeRepository(private val database: Database, private val clock: Clock = Clock.systemUTC()) {
    /** The unread notices of [userId], oldest first, each with id, createdAt, kind and its details. */
    suspend fun unread(userId: Long): List<JsonObject> = query {
        UserNotices
            .select(UserNotices.id, UserNotices.kind, UserNotices.details, UserNotices.createdAt)
            .where { (UserNotices.userId eq userId) and UserNotices.readAt.isNull() }
            .orderBy(UserNotices.createdAt to SortOrder.ASC, UserNotices.id to SortOrder.ASC)
            .map { row ->
                buildJsonObject {
                    put("id", row[UserNotices.id])
                    put("createdAt", row[UserNotices.createdAt].toString())
                    put("kind", row[UserNotices.kind])
                    Json.parseToJsonElement(row[UserNotices.details]).jsonObject.forEach { (key, value) -> put(key, value) }
                }
            }
    }

    /** Marks as read the notices of [ids] that belong to [userId]; the rest are ignored. */
    suspend fun markRead(userId: Long, ids: Collection<Long>) {
        if (ids.isEmpty()) return
        query {
            UserNotices.update({
                (UserNotices.userId eq userId) and (UserNotices.id inList ids) and UserNotices.readAt.isNull()
            }) { it[readAt] = clock.instant() }
        }
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
