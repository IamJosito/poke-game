package dev.pokegame.captures

import dev.pokegame.idle.workingCopiesOf
import dev.pokegame.users.Users
import dev.pokegame.users.catchesAlwaysShiny
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.ColumnType
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.count
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.max
import org.jetbrains.exposed.v1.jdbc.batchInsert
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import java.sql.Timestamp
import java.time.Instant

/** First generation legendary and mythical Pokémon: a user can only have one of each. */
val UNIQUE_POKEMON = setOf(144, 145, 146, 150, 151)

/** How many Pokémon fit in one Box of the Box screen: 6 columns by 5 rows. */
const val BOX_SIZE = 30

/** Box number a copy waits in for a moment while two copies swap places: no real Box gets that far. */
private const val SWAP_BOX = Int.MAX_VALUE

/** A TIMESTAMPTZ column filled in by the database, which is only ever read. */
private class TimestampWithZoneType : ColumnType<Instant>() {
    override fun sqlType() = "TIMESTAMPTZ"

    override fun valueFromDB(value: Any): Instant = (value as Timestamp).toInstant()
}

private object PokemonCopies : Table("pokemon_copies") {
    val id = long("id").autoIncrement()
    val userId = long("user_id")
    val pokemonId = integer("pokemon_id")
    val capturedAt = registerColumn("captured_at", TimestampWithZoneType()).databaseGenerated()
    val boxNumber = integer("box_number")
    val boxSlot = integer("box_slot")
    val isProtected = bool("protected").default(false)
    val shiny = bool("shiny").default(false)
    val countsForRanking = bool("counts_for_ranking").default(true)

    override val primaryKey = PrimaryKey(id)
}

/** How many copies of a species the user has. */
data class CaptureCount(val pokemonId: Int, val quantity: Int)

/** One copy of a Pokémon and where it is: [boxNumber] starts at 1 and [boxSlot] at 0. */
data class PokemonCopy(
    val id: Long,
    val pokemonId: Int,
    val capturedAt: Instant,
    val boxNumber: Int,
    val boxSlot: Int,
    val isProtected: Boolean = false,
    val shiny: Boolean = false,
    val working: Boolean = false,
)

/** [added] is false when nothing changed because the user already had that unique Pokémon. */
data class SaveResult(val quantity: Int, val added: Boolean)

/** What happened when the copies were sorted. */
enum class SortResult { SORTED, NO_SUCH_BOX }

/** What happened when a copy was moved. */
enum class MoveResult { MOVED, NOT_FOUND, NO_SUCH_BOX, WORKING }

/** What happened when several copies were moved together. */
enum class MoveManyResult { MOVED, NOT_FOUND, NO_SUCH_BOX, NO_ROOM, WORKING }

/** What happened when one copy was released: [Released] has how many of its species are left. */
sealed interface ReleaseCopyResult {
    data class Released(val left: CaptureCount) : ReleaseCopyResult
    data object NotFound : ReleaseCopyResult
    data object Protected : ReleaseCopyResult
    data object Working : ReleaseCopyResult
}

/** What happened when several copies were released: either all of them or none. */
enum class ReleaseManyResult { RELEASED, NOT_FOUND, PROTECTED, WORKING }

/** What happened when one copy of a species was released: [Released] has how many are left. */
sealed interface ReleaseSpeciesResult {
    data class Released(val left: Int) : ReleaseSpeciesResult
    data object Protected : ReleaseSpeciesResult
    data object Working : ReleaseSpeciesResult
}

/** Every user has their own copies, each one in a slot of their Boxes. */
class CaptureRepository(private val database: Database) {
    /** How many copies of each species, in Pokédex order. */
    suspend fun findAll(userId: Long): List<CaptureCount> = query {
        val copies = PokemonCopies.id.count()
        PokemonCopies
            .select(PokemonCopies.pokemonId, copies)
            .where { PokemonCopies.userId eq userId }
            .groupBy(PokemonCopies.pokemonId)
            .orderBy(PokemonCopies.pokemonId, SortOrder.ASC)
            .map { CaptureCount(it[PokemonCopies.pokemonId], it[copies].toInt()) }
    }

    /** Every copy, in the order of the Boxes. */
    suspend fun findCopies(userId: Long): List<PokemonCopy> = query { copiesOf(userId) }

