package dev.pokegame.friends

import dev.pokegame.captures.PokemonCopy
import dev.pokegame.captures.copiesWithIds
import dev.pokegame.captures.evolveCopy
import dev.pokegame.captures.evolvedAbility
import dev.pokegame.captures.giveCopy
import dev.pokegame.captures.leavesNone
import dev.pokegame.captures.swapCopies
import dev.pokegame.database.InstantColumnType
import dev.pokegame.notices.NoticeKind
import dev.pokegame.notices.addAnswerNotice
import dev.pokegame.pokedex.EVOLVES_BY_TRADE
import dev.pokegame.pokedex.Pokedex
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.jetbrains.exposed.v1.core.Column
import org.jetbrains.exposed.v1.core.Op
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.isNotNull
import org.jetbrains.exposed.v1.core.isNull
import org.jetbrains.exposed.v1.core.or
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import java.time.Clock
import java.time.Instant

private object FriendOffers : Table("friend_offers") {
    val id = long("id").autoIncrement()
    val senderId = long("sender_id")
    val receiverId = long("receiver_id")
    val copyId = long("copy_id")
    val wantedPokemonId = integer("wanted_pokemon_id").nullable()
    val createdAt = registerColumn("created_at", InstantColumnType())

    override val primaryKey = PrimaryKey(id)
}

/** The two things a friend can be sent. */
enum class OfferKind { TRADE, GIFT }

/**
 * A copy waiting for the answer of a friend. [friend] is the other side: who sent it in the ones
 * received and who has to answer in the ones sent. [wantedPokemonId] is null in a gift.
 */
data class FriendOffer(
    val id: Long,
    val kind: OfferKind,
    val friend: Friend,
    val copy: PokemonCopy,
    val wantedPokemonId: Int?,
    val createdAt: Instant,
)

/** The offers of a user, the oldest first. */
data class Offers(val received: List<FriendOffer>, val sent: List<FriendOffer>)

sealed interface SendResult {
    data class Sent(val offer: FriendOffer) : SendResult
    data object NotFriends : SendResult
    data object CopyNotAvailable : SendResult

    /** A gift that would leave the sender with no Pokémon. */
    data object LastPokemon : SendResult
}

/** [evolvedFrom] is the species [Accepted.copy] was until it arrived, when the trade made it evolve. */
sealed interface AcceptOfferResult {
    data class Accepted(val senderId: Long, val copy: PokemonCopy, val evolvedFrom: Int?) : AcceptOfferResult
    data object NotFound : AcceptOfferResult
    data object CopyNotAvailable : AcceptOfferResult
    data object BoxesFull : AcceptOfferResult

    /** The gift would leave its sender with no Pokémon. */
    data object LastPokemon : AcceptOfferResult
}

/** What someone got in a live trade. [evolvedFrom] is what [copy] was until it arrived, if it evolved. */
data class ReceivedCopy(val copy: PokemonCopy, val evolvedFrom: Int?)

sealed interface SwapResult {
    /** What each user received. */
    data class Swapped(val received: Map<Long, ReceivedCopy>) : SwapResult
    data object NotFriends : SwapResult

    /** The copies of [owners] cannot be sent any more. */
    data class CopyNotAvailable(val owners: Set<Long>) : SwapResult
}

/**
 * The copies of the user that cannot be used for now: they wait for the answer of a friend or fight
 * one. Inside a transaction only.
 */
fun reservedCopiesOf(userId: Long): Set<Long> = offeredCopiesOf(userId) + fightingCopiesOf(userId)

/** The copies of the user that wait for the answer of a friend. Inside a transaction only. */
fun offeredCopiesOf(userId: Long): Set<Long> = FriendOffers
    .select(FriendOffers.copyId)
    .where { FriendOffers.senderId eq userId }
    .mapTo(mutableSetOf()) { it[FriendOffers.copyId] }

/** The copies of the user given to a friend who has not answered. Inside a transaction only. */
internal fun giftedCopiesOf(userId: Long): Set<Long> = FriendOffers
    .select(FriendOffers.copyId)
    .where { (FriendOffers.senderId eq userId) and FriendOffers.wantedPokemonId.isNull() }
    .mapTo(mutableSetOf()) { it[FriendOffers.copyId] }

/** Drops what two users had sent each other. Inside a transaction that holds both only. */
internal fun cancelOffersBetween(userId: Long, otherId: Long) {
    FriendOffers.deleteWhere {
        ((senderId eq userId) and (receiverId eq otherId)) or ((senderId eq otherId) and (receiverId eq userId))
    }
}

/**
 * Drops everything the user sent and received, and answers who was at the other side. Inside a
 * transaction that holds the user only.
 */
fun cancelOffersOf(userId: Long): Set<Long> {
    val others = FriendOffers
        .select(FriendOffers.senderId, FriendOffers.receiverId)
        .where { (FriendOffers.senderId eq userId) or (FriendOffers.receiverId eq userId) }
        .mapTo(mutableSetOf()) {
            if (it[FriendOffers.senderId] == userId) it[FriendOffers.receiverId] else it[FriendOffers.senderId]
        }
    FriendOffers.deleteWhere { (senderId eq userId) or (receiverId eq userId) }
    return others
}

