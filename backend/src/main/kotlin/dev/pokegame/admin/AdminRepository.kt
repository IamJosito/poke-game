package dev.pokegame.admin

import dev.pokegame.users.Role
import dev.pokegame.users.Users
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import org.jetbrains.exposed.v1.core.LikePattern
import org.jetbrains.exposed.v1.core.Expression
import org.jetbrains.exposed.v1.core.Op
import org.jetbrains.exposed.v1.core.QueryBuilder
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.like
import org.jetbrains.exposed.v1.core.lowerCase
import org.jetbrains.exposed.v1.core.neq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update

@Serializable
data class AdminUser(val id: Long, val username: String, val role: String)

data class UserPage(val users: List<AdminUser>, val total: Long)

enum class RoleChange { CHANGED, NOT_FOUND, TARGET_IS_ADMIN }

class AdminRepository(private val database: Database) {
    /**
     * The accounts whose username contains [search], regardless of case, sorted by username with
     * the account of [selfId] first, so admins always find their own.
     */
    suspend fun users(selfId: Long, search: String, offset: Long, limit: Int): UserPage = query {
        val matches = if (search.isEmpty()) {
            Op.TRUE
        } else {
            Users.username.lowerCase() like LikePattern("%${escapeLike(search.lowercase())}%", '\\')
        }
        val total = Users.select(Users.id).where { matches }.count()
        val users = Users
            .select(Users.id, Users.username, Users.role)
            .where { matches }
            // false sorts before true, so the own account comes first
            .orderBy(Users.id neq selfId to SortOrder.ASC, UsernameInCodeOrder to SortOrder.ASC)
            .limit(limit)
            .offset(offset)
            .map { AdminUser(it[Users.id], it[Users.username], Role.of(it[Users.role]).name) }
        UserPage(users, total)
    }

    /** Switches an account between USER and TESTER; an ADMIN is only changed from the database. */
    suspend fun changeRole(targetId: Long, role: Role): RoleChange = query {
        require(role != Role.ADMIN) { "ADMIN is only given from the database" }
        val current = Users.select(Users.role).where { Users.id eq targetId }.forUpdate().singleOrNull()
        when {
            current == null -> RoleChange.NOT_FOUND
            Role.of(current[Users.role]) == Role.ADMIN -> RoleChange.TARGET_IS_ADMIN
            else -> {
                Users.update({ Users.id eq targetId }) { it[Users.role] = role.name }
                RoleChange.CHANGED
            }
        }
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}

/** So `_` and `%` in a search are matched as themselves. */
private fun escapeLike(text: String) = text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")

/**
 * Lowercase username with byte-order collation, so the list is sorted the same on every server
 * (the default collation depends on the server's locale, e.g. whether `_` goes before `1`).
 */
private object UsernameInCodeOrder : Expression<String>() {
    override fun toQueryBuilder(queryBuilder: QueryBuilder) {
        queryBuilder.append("LOWER(users.username) COLLATE \"C\"")
    }
}
