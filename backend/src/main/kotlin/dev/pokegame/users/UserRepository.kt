package dev.pokegame.users

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.lowerCase
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction

data class User(val id: Long, val username: String, val passwordHash: String)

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

    suspend fun findById(id: Long): User? = query {
        Users.selectAll().where { Users.id eq id }.singleOrNull()?.toUser()
    }

    private fun find(username: String): User? = Users
        .selectAll()
        .where { Users.username.lowerCase() eq username.lowercase() }
        .singleOrNull()
        ?.toUser()

    private fun ResultRow.toUser() = User(this[Users.id], this[Users.username], this[Users.passwordHash])

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
