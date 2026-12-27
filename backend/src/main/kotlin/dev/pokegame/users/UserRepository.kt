package dev.pokegame.users

import dev.pokegame.gyms.GymDifficulty
import dev.pokegame.gyms.HallOfFameResponse
import dev.pokegame.gyms.hallOfFameOf
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.neq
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
    /** Null until the user chooses one, and then the app wears Kanto */
    val theme: String? = null,
    val role: Role = Role.USER,
    /** Only applied while the account is ADMIN */
    val alwaysShiny: Boolean = false,
    /** Null until the user chooses one, and then the app sounds as Aventura */
    val soundStyle: String? = null,
    /** Whether their friends are told when they were last connected */
    val showLastSeen: Boolean = true,
    /** Null until they beat the Champion */
    val hallOfFame: HallOfFameResponse? = null,
    /** The same in the hard mode */
    val hardHallOfFame: HallOfFameResponse? = null,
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

    suspend fun findByEmailHash(emailHash: String): User? = query {
        Users.selectAll().where { Users.emailHash eq emailHash }.singleOrNull()?.toUser()
    }

    suspend fun updatePassword(id: Long, passwordHash: String) {
        query { Users.update({ Users.id eq id }) { it[Users.passwordHash] = passwordHash } }
    }

    /** False when another account took [emailHash] in the meantime: the column is unique. */
    suspend fun updateEmailHash(id: Long, emailHash: String): Boolean = query {
        val taken = Users.select(Users.id).where { (Users.emailHash eq emailHash) and (Users.id neq id) }.any()
        if (!taken) Users.update({ Users.id eq id }) { it[Users.emailHash] = emailHash }
        !taken
    }

    /** Changes only what is given, and returns the user as it ends up. */
    suspend fun updateAppearance(
        id: Long,
        trainerSprite: String?,
        cardStyle: String?,
        language: String? = null,
        theme: String? = null,
        soundStyle: String? = null,
        showLastSeen: Boolean? = null,
    ): User? = query {
        Users.update({ Users.id eq id }) { row ->
            trainerSprite?.let { row[Users.trainerSprite] = it }
            cardStyle?.let { row[Users.cardStyle] = it }
            language?.let { row[Users.language] = it }
            theme?.let { row[Users.theme] = it }
            soundStyle?.let { row[Users.soundStyle] = it }
            showLastSeen?.let { row[Users.showLastSeen] = it }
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
        theme = this[Users.theme],
        soundStyle = this[Users.soundStyle],
        role = Role.of(this[Users.role]),
        alwaysShiny = this[Users.alwaysShiny],
        showLastSeen = this[Users.showLastSeen],
        hallOfFame = hallOfFameOf(this[Users.id], GymDifficulty.NORMAL),
        hardHallOfFame = hallOfFameOf(this[Users.id], GymDifficulty.HARD),
    )

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