    /**
     * Adds a copy in the first free slot, unless the Pokémon is unique and the user already has it.
     * The user's row is locked meanwhile so that two captures never take the same slot.
     */
    suspend fun save(userId: Long, pokemonId: Int, shiny: Boolean = false): SaveResult = query {
        // An admin with "always shiny" on gets a shiny copy that counts for no ranking
        val forced = catchesAlwaysShiny(userId)
        addCopy(userId, pokemonId, shiny || forced, countsForRanking = !forced)
    }

    /**
     * Adds the copies a visitor caught before having an account, in the order given and in the first
     * free slots, protected when their index is in [protectedIndexes] and shiny when it is in
     * [shinyIndexes]. Unique Pokémon are skipped when the user already has them, or when they come twice.
     */
    suspend fun importCopies(
        userId: Long,
        pokemonIds: List<Int>,
        protectedIndexes: Set<Int> = emptySet(),
        shinyIndexes: Set<Int> = emptySet(),
    ): Unit = query {
        lock(userId)
        val taken = PokemonCopies
            .select(PokemonCopies.boxNumber, PokemonCopies.boxSlot)
            .where { PokemonCopies.userId eq userId }
            .map { (it[PokemonCopies.boxNumber] - 1) * BOX_SIZE + it[PokemonCopies.boxSlot] }
            .toMutableSet()
        val uniqueOwned = PokemonCopies
            .select(PokemonCopies.pokemonId)
            .where { (PokemonCopies.userId eq userId) and (PokemonCopies.pokemonId inList UNIQUE_POKEMON) }
            .map { it[PokemonCopies.pokemonId] }
            .toMutableSet()

        var position = 0
        for ((index, pokemonId) in pokemonIds.withIndex()) {
            if (pokemonId in UNIQUE_POKEMON && !uniqueOwned.add(pokemonId)) {
                continue
            }
            while (position in taken) {
                position++
            }
            taken += position
            PokemonCopies.insert {
                it[PokemonCopies.userId] = userId
                it[PokemonCopies.pokemonId] = pokemonId
                it[boxNumber] = position / BOX_SIZE + 1
                it[boxSlot] = position % BOX_SIZE
                it[isProtected] = index in protectedIndexes
                it[shiny] = index in shinyIndexes
            }
        }
    }

    /**
     * Releases the copy of a species captured last among the ones neither protected nor working on the
     * farm, which is how the species are released. Does nothing when there were none.
     */
    suspend fun release(userId: Long, pokemonId: Int): ReleaseSpeciesResult = query {
        lock(userId)
        val working = workingCopiesOf(userId)
        val unprotected = PokemonCopies
            .select(PokemonCopies.id)
            .where { owned(userId, pokemonId) and (PokemonCopies.isProtected eq false) }
            .map { it[PokemonCopies.id] }
        val id = unprotected.filter { it !in working }.maxOrNull()
        val left = quantityOf(userId, pokemonId)
        when {
            id != null -> {
                PokemonCopies.deleteWhere { PokemonCopies.id eq id }
                ReleaseSpeciesResult.Released(left - 1)
            }
            unprotected.isNotEmpty() -> ReleaseSpeciesResult.Working
            left > 0 -> ReleaseSpeciesResult.Protected
            else -> ReleaseSpeciesResult.Released(0)
        }
    }

    /** Releases that copy only, unless it is protected or working on the farm. */
    suspend fun releaseCopy(userId: Long, copyId: Long): ReleaseCopyResult = query {
        lock(userId)
        val copy = PokemonCopies
            .select(PokemonCopies.pokemonId, PokemonCopies.isProtected)
            .where { (PokemonCopies.id eq copyId) and (PokemonCopies.userId eq userId) }
            .singleOrNull()
            ?: return@query ReleaseCopyResult.NotFound
        if (copy[PokemonCopies.isProtected]) {
            return@query ReleaseCopyResult.Protected
        }
        if (copyId in workingCopiesOf(userId)) {
            return@query ReleaseCopyResult.Working
        }

        val pokemonId = copy[PokemonCopies.pokemonId]
        PokemonCopies.deleteWhere { (PokemonCopies.id eq copyId) and (PokemonCopies.userId eq userId) }
        ReleaseCopyResult.Released(CaptureCount(pokemonId, quantityOf(userId, pokemonId)))
    }

