package dev.pokegame.friends

import dev.pokegame.captures.latestSpeciesOf
import dev.pokegame.captures.speciesCountOf
import dev.pokegame.database.InstantColumnType
import dev.pokegame.gyms.GymDifficulty
import dev.pokegame.gyms.HallOfFameResponse
import dev.pokegame.gyms.beatenLeaders
import dev.pokegame.gyms.hallOfFameOf
import dev.pokegame.reputation.ReputationState
import dev.pokegame.reputation.levelsOf
import dev.pokegame.reputation.reputationOf
import dev.pokegame.users.Users
import java.time.Clock
import java.time.Instant
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.lowerCase
import org.jetbrains.exposed.v1.core.or
import org.jetbrains.exposed.v1.core.vendors.ForUpdateOption
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.batchInsert
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update

/** How many friends a user can have. */
const val MAX_FRIENDS = 50

private object FriendRequests : Table("friend_requests") {
    val id = long("id").autoIncrement()
    val senderId = long("sender_id")
    val receiverId = long("receiver_id")
    val createdAt = registerColumn("created_at", InstantColumnType())

    override val primaryKey = PrimaryKey(id)
}

internal object Friendships : Table("friendships") {
    val userId = long("user_id")
    val friendId = long("friend_id")
    val createdAt = registerColumn("created_at", InstantColumnType())

    /** Where [userId] has them, of their own groups; null for «General» */
    val groupId = long("group_id").nullable()

    override val primaryKey = PrimaryKey(userId, friendId)
}

/** Someone as the friends panel shows them. */
data class Friend(val id: Long, val username: String, val trainerSprite: String?, val level: Int)

/** A request received and who sent it. */
data class FriendRequest(val id: Long, val from: Friend, val createdAt: Instant)

/** What the trainer card of a friend shows, and nothing else of the account: not their money either. */
data class FriendCard(
    val id: Long,
    val username: String,
    val createdAt: Instant,
    val trainerSprite: String?,
    val cardStyle: String?,
    val caught: Int,
    /** The species caught most recently, the latest first */
    val team: List<Int>,
    /** The ids of the gym leaders they have beaten, which give their medals */
    val beatenLeaders: Set<String>,
    val beatenHardLeaders: Set<String>,
    val reputation: ReputationState,
    val hallOfFame: HallOfFameResponse?,
    val hardHallOfFame: HallOfFameResponse?,
)

sealed interface AddFriendResult {
    /** The request waits for [receiver]; [isNew] is false when it was already waiting. */
    data class Requested(val receiver: Friend, val isNew: Boolean) : AddFriendResult

    /** The other one had asked first, so they are friends already. */
    data class Befriended(val friend: Friend) : AddFriendResult
    data object NotFound : AddFriendResult
    data object AlreadyFriends : AddFriendResult
    data class Full(val who: FullSide) : AddFriendResult
}

sealed interface AcceptResult {
    data class Accepted(val friend: Friend) : AcceptResult
    data object NotFound : AcceptResult
    data class Full(val who: FullSide) : AcceptResult
}

/** Who of the two has no room for another friend. */
enum class FullSide { SELF, OTHER }

/** The users of [ids], as the friends panel shows them. Inside a transaction only. */
internal fun people(ids: List<Long>): List<Friend> {
    if (ids.isEmpty()) return emptyList()
    val levels = levelsOf(ids)
    return Users
        .select(Users.id, Users.username, Users.trainerSprite)
        .where { Users.id inList ids }
        .map { Friend(it[Users.id], it[Users.username], it[Users.trainerSprite], levels[it[Users.id]] ?: 1) }
}

/** Inside a transaction only. */
internal fun areFriends(userId: Long, otherId: Long): Boolean = Friendships
    .select(Friendships.userId)
    .where { (Friendships.userId eq userId) and (Friendships.friendId eq otherId) }
    .any()

/**
 * Holds both users until the transaction ends, always in the same order, so two changes at once
 * can neither pass the limit nor wait for each other forever. It does not stop the foreign keys
 * of other tables.
 */
