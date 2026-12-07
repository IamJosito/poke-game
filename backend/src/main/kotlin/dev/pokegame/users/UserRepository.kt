package dev.pokegame.users

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.lowerCase
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import java.time.Instant

data class User(
    val id: Long,
    val username: String,
    val passwordHash: String,
    val createdAt: Instant,
    /** Null until the user chooses one */
    val trainerSprite: String?,
    val cardStyle: String?,
    /** Null until the user chooses one, and then the app is shown in English */
    val language: String? = null,
)

class UserRepository(private val database: Database) {
    /** Returns null when the username or the email is already taken. */
    suspend fun create(username: String, emailHash: String, passwordHash: String): User? = query {
        val created = Users.insertIgnore {
            it[Users.username] = username
            it[Users.emailHash] = emailHash
            it[Users.passwordHash] = passwordHash
        }.insertedCount > 0

        if (created) find(username) else null
    }

    /** Usernames are matched regardless of case. */
    suspend fun findByUsername(username: String): User? = query { find(username) }

    suspend fun findById(id: Long): User? = query { findNow(id) }

    suspend fun emailInUse(emailHash: String): Boolean = query {
        Users.select(Users.id).where { Users.emailHash eq emailHash }.any()
    }

    /** Changes only what is given, and returns the user as it ends up. */
    suspend fun updateAppearance(
        id: Long,
        trainerSprite: String?,
        cardStyle: String?,
        language: String? = null,
    ): User? = query {
        Users.update({ Users.id eq id }) { row ->
            trainerSprite?.let { row[Users.trainerSprite] = it }
            cardStyle?.let { row[Users.cardStyle] = it }
            language?.let { row[Users.language] = it }
        }
        findNow(id)
    }

    private fun findNow(id: Long): User? = Users.selectAll().where { Users.id eq id }.singleOrNull()?.toUser()

    private fun find(username: String): User? = Users
        .selectAll()
        .where { Users.username.lowerCase() eq username.lowercase() }
        .singleOrNull()
        ?.toUser()

    private fun ResultRow.toUser() = User(
        id = this[Users.id],
        username = this[Users.username],
        passwordHash = this[Users.passwordHash],
        createdAt = this[Users.createdAt],
        trainerSprite = this[Users.trainerSprite],
        cardStyle = this[Users.cardStyle],
        language = this[Users.language],
    )

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