    /** Releases all those copies, or none when one of them is not the user's, is protected or works. */
    suspend fun releaseCopies(userId: Long, copyIds: Set<Long>): ReleaseManyResult = query {
        lock(userId)
        val found = PokemonCopies
            .select(PokemonCopies.isProtected)
            .where { (PokemonCopies.userId eq userId) and (PokemonCopies.id inList copyIds) }
            .map { it[PokemonCopies.isProtected] }
        when {
            found.size != copyIds.size -> ReleaseManyResult.NOT_FOUND
            found.any { it } -> ReleaseManyResult.PROTECTED
            workingCopiesOf(userId).any { it in copyIds } -> ReleaseManyResult.WORKING
            else -> {
                PokemonCopies.deleteWhere { (PokemonCopies.userId eq userId) and (PokemonCopies.id inList copyIds) }
                ReleaseManyResult.RELEASED
            }
        }
    }

    /** Protects that copy from being released, or takes the protection off. False when the user has no such copy. */
    suspend fun protectCopy(userId: Long, copyId: Long, protect: Boolean): Boolean = query {
        PokemonCopies.update({ (PokemonCopies.id eq copyId) and (PokemonCopies.userId eq userId) }) {
            it[isProtected] = protect
        } > 0
    }

    /**
     * Puts that copy in [box] and [slot], which has to be a Box the user already has. When another copy
     * is there the two swap places, so a slot never ends up with two Pokémon. Neither of the two can be
     * working on the farm.
     */
    suspend fun moveCopy(userId: Long, copyId: Long, box: Int, slot: Int): MoveResult = query {
        lock(userId)
        val copy = PokemonCopies
            .select(PokemonCopies.boxNumber, PokemonCopies.boxSlot)
            .where { (PokemonCopies.id eq copyId) and (PokemonCopies.userId eq userId) }
            .singleOrNull()
            ?: return@query MoveResult.NOT_FOUND

        val lastBox = PokemonCopies.boxNumber.max()
        val last = PokemonCopies.select(lastBox).where { PokemonCopies.userId eq userId }.single()[lastBox]
        if (last == null || box > last) {
            return@query MoveResult.NO_SUCH_BOX
        }

        val fromBox = copy[PokemonCopies.boxNumber]
        val fromSlot = copy[PokemonCopies.boxSlot]
        val occupant = PokemonCopies
            .select(PokemonCopies.id)
            .where { at(userId, box, slot) }
            .singleOrNull()
            ?.get(PokemonCopies.id)
        if (occupant == copyId) {
            return@query MoveResult.MOVED
        }
        val working = workingCopiesOf(userId)
        if (copyId in working || occupant in working) {
            return@query MoveResult.WORKING
        }

        // The slots are unique, so the copy steps aside while the other one takes its place
        if (occupant != null) {
            place(copyId, SWAP_BOX, fromSlot)
            place(occupant, fromBox, fromSlot)
        }
        place(copyId, box, slot)
        MoveResult.MOVED
    }

    /**
     * Moves several copies together to [box], a Box the user already has. They keep their order and
     * take the free slots from [slot] on, going back to the first slot of the Box after the last one;
     * the slots of the copies being moved count as free. Nothing moves when they do not fit.
     */
    suspend fun moveCopies(userId: Long, copyIds: Set<Long>, box: Int, slot: Int): MoveManyResult = query {
        lock(userId)
        val all = copiesOf(userId)
        val moving = all.filter { it.id in copyIds }
        if (moving.size != copyIds.size) {
            return@query MoveManyResult.NOT_FOUND
        }
        if (moving.any { it.working }) {
            return@query MoveManyResult.WORKING
        }
        if (box > (all.maxOfOrNull { it.boxNumber } ?: 0)) {
            return@query MoveManyResult.NO_SUCH_BOX
        }

        val taken = all.filter { it.id !in copyIds && it.boxNumber == box }.map { it.boxSlot }.toSet()
        val free = (0 until BOX_SIZE).map { (slot + it) % BOX_SIZE }.filter { it !in taken }
        if (free.size < moving.size) {
            return@query MoveManyResult.NO_ROOM
        }

        // The slots are unique, so the copies wait out of the way until all have left their place
        moving.forEach { place(it.id, SWAP_BOX - it.boxNumber, it.boxSlot) }
        moving.zip(free).forEach { (copy, target) -> place(copy.id, box, target) }
        MoveManyResult.MOVED
    }

