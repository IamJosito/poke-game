package dev.pokegame.sessions

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import dev.pokegame.database.InstantColumnType
import dev.pokegame.users.Role
import dev.pokegame.users.Users
import org.jetbrains.exposed.v1.core.Op
import org.jetbrains.exposed.v1.core.QueryBuilder
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.JoinType
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.neq
import org.jetbrains.exposed.v1.core.not
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import java.time.Instant

private object Sessions : Table("sessions") {
    val userId = long("user_id")
    val tokenHash = varchar("token_hash", 64)
    val adminConfirmedUntil = registerColumn("admin_confirmed_until", InstantColumnType()).nullable()
}

/** The expiry date is set by the database (30 days after the login, see migration V3). */
private object IsActive : Op<Boolean>() {
    override fun toQueryBuilder(queryBuilder: QueryBuilder) {
        queryBuilder.append("sessions.expires_at > now()")
    }
}

class SessionRepository(private val database: Database) {
    /** Opens a session and returns its token, which is not stored anywhere. */
    suspend fun create(userId: Long): String = query {
        // Housekeeping: the user's expired sessions are no longer needed
        Sessions.deleteWhere { (Sessions.userId eq userId) and not(IsActive) }

        val token = SessionToken.generate()
        Sessions.insert {
            it[Sessions.userId] = userId
            it[tokenHash] = SessionToken.hash(token)
        }
        token
    }

    /** The user of an open, unexpired session, or null. */
    suspend fun findUserId(token: String): Long? = query {
        Sessions
            .select(Sessions.userId)
            .where { (Sessions.tokenHash eq SessionToken.hash(token)) and IsActive }
            .singleOrNull()
            ?.get(Sessions.userId)
    }

    /**
     * The user of an open, unexpired session with their role and until when the session may use
     * the admin panel, read together so a single query decides who may do what.
     */
    suspend fun findSession(token: String): ActiveSession? = query {
        Sessions
            .join(Users, JoinType.INNER, Sessions.userId, Users.id)
            .select(Sessions.userId, Users.role, Sessions.adminConfirmedUntil)
            .where { (Sessions.tokenHash eq SessionToken.hash(token)) and IsActive }
            .singleOrNull()
            ?.let { ActiveSession(it[Sessions.userId], Role.of(it[Users.role]), it[Sessions.adminConfirmedUntil]) }
    }

    /** Lets the session of [token], and no other, use the admin panel until [until]. */
    suspend fun confirmAdmin(token: String, until: Instant) {
        query { Sessions.update({ Sessions.tokenHash eq SessionToken.hash(token) }) { it[adminConfirmedUntil] = until } }
    }

    suspend fun delete(token: String) {
        query { Sessions.deleteWhere { tokenHash eq SessionToken.hash(token) } }
    }

    /** Logs [userId] out everywhere. */
    suspend fun deleteAll(userId: Long) {
        query { Sessions.deleteWhere { Sessions.userId eq userId } }
    }

    /** Logs [userId] out of every device but the one of [keptToken]. */
    suspend fun deleteOthers(userId: Long, keptToken: String) {
        query {
            Sessions.deleteWhere { (Sessions.userId eq userId) and (tokenHash neq SessionToken.hash(keptToken)) }
        }
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}

data class ActiveSession(val userId: Long, val role: Role, val adminConfirmedUntil: Instant?)
