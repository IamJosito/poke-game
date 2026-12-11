package dev.pokegame.auth

import dev.pokegame.database.InstantColumnType
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greater
import org.jetbrains.exposed.v1.core.lessEq
import org.jetbrains.exposed.v1.core.lowerCase
import org.jetbrains.exposed.v1.core.neq
import org.jetbrains.exposed.v1.core.or
import org.jetbrains.exposed.v1.core.plus
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import java.time.Instant

private object PendingRegistrations : Table("pending_registrations") {
    val id = long("id").autoIncrement()
    val tokenHash = varchar("token_hash", 64)
    val username = varchar("username", 30)
    val emailHash = varchar("email_hash", 64)
    val passwordHash = varchar("password_hash", 100)
    val language = varchar("language", 8)
    val codeHash = varchar("code_hash", 64).nullable()
    val expiresAt = registerColumn("expires_at", InstantColumnType())
    val attempts = integer("attempts").default(0)
}

/** A registration waiting for its code. A null [codeHash] means its email already has an account. */
class PendingRegistration(
    val id: Long,
    val username: String,
    val emailHash: String,
    val passwordHash: String,
    val language: String,
    val codeHash: String?,
    val expiresAt: Instant,
    val attempts: Int,
)

class PendingRegistrationRepository(private val database: Database) {
    /** Registrations whose code expired free their username. */
    suspend fun deleteExpired(now: Instant) {
        query { PendingRegistrations.deleteWhere { expiresAt lessEq now } }
    }

    /** Whether someone with another email is still registering [username]. */
    suspend fun isReserved(username: String, emailHash: String, now: Instant): Boolean = query {
        PendingRegistrations
            .selectAll()
            .where {
                (PendingRegistrations.username.lowerCase() eq username.lowercase()) and
                    (PendingRegistrations.emailHash neq emailHash) and
                    (PendingRegistrations.expiresAt greater now)
            }
            .any()
    }

    /** Stores a registration in place of any earlier one for the same email. */
    suspend fun replace(
        tokenHash: String,
        username: String,
        emailHash: String,
        passwordHash: String,
        language: String,
        codeHash: String?,
        expiresAt: Instant,
    ) {
        query {
            PendingRegistrations.deleteWhere {
                (PendingRegistrations.emailHash eq emailHash) or
                    (PendingRegistrations.username.lowerCase() eq username.lowercase())
            }
            PendingRegistrations.insert {
                it[PendingRegistrations.tokenHash] = tokenHash
                it[PendingRegistrations.username] = username
                it[PendingRegistrations.emailHash] = emailHash
                it[PendingRegistrations.passwordHash] = passwordHash
                it[PendingRegistrations.language] = language
                it[PendingRegistrations.codeHash] = codeHash
                it[PendingRegistrations.expiresAt] = expiresAt
            }
        }
    }

    /** The registration of [tokenHash] while its code has not expired. */
    suspend fun find(tokenHash: String, now: Instant): PendingRegistration? = query {
        PendingRegistrations
            .selectAll()
            .where { (PendingRegistrations.tokenHash eq tokenHash) and (PendingRegistrations.expiresAt greater now) }
            .singleOrNull()
            ?.toPending()
    }

    suspend fun countAttempt(id: Long) {
        query {
            PendingRegistrations.update({ PendingRegistrations.id eq id }) {
                it[attempts] = attempts + 1
            }
        }
    }

    /** A new code replaces the previous one, with a new expiry and every attempt back. */
    suspend fun renewCode(id: Long, codeHash: String?, expiresAt: Instant) {
        query {
            PendingRegistrations.update({ PendingRegistrations.id eq id }) {
                it[PendingRegistrations.codeHash] = codeHash
                it[PendingRegistrations.expiresAt] = expiresAt
                it[attempts] = 0
            }
        }
    }

    suspend fun delete(id: Long) {
        query { PendingRegistrations.deleteWhere { PendingRegistrations.id eq id } }
    }

    private fun ResultRow.toPending() = PendingRegistration(
        id = this[PendingRegistrations.id],
        username = this[PendingRegistrations.username],
        emailHash = this[PendingRegistrations.emailHash],
        passwordHash = this[PendingRegistrations.passwordHash],
        language = this[PendingRegistrations.language],
        codeHash = this[PendingRegistrations.codeHash],
        expiresAt = this[PendingRegistrations.expiresAt],
        attempts = this[PendingRegistrations.attempts],
    )

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