/** What [species] may evolve into when it is traded, whatever it holds. */
internal fun tradeEvolutionsOf(species: Int): List<Int> =
    Pokedex.evolutionsOf(species).filter { it.evolution?.trigger == EVOLVES_BY_TRADE }.map { it.id }

/**
 * Evolves a copy as a trade does, if its species does so, and answers into what; with several, any of them. What the
 * Link Cable of the shiny token shop does too. Inside a transaction only.
 */
internal fun evolveByTrade(copy: PokemonCopy): Int? {
    val to = tradeEvolutionsOf(copy.pokemonId).randomOrNull() ?: return null
    evolveCopy(copy.id, to, evolvedAbility(copy.ability, copy.pokemonId, to))
    return to
}

/**
 * The trades and gifts between friends. Every change holds the rows of both users until it ends, so
 * two of them at once never move a copy twice. [clock] dates them.
 */
class OfferRepository(private val database: Database, private val clock: Clock = Clock.systemUTC()) {
    suspend fun offers(userId: Long): Offers = query {
        val rows = FriendOffers
            .selectAll()
            .where { (FriendOffers.receiverId eq userId) or (FriendOffers.senderId eq userId) }
            .orderBy(FriendOffers.createdAt to SortOrder.ASC, FriendOffers.id to SortOrder.ASC)
            .toList()
        val (sent, received) = rows.partition { it[FriendOffers.senderId] == userId }
        Offers(received.toOffers(FriendOffers.senderId), sent.toOffers(FriendOffers.receiverId))
    }

    /** Offers that copy to [friendId] for one of [wantedPokemonId], or as a gift when it is null. */
    suspend fun send(userId: Long, friendId: Long, copyId: Long, wantedPokemonId: Int?): SendResult = query {
        lockUsers(userId, friendId)
        if (!areFriends(userId, friendId)) return@query SendResult.NotFriends
        sendableCopy(userId, copyId) ?: return@query SendResult.CopyNotAvailable
        // A trade always leaves another one in its place
        if (wantedPokemonId == null && leavesNone(userId, setOf(copyId))) return@query SendResult.LastPokemon
        val id = FriendOffers.insert {
            it[senderId] = userId
            it[receiverId] = friendId
            it[FriendOffers.copyId] = copyId
            it[FriendOffers.wantedPokemonId] = wantedPokemonId
            it[createdAt] = clock.instant()
        }[FriendOffers.id]
        val row = FriendOffers.selectAll().where { FriendOffers.id eq id }.toList()
        SendResult.Sent(row.toOffers(FriendOffers.receiverId).single())
    }

    /**
     * Swaps the copy of a trade [userId] received for [copyId], which must be of the species asked
     * for. Each one takes the slot the other leaves, and evolves if its species does so when traded.
     */
    suspend fun acceptTrade(userId: Long, offerId: Long, copyId: Long): AcceptOfferResult = query {
        val offer = holdReceived(userId, offerId, OfferKind.TRADE) ?: return@query AcceptOfferResult.NotFound
        val mine = sendableCopy(userId, copyId)?.takeIf { it.pokemonId == offer[FriendOffers.wantedPokemonId] }
            ?: return@query AcceptOfferResult.CopyNotAvailable
        val senderId = offer[FriendOffers.senderId]
        val theirs = copiesWithIds(senderId, listOf(offer[FriendOffers.copyId])).single()

        FriendOffers.deleteWhere { id eq offerId }
        val received = exchange(userId, mine, senderId, theirs)
        val sent = received.getValue(senderId)
        val sentEvolution = sent.copy.pokemonId.takeIf { sent.evolvedFrom != null }
        answer(NoticeKind.TRADE_ACCEPTED, senderId, userId, mine.pokemonId, sentEvolution)
        val (copy, evolvedFrom) = received.getValue(userId)
        AcceptOfferResult.Accepted(senderId, copy, evolvedFrom)
    }

    /** The copy, if [userId] has it and it can be sent to a friend right now. */
    suspend fun sendable(userId: Long, copyId: Long): PokemonCopy? = query { sendableCopy(userId, copyId) }

    /**
     * Swaps two copies in a live trade. Whatever was true when they were offered is checked again:
     * both or none change hands.
     */
    suspend fun swap(userId: Long, copyId: Long, otherId: Long, otherCopyId: Long): SwapResult = query {
        lockUsers(userId, otherId)
        if (!areFriends(userId, otherId)) return@query SwapResult.NotFriends
        val mine = sendableCopy(userId, copyId)
        val theirs = sendableCopy(otherId, otherCopyId)
        if (mine == null || theirs == null) {
            return@query SwapResult.CopyNotAvailable(
                setOfNotNull(userId.takeIf { mine == null }, otherId.takeIf { theirs == null }),
            )
        }
        SwapResult.Swapped(exchange(userId, mine, otherId, theirs))
    }