internal fun lockUsers(userId: Long, otherId: Long) {
    Users
        .select(Users.id)
        .where { Users.id inList listOf(userId, otherId) }
        .orderBy(Users.id, SortOrder.ASC)
        .forUpdate(ForUpdateOption.PostgreSQL.ForNoKeyUpdate())
        .toList()
}

/** The friendships and the friend requests. [clock] dates them. */
class FriendRepository(private val database: Database, private val clock: Clock = Clock.systemUTC()) {
    /** The friends of [userId], by name. */
    suspend fun friends(userId: Long): List<Friend> = query {
        people(friendIdsOf(userId)).sortedBy { it.username.lowercase() }
    }

    /** [friendId] as [userId] sees them, or null when they are not friends. */
    suspend fun friend(userId: Long, friendId: Long): Friend? = query {
        if (areFriends(userId, friendId)) person(friendId) else null
    }

    /** When each friend of [userId] was last connected: only of those who show it and have been. */
    suspend fun lastSeen(userId: Long): Map<Long, Instant> = query {
        Users
            .select(Users.id, Users.lastSeenAt)
            .where { (Users.id inList friendIdsOf(userId)) and (Users.showLastSeen eq true) }
            .mapNotNull { row -> row[Users.lastSeenAt]?.let { row[Users.id] to it } }
            .toMap()
    }

    /** [userId] has just gone offline. */
    suspend fun saw(userId: Long) {
        query { Users.update({ Users.id eq userId }) { it[lastSeenAt] = clock.instant() } }
    }

    suspend fun friendIds(userId: Long): List<Long> = query { friendIdsOf(userId) }

    /** The requests [userId] has to answer, the oldest first. */
    suspend fun requests(userId: Long): List<FriendRequest> = query {
        val rows = FriendRequests
            .select(FriendRequests.id, FriendRequests.senderId, FriendRequests.createdAt)
            .where { FriendRequests.receiverId eq userId }
            .orderBy(FriendRequests.createdAt to SortOrder.ASC, FriendRequests.id to SortOrder.ASC)
            .toList()
        val senders = people(rows.map { it[FriendRequests.senderId] }).associateBy { it.id }
        rows.map {
            val sender = senders.getValue(it[FriendRequests.senderId])
            FriendRequest(it[FriendRequests.id], sender, it[FriendRequests.createdAt])
        }
    }

    /** Asks the user called [username], regardless of case, to be a friend of [userId]. */
    suspend fun add(userId: Long, username: String): AddFriendResult = query {
        val otherId = Users
            .select(Users.id)
            .where { Users.username.lowerCase() eq username.lowercase() }
            .singleOrNull()
            ?.get(Users.id)
        // Oneself is answered like someone who does not exist
        if (otherId == null || otherId == userId) return@query AddFriendResult.NotFound

        lockUsers(userId, otherId)
        if (areFriends(userId, otherId)) return@query AddFriendResult.AlreadyFriends
        val theirs = findRequest(sender = otherId, receiver = userId)
        if (theirs != null) {
            val full = fullSide(userId, otherId)
            if (full != null) return@query AddFriendResult.Full(full)
            befriend(userId, otherId)
            return@query AddFriendResult.Befriended(person(otherId))
        }
        if (countOf(userId) >= MAX_FRIENDS) return@query AddFriendResult.Full(FullSide.SELF)
        val isNew = findRequest(sender = userId, receiver = otherId) == null
        if (isNew) {
            FriendRequests.insert {
                it[senderId] = userId
                it[receiverId] = otherId
                it[createdAt] = clock.instant()
            }
        }
        AddFriendResult.Requested(person(otherId), isNew)
    }

    /** Accepts a request [userId] received. When someone has no room it stays waiting. */
    suspend fun accept(userId: Long, requestId: Long): AcceptResult = query {
        val senderId = senderOf(userId, requestId) ?: return@query AcceptResult.NotFound
        lockUsers(userId, senderId)
        // Read again: it may have been answered while waiting for the lock
        if (senderOf(userId, requestId) == null) return@query AcceptResult.NotFound
        val full = fullSide(userId, senderId)
        if (full != null) return@query AcceptResult.Full(full)
        befriend(userId, senderId)
        AcceptResult.Accepted(person(senderId))
    }

