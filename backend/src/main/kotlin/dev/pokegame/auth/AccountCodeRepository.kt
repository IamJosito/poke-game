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
import org.jetbrains.exposed.v1.core.plus
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import java.time.Instant

private object AccountCodes : Table("account_codes") {
    val id = long("id").autoIncrement()
    val tokenHash = varchar("token_hash", 64)
    val userId = long("user_id").nullable()
    val operation = varchar("operation", 32)
    val step = varchar("step", 32)
    val emailHash = varchar("email_hash", 64)
    val language = varchar("language", 8)
    val codeHash = varchar("code_hash", 64).nullable()
    val expiresAt = registerColumn("expires_at", InstantColumnType())
    val attempts = integer("attempts").default(0)
}

/** What a code is for. Codes of one operation are never accepted by another. */
enum class AccountOperation(val id: String) {
    RESET_PASSWORD("reset_password"),
    CHANGE_EMAIL("change_email"),
}

/**
 * Where an operation stands. Each code is accepted only at its own step, so no step can be
 * skipped by calling the next endpoint directly.
 */
enum class AccountStep(val id: String) {
    /** Recovering: the code sent to the account's email is awaited */
    CODE("code"),

    /** Recovering: the code was right, the new password is awaited */
    VERIFIED("verified"),

    /** Changing the email: the code sent to the current address is awaited */
    CURRENT_CODE("current_code"),

    /** Changing the email: the current address is proven, the new one is awaited */
    NEW_EMAIL("new_email"),

    /** Changing the email: the code sent to the new address is awaited */
    NEW_CODE("new_code"),
    ;

    companion object {
        fun of(id: String): AccountStep = entries.first { it.id == id }
    }
}

/** An operation going through its steps. A null [userId] means its email has no account. */
class AccountCode(
    val id: Long,
    val userId: Long?,
    val step: AccountStep,
    val emailHash: String,
    val language: String,
    val codeHash: String?,
    val attempts: Int,
)

class AccountCodeRepository(private val database: Database) {
    /**
     * Starts an operation, ending any earlier one of the same kind for the same user, or for the
     * same email when nobody has it: a new code always cancels the previous one.
     */
    suspend fun start(
        tokenHash: String,
        operation: AccountOperation,
        userId: Long?,
        step: AccountStep,
        emailHash: String,
        language: String,
        codeHash: String?,
        expiresAt: Instant,
        now: Instant,
    ) {
        query {
            // Housekeeping: expired operations can no longer go on
            AccountCodes.deleteWhere { AccountCodes.expiresAt lessEq now }
            AccountCodes.deleteWhere {
                val owner = if (userId == null) AccountCodes.emailHash eq emailHash else AccountCodes.userId eq userId
                (AccountCodes.operation eq operation.id) and owner
            }
            AccountCodes.insert {
                it[AccountCodes.tokenHash] = tokenHash
                it[AccountCodes.userId] = userId
                it[AccountCodes.operation] = operation.id
                it[AccountCodes.step] = step.id
                it[AccountCodes.emailHash] = emailHash
                it[AccountCodes.language] = language
                it[AccountCodes.codeHash] = codeHash
                it[AccountCodes.expiresAt] = expiresAt
            }
        }
    }

    /** The unexpired [operation] of [tokenHash]; the token of another operation finds nothing. */
    suspend fun find(tokenHash: String, operation: AccountOperation, now: Instant): AccountCode? = query {
        AccountCodes
            .selectAll()
            .where {
                (AccountCodes.tokenHash eq tokenHash) and
                    (AccountCodes.operation eq operation.id) and
                    (AccountCodes.expiresAt greater now)
            }
            .singleOrNull()
            ?.toAccountCode()
    }

    suspend fun countAttempt(id: Long) {
        query {
            AccountCodes.update({ AccountCodes.id eq id }) { it[attempts] = attempts + 1 }
        }
    }

    /**
     * Moves the operation to [step], with a new code (or none), a new expiry and every attempt
     * back. [emailHash] changes when the next code goes to another address.
     */
    suspend fun moveTo(id: Long, step: AccountStep, codeHash: String?, expiresAt: Instant, emailHash: String? = null) {
        query {
            AccountCodes.update({ AccountCodes.id eq id }) {
                it[AccountCodes.step] = step.id
                it[AccountCodes.codeHash] = codeHash
                it[AccountCodes.expiresAt] = expiresAt
                it[attempts] = 0
                emailHash?.let { hash -> it[AccountCodes.emailHash] = hash }
            }
        }
    }

    suspend fun delete(id: Long) {
        query { AccountCodes.deleteWhere { AccountCodes.id eq id } }
    }

    private fun ResultRow.toAccountCode() = AccountCode(
        id = this[AccountCodes.id],
        userId = this[AccountCodes.userId],
        step = AccountStep.of(this[AccountCodes.step]),
        emailHash = this[AccountCodes.emailHash],
        language = this[AccountCodes.language],
        codeHash = this[AccountCodes.codeHash],
        attempts = this[AccountCodes.attempts],
    )

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