    /**
     * Sorts the copies by Pokédex number, the older capture first among the same species, and packs
     * them from the first slot. With a [box] only that Box is sorted, otherwise every Box is and
     * the copies fill them in order, so the last Boxes may end up empty. The copies working on the
     * farm stay where they are and the rest fill the slots around them.
     */
    suspend fun sortCopies(userId: Long, box: Int?): SortResult = query {
        lock(userId)
        val lastBox = PokemonCopies.boxNumber.max()
        val last = PokemonCopies.select(lastBox).where { PokemonCopies.userId eq userId }.single()[lastBox] ?: 0
        if (box != null && box > maxOf(last, 1)) {
            return@query SortResult.NO_SUCH_BOX
        }

        val (working, copies) = copiesOf(userId)
            .filter { box == null || it.boxNumber == box }
            .partition { it.working }
        val sorted = copies.sortedWith(compareBy({ it.pokemonId }, { it.capturedAt }, { it.id }))
        // Positions are counted from the first slot of the first Box being sorted
        val firstBox = box ?: 1
        val taken = working.map { (it.boxNumber - firstBox) * BOX_SIZE + it.boxSlot }.toSet()
        val free = generateSequence(0) { it + 1 }.filter { it !in taken }
        val moves = sorted.asSequence().zip(free).mapNotNull { (copy, position) ->
            val targetBox = firstBox + position / BOX_SIZE
            val targetSlot = position % BOX_SIZE
            if (copy.boxNumber == targetBox && copy.boxSlot == targetSlot) null else Triple(copy, targetBox, targetSlot)
        }.toList()
        // The slots are unique, so the copies that change wait out of the way until all have left their place
        moves.forEach { (copy, _, _) -> place(copy.id, SWAP_BOX - copy.boxNumber, copy.boxSlot) }
        moves.forEach { (copy, targetBox, targetSlot) -> place(copy.id, targetBox, targetSlot) }
        SortResult.SORTED
    }

    private fun at(userId: Long, box: Int, slot: Int) =
        (PokemonCopies.userId eq userId) and (PokemonCopies.boxNumber eq box) and (PokemonCopies.boxSlot eq slot)

