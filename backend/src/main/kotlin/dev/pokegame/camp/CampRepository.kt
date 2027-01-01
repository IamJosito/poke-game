package dev.pokegame.camp

import dev.pokegame.friends.reservedCopiesOf
import dev.pokegame.shinyshop.CAMP
import dev.pokegame.shinyshop.ShinyCatalog
import dev.pokegame.shinyshop.boughtFigure
import dev.pokegame.users.Users
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.isNotNull
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update

private object CampCopies : Table("pokemon_copies") {
    val id = long("id")
    val userId = long("user_id")
    val teamSlot = integer("team_slot").nullable()
    val campPlace = integer("camp_place").nullable()
}

/** The copy that trains in the [place] of the Camp, from 1 on */
@Serializable
data class CampMember(val place: Int, val copyId: Long)

/** The Camp of a user: how many places it has, none until it is bought, and who is in them */
@Serializable
data class Camp(val slots: Int, val members: List<CampMember>)

/** Those of the Camp of the user, in the order of their places. Inside a transaction only. */
fun campOf(userId: Long): List<CampMember> = CampCopies
    .select(CampCopies.id, CampCopies.campPlace)
    .where { (CampCopies.userId eq userId) and CampCopies.campPlace.isNotNull() }
    .orderBy(CampCopies.campPlace to SortOrder.ASC)
    .map { CampMember(checkNotNull(it[CampCopies.campPlace]), it[CampCopies.id]) }

/** What putting a copy in the Camp came to */
sealed interface CampResult {
    data class Changed(val camp: Camp) : CampResult

    /** The user has not bought the Camp */
    data object Closed : CampResult

    /** There is no such place */
    data object NoSuchPlace : CampResult

    /** The copy is not of the user */
    data object NotFound : CampResult

    data object PlaceTaken : CampResult

    data object AlreadyIn : CampResult

    data object InTeam : CampResult

    /** It waits for the answer of a friend or fights one */
    data object Reserved : CampResult
}

class CampRepository(private val database: Database, private val catalog: ShinyCatalog) {
    suspend fun camp(userId: Long): Camp = query { read(userId) }

    /** Puts that copy in that place. The ones working, and those at the last level, may go in too */
    suspend fun put(userId: Long, place: Int, copyId: Long): CampResult = query {
        // Of two at once, the second sees what the first one did
        lock(userId)
        val slots = slotsOf(userId)
        if (slots == 0) return@query CampResult.Closed
        if (place !in 1..slots) return@query CampResult.NoSuchPlace
        val copy = CampCopies.select(CampCopies.teamSlot, CampCopies.campPlace)
            .where { (CampCopies.id eq copyId) and (CampCopies.userId eq userId) }
            .singleOrNull() ?: return@query CampResult.NotFound
        val members = campOf(userId)
        when {
            copy[CampCopies.campPlace] != null -> CampResult.AlreadyIn
            members.any { it.place == place } -> CampResult.PlaceTaken
            copy[CampCopies.teamSlot] != null -> CampResult.InTeam
            copyId in reservedCopiesOf(userId) -> CampResult.Reserved
            else -> {
                CampCopies.update({ CampCopies.id eq copyId }) { it[campPlace] = place }
                CampResult.Changed(read(userId))
            }
        }
    }

    /** Empties that place, which may be empty already */
    suspend fun remove(userId: Long, place: Int): Camp = query {
        lock(userId)
        CampCopies.update({ (CampCopies.userId eq userId) and (CampCopies.campPlace eq place) }) {
            it[campPlace] = null
        }
        read(userId)
    }

    private fun slotsOf(userId: Long): Int = catalog.boughtFigure(userId, CAMP, "slots") ?: 0

    private fun read(userId: Long): Camp = Camp(slotsOf(userId), campOf(userId))

    private fun lock(userId: Long) {
        Users.select(Users.id).where { Users.id eq userId }.forUpdate().single()
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
