package dev.pokegame.friends

import dev.pokegame.users.Users
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.vendors.ForUpdateOption
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update

/** How many groups a user can make, without counting «General». */
const val MAX_FRIEND_GROUPS = 10

/** How long the name of a group can be. */
const val MAX_GROUP_NAME = 20

/** Where the friends without a group are. It is not saved, so nobody can take its name. */
private const val GENERAL = "General"

private object FriendGroups : Table("friend_groups") {
    val id = long("id").autoIncrement()
    val userId = long("user_id")
    val name = varchar("name", MAX_GROUP_NAME)

    override val primaryKey = PrimaryKey(id)
}

/** A group that a user made for their friends. Nobody else sees it. */
data class FriendGroup(val id: Long, val name: String)

sealed interface SaveGroupResult {
    data class Saved(val group: FriendGroup) : SaveGroupResult
    data object NotFound : SaveGroupResult
    data object NameTaken : SaveGroupResult
    data object Full : SaveGroupResult
}

enum class MoveResult { MOVED, NOT_FRIENDS, NO_GROUP }

/** The groups of friends. Every call only sees and changes those of its user. */
class FriendGroupRepository(private val database: Database) {
    /** The groups of [userId], the oldest first. */
    suspend fun groups(userId: Long): List<FriendGroup> = query { groupsOf(userId) }

    /** The group [userId] has each friend in; those in «General» are not there. */
    suspend fun groupOfFriends(userId: Long): Map<Long, Long> = query {
        Friendships
            .select(Friendships.friendId, Friendships.groupId)
            .where { Friendships.userId eq userId }
            .mapNotNull { row -> row[Friendships.groupId]?.let { row[Friendships.friendId] to it } }
            .toMap()
    }

    suspend fun create(userId: Long, name: String): SaveGroupResult = query {
        lock(userId)
        val groups = groupsOf(userId)
        when {
            isTaken(name, groups) -> SaveGroupResult.NameTaken
            groups.size >= MAX_FRIEND_GROUPS -> SaveGroupResult.Full
            else -> {
                val id = FriendGroups.insert {
                    it[FriendGroups.userId] = userId
                    it[FriendGroups.name] = name
                }[FriendGroups.id]
                SaveGroupResult.Saved(FriendGroup(id, name))
            }
        }
    }

    suspend fun rename(userId: Long, groupId: Long, name: String): SaveGroupResult = query {
        lock(userId)
        val (own, others) = groupsOf(userId).partition { it.id == groupId }
        when {
            own.isEmpty() -> SaveGroupResult.NotFound
            isTaken(name, others) -> SaveGroupResult.NameTaken
            else -> {
                FriendGroups.update({ FriendGroups.id eq groupId }) { it[FriendGroups.name] = name }
                SaveGroupResult.Saved(FriendGroup(groupId, name))
            }
        }
    }

    /** Its friends go to «General». False when [userId] has no such group. */
    suspend fun delete(userId: Long, groupId: Long): Boolean = query {
        lock(userId)
        FriendGroups.deleteWhere { (FriendGroups.id eq groupId) and (FriendGroups.userId eq userId) } > 0
    }

    /** Puts [friendId] in a group of [userId], or in «General» when [groupId] is null. */
    suspend fun move(userId: Long, friendId: Long, groupId: Long?): MoveResult = query {
        lock(userId)
        if (groupId != null && groupsOf(userId).none { it.id == groupId }) return@query MoveResult.NO_GROUP
        val moved = Friendships.update({
            (Friendships.userId eq userId) and (Friendships.friendId eq friendId)
        }) { it[Friendships.groupId] = groupId }
        if (moved > 0) MoveResult.MOVED else MoveResult.NOT_FRIENDS
    }

    private fun groupsOf(userId: Long): List<FriendGroup> = FriendGroups
        .select(FriendGroups.id, FriendGroups.name)
        .where { FriendGroups.userId eq userId }
        .orderBy(FriendGroups.id, SortOrder.ASC)
        .map { FriendGroup(it[FriendGroups.id], it[FriendGroups.name]) }

    private fun isTaken(name: String, groups: List<FriendGroup>): Boolean =
        name.equals(GENERAL, ignoreCase = true) || groups.any { it.name.equals(name, ignoreCase = true) }

    /** One change of the groups of a user at a time, so two at once cannot pass the limit. */
    private fun lock(userId: Long) {
        Users
            .select(Users.id)
            .where { Users.id eq userId }
            .forUpdate(ForUpdateOption.PostgreSQL.ForNoKeyUpdate())
            .toList()
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