    private fun place(copyId: Long, box: Int, slot: Int) {
        PokemonCopies.update({ PokemonCopies.id eq copyId }) {
            it[boxNumber] = box
            it[boxSlot] = slot
        }
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}

private fun owned(userId: Long, pokemonId: Int) =
    (PokemonCopies.userId eq userId) and (PokemonCopies.pokemonId eq pokemonId)

private fun quantityOf(userId: Long, pokemonId: Int): Int {
    val copies = PokemonCopies.id.count()
    return PokemonCopies
        .select(copies)
        .where { owned(userId, pokemonId) }
        .single()[copies]
        .toInt()
}

/** The slot counted from the first one of the first Box: 0 to 29 in Box 1, 30 to 59 in Box 2... */
private fun firstFreePosition(userId: Long): Int {
    val taken = PokemonCopies
        .select(PokemonCopies.boxNumber, PokemonCopies.boxSlot)
        .where { PokemonCopies.userId eq userId }
        .map { (it[PokemonCopies.boxNumber] - 1) * BOX_SIZE + it[PokemonCopies.boxSlot] }
        .toSet()
    return generateSequence(0) { it + 1 }.first { it !in taken }
}

private fun lock(userId: Long) {
    Users.select(Users.id).where { Users.id eq userId }.forUpdate().toList()
}

/**
 * Adds a copy in the first free slot, unless the Pokémon is unique and the user already has it.
 * The user's row is locked meanwhile so that two captures never take the same slot. Inside a
 * transaction only.
 */
fun addCopy(userId: Long, pokemonId: Int, shiny: Boolean, countsForRanking: Boolean = true): SaveResult {
    lock(userId)
    val owned = quantityOf(userId, pokemonId)
    if (pokemonId in UNIQUE_POKEMON && owned > 0) {
        return SaveResult(owned, false)
    }

    val position = firstFreePosition(userId)
    PokemonCopies.insert {
        it[PokemonCopies.userId] = userId
        it[PokemonCopies.pokemonId] = pokemonId
        it[boxNumber] = position / BOX_SIZE + 1
        it[boxSlot] = position % BOX_SIZE
        it[PokemonCopies.shiny] = shiny
        it[PokemonCopies.countsForRanking] = countsForRanking
    }
    return SaveResult(owned + 1, true)
}

/** Copies of one species to add at once, all shiny or none. */
data class NewCopies(val pokemonId: Int, val shiny: Boolean, val quantity: Int)

/**
 * Adds many copies in the free slots, first to last, and answers how many of each entry went in: a
 * unique Pokémon goes in once, and not at all when the user already has it. Inside a transaction only.
 */
fun addCopies(userId: Long, copies: List<NewCopies>): List<Int> {
    lock(userId)
    val rows = PokemonCopies
        .select(PokemonCopies.pokemonId, PokemonCopies.boxNumber, PokemonCopies.boxSlot)
        .where { PokemonCopies.userId eq userId }
        .toList()
    val taken = rows.map { (it[PokemonCopies.boxNumber] - 1) * BOX_SIZE + it[PokemonCopies.boxSlot] }.toHashSet()
    val uniqueOwned = rows.map { it[PokemonCopies.pokemonId] }.filter { it in UNIQUE_POKEMON }.toHashSet()

    val added = copies.map { (pokemonId, _, quantity) ->
        when {
            pokemonId !in UNIQUE_POKEMON -> quantity
            uniqueOwned.add(pokemonId) -> 1
            else -> 0
        }
    }
    val free = generateSequence(0) { it + 1 }.filter { it !in taken }.iterator()
    val slots = copies.zip(added).flatMap { (entry, count) -> List(count) { entry to free.next() } }
    PokemonCopies.batchInsert(slots, shouldReturnGeneratedValues = false) { (entry, position) ->
        this[PokemonCopies.userId] = userId
        this[PokemonCopies.pokemonId] = entry.pokemonId
        this[PokemonCopies.boxNumber] = position / BOX_SIZE + 1
        this[PokemonCopies.boxSlot] = position % BOX_SIZE
        this[PokemonCopies.shiny] = entry.shiny
    }
    return added
}

/**
 * Takes up to [quantity] copies of a species, only the shiny ones or only the others, the newest
 * first. Protected copies and those working on the farm stay. Answers how many went. Inside a
 * transaction only.
 */
fun removeCopies(userId: Long, pokemonId: Int, shiny: Boolean, quantity: Int): Int {
    lock(userId)
    val working = workingCopiesOf(userId)
    val ids = PokemonCopies
        .select(PokemonCopies.id)
        .where {
            owned(userId, pokemonId) and (PokemonCopies.isProtected eq false) and (PokemonCopies.shiny eq shiny)
        }
        .map { it[PokemonCopies.id] }
        .filter { it !in working }
        .sortedDescending()
        .take(quantity)
    if (ids.isNotEmpty()) {
        PokemonCopies.deleteWhere { PokemonCopies.id inList ids }
    }
    return ids.size
}

/** The copies of the user, or only the ones of [ids], in the order of the Boxes. Inside a transaction only. */
private fun copiesOf(userId: Long, ids: Collection<Long>? = null): List<PokemonCopy> {
    val working = workingCopiesOf(userId)
    return PokemonCopies
        .select(
            PokemonCopies.id,
            PokemonCopies.pokemonId,
            PokemonCopies.capturedAt,
            PokemonCopies.boxNumber,
            PokemonCopies.boxSlot,
            PokemonCopies.isProtected,
            PokemonCopies.shiny,
        )
        .where {
            val own = PokemonCopies.userId eq userId
            if (ids == null) own else own and (PokemonCopies.id inList ids)
        }
        .orderBy(PokemonCopies.boxNumber to SortOrder.ASC, PokemonCopies.boxSlot to SortOrder.ASC)
        .map {
            PokemonCopy(
                it[PokemonCopies.id],
                it[PokemonCopies.pokemonId],
                it[PokemonCopies.capturedAt],
                it[PokemonCopies.boxNumber],
                it[PokemonCopies.boxSlot],
                it[PokemonCopies.isProtected],
                it[PokemonCopies.shiny],
                it[PokemonCopies.id] in working,
            )
        }
}

/** The copies of the user among [ids]. Inside a transaction only. */
fun copiesWithIds(userId: Long, ids: Collection<Long>): List<PokemonCopy> = copiesOf(userId, ids)

/** Releases every copy of the user, protected ones too. Inside a transaction only. */
fun releaseAllCopies(userId: Long) {
    PokemonCopies.deleteWhere { PokemonCopies.userId eq userId }
}
