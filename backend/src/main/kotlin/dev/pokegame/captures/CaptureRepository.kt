package dev.pokegame.captures

import dev.pokegame.users.Users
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
)

/** [added] is false when nothing changed because the user already had that unique Pokémon. */
data class SaveResult(val quantity: Int, val added: Boolean)

/** What happened when the copies were sorted. */
enum class SortResult { SORTED, NO_SUCH_BOX }

/** What happened when a copy was moved. */
enum class MoveResult { MOVED, NOT_FOUND, NO_SUCH_BOX }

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

    private fun copiesOf(userId: Long): List<PokemonCopy> =
        PokemonCopies
            .select(
                PokemonCopies.id,
                PokemonCopies.pokemonId,
                PokemonCopies.capturedAt,
                PokemonCopies.boxNumber,
                PokemonCopies.boxSlot,
            )
            .where { PokemonCopies.userId eq userId }
            .orderBy(PokemonCopies.boxNumber to SortOrder.ASC, PokemonCopies.boxSlot to SortOrder.ASC)
            .map {
                PokemonCopy(
                    it[PokemonCopies.id],
                    it[PokemonCopies.pokemonId],
                    it[PokemonCopies.capturedAt],
                    it[PokemonCopies.boxNumber],
                    it[PokemonCopies.boxSlot],
                )
            }

    /**
     * Adds a copy in the first free slot, unless the Pokémon is unique and the user already has it.
     * The user's row is locked meanwhile so that two captures never take the same slot.
     */
    suspend fun save(userId: Long, pokemonId: Int): SaveResult = query {
        lock(userId)
        val owned = quantityOf(userId, pokemonId)
        if (pokemonId in UNIQUE_POKEMON && owned > 0) {
            return@query SaveResult(owned, false)
        }

        val position = firstFreePosition(userId)
        PokemonCopies.insert {
            it[PokemonCopies.userId] = userId
            it[PokemonCopies.pokemonId] = pokemonId
            it[boxNumber] = position / BOX_SIZE + 1
            it[boxSlot] = position % BOX_SIZE
        }
        SaveResult(owned + 1, true)
    }

    /**
     * Adds the copies a visitor caught before having an account, in the order given and in the first
     * free slots. Unique Pokémon are skipped when the user already has them, or when they come twice.
     */
    suspend fun importCopies(userId: Long, pokemonIds: List<Int>): Unit = query {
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
        for (pokemonId in pokemonIds) {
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
            }
        }
    }

    /**
     * Releases the copy of a species captured last, which is how the species are released, and
     * returns how many are left. Does nothing when there were none.
     */
    suspend fun release(userId: Long, pokemonId: Int): Int = query {
        val last = PokemonCopies.id.max()
        PokemonCopies
            .select(last)
            .where { owned(userId, pokemonId) }
            .singleOrNull()
            ?.get(last)
            ?.let { id -> PokemonCopies.deleteWhere { PokemonCopies.id eq id } }
        quantityOf(userId, pokemonId)
    }

    /** Releases that copy only. Null when the user has no such copy, otherwise how many of its species are left. */
    suspend fun releaseCopy(userId: Long, copyId: Long): CaptureCount? = query {
        val pokemonId = PokemonCopies
            .select(PokemonCopies.pokemonId)
            .where { (PokemonCopies.id eq copyId) and (PokemonCopies.userId eq userId) }
            .singleOrNull()
            ?.get(PokemonCopies.pokemonId)
            ?: return@query null

        PokemonCopies.deleteWhere { (PokemonCopies.id eq copyId) and (PokemonCopies.userId eq userId) }
        CaptureCount(pokemonId, quantityOf(userId, pokemonId))
    }

    /**
     * Puts that copy in [box] and [slot], which has to be a Box the user already has. When another copy
     * is there the two swap places, so a slot never ends up with two Pokémon.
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

        // The slots are unique, so the copy steps aside while the other one takes its place
        if (occupant != null) {
            place(copyId, SWAP_BOX, fromSlot)
            place(occupant, fromBox, fromSlot)
        }
        place(copyId, box, slot)
        MoveResult.MOVED
    }

    /**
     * Sorts the copies by Pokédex number, the older capture first among the same species, and packs
     * them from the first slot. With a [box] only that Box is sorted, otherwise every Box is and
     * the copies fill them in order, so the last Boxes may end up empty.
     */
    suspend fun sortCopies(userId: Long, box: Int?): SortResult = query {
        lock(userId)
        val lastBox = PokemonCopies.boxNumber.max()
        val last = PokemonCopies.select(lastBox).where { PokemonCopies.userId eq userId }.single()[lastBox] ?: 0
        if (box != null && box > maxOf(last, 1)) {
            return@query SortResult.NO_SUCH_BOX
        }

        val copies = copiesOf(userId).filter { box == null || it.boxNumber == box }
        val sorted = copies.sortedWith(compareBy({ it.pokemonId }, { it.capturedAt }, { it.id }))
        val moves = sorted.mapIndexedNotNull { index, copy ->
            val targetBox = if (box == null) index / BOX_SIZE + 1 else box
            val targetSlot = if (box == null) index % BOX_SIZE else index
            if (copy.boxNumber == targetBox && copy.boxSlot == targetSlot) null else Triple(copy, targetBox, targetSlot)
        }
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

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