    /** Keeps the copy of a gift [userId] received. With the Boxes full it goes on waiting. */
    suspend fun acceptGift(userId: Long, offerId: Long): AcceptOfferResult = query {
        val offer = holdReceived(userId, offerId, OfferKind.GIFT) ?: return@query AcceptOfferResult.NotFound
        val copyId = offer[FriendOffers.copyId]
        val senderId = offer[FriendOffers.senderId]
        // The ones the sender kept may be gone since then, if an admin took them
        if (leavesNone(senderId, setOf(copyId))) return@query AcceptOfferResult.LastPokemon
        if (!giveCopy(copyId, userId)) return@query AcceptOfferResult.BoxesFull
        FriendOffers.deleteWhere { id eq offerId }
        val copy = copiesWithIds(userId, listOf(copyId)).single()
        answer(NoticeKind.GIFT_ACCEPTED, senderId, userId, copy.pokemonId)
        AcceptOfferResult.Accepted(senderId, copy, null)
    }

    /** Answers who had sent it, or null when [userId] received no such offer. */
    suspend fun reject(userId: Long, offerId: Long, kind: OfferKind): Long? = query {
        val offer = holdReceived(userId, offerId, kind) ?: return@query null
        val senderId = offer[FriendOffers.senderId]
        val copy = copiesWithIds(senderId, listOf(offer[FriendOffers.copyId])).single()
        FriendOffers.deleteWhere { id eq offerId }
        val notice = if (kind == OfferKind.TRADE) NoticeKind.TRADE_REJECTED else NoticeKind.GIFT_REJECTED
        answer(notice, senderId, userId, copy.pokemonId)
        senderId
    }

    /** Takes back what [userId] sent. Answers who had received it, or null when there is no such offer. */
    suspend fun cancel(userId: Long, offerId: Long, kind: OfferKind): Long? = query {
        val offer = hold(offerId, (FriendOffers.senderId eq userId) and isOf(kind)) ?: return@query null
        FriendOffers.deleteWhere { id eq offerId }
        offer[FriendOffers.receiverId]
    }

    private fun holdReceived(userId: Long, offerId: Long, kind: OfferKind): ResultRow? =
        hold(offerId, (FriendOffers.receiverId eq userId) and isOf(kind))

    /** The offer, with both users locked, or null when there is none that is [ours]. */
    private fun hold(offerId: Long, ours: Op<Boolean>): ResultRow? {
        fun find() = FriendOffers.selectAll().where { (FriendOffers.id eq offerId) and ours }.singleOrNull()
        val offer = find() ?: return null
        lockUsers(offer[FriendOffers.senderId], offer[FriendOffers.receiverId])
        // Read again: it may have been answered or cancelled while waiting for the lock
        return find()
    }

    private fun isOf(kind: OfferKind): Op<Boolean> = when (kind) {
        OfferKind.TRADE -> FriendOffers.wantedPokemonId.isNotNull()
        OfferKind.GIFT -> FriendOffers.wantedPokemonId.isNull()
    }

    private fun sendableCopy(userId: Long, copyId: Long): PokemonCopy? =
        copiesWithIds(userId, listOf(copyId)).singleOrNull()?.takeIf { it.sendable }

    /** Each one takes the copy of the other, which evolves if its species does so when traded. */
    private fun exchange(userId: Long, mine: PokemonCopy, otherId: Long, theirs: PokemonCopy): Map<Long, ReceivedCopy> {
        swapCopies(userId, mine, otherId, theirs)
        return mapOf(userId to theirs, otherId to mine).mapValues { (owner, copy) ->
            val evolution = evolveByTrade(copy)
            ReceivedCopy(copiesWithIds(owner, listOf(copy.id)).single(), copy.pokemonId.takeIf { evolution != null })
        }
    }

    /** Leaves [senderId] the answer of [friendId]. [pokemonId] is the one it tells about. */
    private fun answer(kind: NoticeKind, senderId: Long, friendId: Long, pokemonId: Int, evolvedTo: Int? = null) {
        val friend = people(listOf(friendId)).single()
        val details = buildJsonObject {
            put("friendId", friend.id)
            put("username", friend.username)
            put("trainerSprite", friend.trainerSprite)
            put("pokemonId", pokemonId)
            put("evolvedTo", evolvedTo)
        }
        addAnswerNotice(senderId, kind, details, clock.instant())
    }

    /** [side] is the column of the friend to show. */
    private fun List<ResultRow>.toOffers(side: Column<Long>): List<FriendOffer> {
        val friends = people(map { it[side] }).associateBy { it.id }
        val copies = groupBy({ it[FriendOffers.senderId] }, { it[FriendOffers.copyId] })
            .flatMap { (owner, ids) -> copiesWithIds(owner, ids) }
            .associateBy { it.id }
        return map {
            val wanted = it[FriendOffers.wantedPokemonId]
            FriendOffer(
                it[FriendOffers.id],
                if (wanted == null) OfferKind.GIFT else OfferKind.TRADE,
                friends.getValue(it[side]),
                copies.getValue(it[FriendOffers.copyId]),
                wanted,
                it[FriendOffers.createdAt],
            )
        }
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