    /** False when [userId] received no such request. */
    suspend fun reject(userId: Long, requestId: Long): Boolean = query {
        FriendRequests.deleteWhere { (id eq requestId) and (receiverId eq userId) } > 0
    }

    /** Ends the friendship for both and cancels what waited between them. False when they were not friends. */
    suspend fun remove(userId: Long, friendId: Long): Boolean = query {
        lockUsers(userId, friendId)
        cancelOffersBetween(userId, friendId)
        Friendships.deleteWhere {
            ((Friendships.userId eq userId) and (Friendships.friendId eq friendId)) or
                ((Friendships.userId eq friendId) and (Friendships.friendId eq userId))
        } > 0
    }

    /** The trainer card of [friendId], or null when they are not a friend of [userId]. */
    suspend fun card(userId: Long, friendId: Long): FriendCard? = query {
        if (!areFriends(userId, friendId)) return@query null
        Users
            .select(Users.username, Users.createdAt, Users.trainerSprite, Users.cardStyle)
            .where { Users.id eq friendId }
            .single()
            .let {
                FriendCard(
                    id = friendId,
                    username = it[Users.username],
                    createdAt = it[Users.createdAt],
                    trainerSprite = it[Users.trainerSprite],
                    cardStyle = it[Users.cardStyle],
                    caught = speciesCountOf(friendId),
                    team = latestSpeciesOf(friendId, CARD_TEAM),
                    beatenLeaders = beatenLeaders(friendId, GymDifficulty.NORMAL),
                    beatenHardLeaders = beatenLeaders(friendId, GymDifficulty.HARD),
                    reputation = reputationOf(friendId),
                    hallOfFame = hallOfFameOf(friendId, GymDifficulty.NORMAL),
                    hardHallOfFame = hallOfFameOf(friendId, GymDifficulty.HARD),
                )
            }
    }

    private fun friendIdsOf(userId: Long): List<Long> = Friendships
        .select(Friendships.friendId)
        .where { Friendships.userId eq userId }
        .map { it[Friendships.friendId] }

    private fun person(id: Long): Friend = people(listOf(id)).single()

    private fun countOf(userId: Long): Long =
        Friendships.select(Friendships.friendId).where { Friendships.userId eq userId }.count()

    private fun fullSide(userId: Long, otherId: Long): FullSide? = when {
        countOf(userId) >= MAX_FRIENDS -> FullSide.SELF
        countOf(otherId) >= MAX_FRIENDS -> FullSide.OTHER
        else -> null
    }

    private fun findRequest(sender: Long, receiver: Long): Long? = FriendRequests
        .select(FriendRequests.id)
        .where { (FriendRequests.senderId eq sender) and (FriendRequests.receiverId eq receiver) }
        .singleOrNull()
        ?.get(FriendRequests.id)

    private fun senderOf(receiver: Long, requestId: Long): Long? = FriendRequests
        .select(FriendRequests.senderId)
        .where { (FriendRequests.id eq requestId) and (FriendRequests.receiverId eq receiver) }
        .singleOrNull()
        ?.get(FriendRequests.senderId)

    /** Writes both sides and drops the requests between them, whoever sent them. */
    private fun befriend(userId: Long, otherId: Long) {
        FriendRequests.deleteWhere {
            ((senderId eq userId) and (receiverId eq otherId)) or ((senderId eq otherId) and (receiverId eq userId))
        }
        val now = clock.instant()
        Friendships.batchInsert(listOf(userId to otherId, otherId to userId)) { (from, to) ->
            this[Friendships.userId] = from
            this[Friendships.friendId] = to
            this[Friendships.createdAt] = now
        }
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }

    private companion object {
        /** How many Pokémon the trainer card has room for */
        const val CARD_TEAM = 6
    }
}
