package dev.pokegame.captures

import dev.pokegame.database.InstantColumnType
import dev.pokegame.idle.workingCopiesOf
import dev.pokegame.pokedex.StatBlock
import dev.pokegame.users.Users
import dev.pokegame.wallet.SealedCopy
import dev.pokegame.wallet.starterCopiesOwed
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.count
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.statements.UpdateBuilder
import org.jetbrains.exposed.v1.jdbc.batchInsert
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import java.time.Instant
import java.util.UUID

/** First generation legendary and mythical Pokémon: a user can only have one of each. */
val UNIQUE_POKEMON = setOf(144, 145, 146, 150, 151)

/** How many Pokémon fit in one Box of the Box screen: 6 columns by 5 rows. */
const val BOX_SIZE = 30

/** Every user has all their Boxes from the start */
const val BOXES = 40

/** Box number a copy waits in for a moment while two copies swap places: no real Box gets that far. */
private const val SWAP_BOX = Int.MAX_VALUE

/** The visitors' copies already in an account */
private object ImportedCopies : Table("imported_copies") {
    val uid = varchar("uid", 64)

    override val primaryKey = PrimaryKey(uid)
}

private object PokemonCopies : Table("pokemon_copies") {
    val id = long("id").autoIncrement()
    val userId = long("user_id")
    val pokemonId = integer("pokemon_id")
    val capturedAt = registerColumn("captured_at", InstantColumnType()).databaseGenerated()
    val boxNumber = integer("box_number")
    val boxSlot = integer("box_slot")
    val isProtected = bool("protected").default(false)
    val shiny = bool("shiny").default(false)
    val countsForRanking = bool("counts_for_ranking").default(true)
    val level = integer("level")
    val experience = integer("experience").default(0)
    val nickname = varchar("nickname", 20).nullable()
    val nature = varchar("nature", 16)
    val ability = varchar("ability", 32)
    val gender = varchar("gender", 6).nullable()
    val hpPoints = integer("hp_points").default(0)
    val attackPoints = integer("attack_points").default(0)
    val defensePoints = integer("defense_points").default(0)
    val specialAttackPoints = integer("special_attack_points").default(0)
    val specialDefensePoints = integer("special_defense_points").default(0)
    val speedPoints = integer("speed_points").default(0)
    val moves = varchar("moves", 160)
    val originalTrainer = varchar("original_trainer", 30).nullable()
    val fromAdmin = bool("from_admin").default(false)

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
    val level: Int,
    val experience: Int = 0,
    val nickname: String? = null,
    val nature: String,
    val ability: String,
    val gender: String? = null,
    val statPoints: StatBlock = StatBlock(),
    val moves: List<String>,
    val originalTrainer: String? = null,
    val fromAdmin: Boolean = false,
    val currentTrainer: String? = null,
)

/**
 * [copyId] is the new copy. It is null when nothing changed, because the Boxes are [full] or else
 * because the user already had that unique Pokémon.
 */
data class SaveResult(val quantity: Int, val copyId: Long? = null, val full: Boolean = false) {
    val added get() = copyId != null
}

/** A copy of a visitor to import. */
data class ImportedCopy(val seal: String, val copy: SealedCopy, val isProtected: Boolean)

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
     * Adds the copies a visitor caught before having an account, in the order given and in the first
     * free slots, and answers the seals of the ones it could not store: no room, a unique Pokémon the
     * user already has, or one of a starting batch whose wallet is not claimed yet. One imported
     * before, or of a starting batch the user was not owed, is skipped without saying.
     */
    suspend fun importCopies(userId: Long, copies: List<ImportedCopy>): List<String> = query {
        val trainer = lock(userId)
        val free = freePositions(userId)
        val uniqueOwned = uniqueOwnedBy(userId).toMutableSet()

        val imported = ImportedCopies
            .select(ImportedCopies.uid)
            .where { ImportedCopies.uid inList copies.map { it.copy.uid } }
            .mapTo(mutableSetOf()) { it[ImportedCopies.uid] }

        val leftOut = mutableListOf<String>()
        for ((seal, sealed, isProtected) in copies) {
            val pokemon = sealed.pokemon
            if (sealed.uid in imported) {
                continue
            }
            if (sealed.starterOf != null) {
                val owed = starterCopiesOwed(userId, UUID.fromString(sealed.starterOf))
                if (owed == null) {
                    leftOut += seal
                }
                if (owed != true) {
                    continue
                }
            }
            val unique = pokemon.pokemonId in UNIQUE_POKEMON
            if (free.isEmpty() || (unique && pokemon.pokemonId in uniqueOwned)) {
                leftOut += seal
                continue
            }
            // Also taken when another request imports it at the same time
            val taken = ImportedCopies.insertIgnore { it[uid] = sealed.uid }.insertedCount == 0
            imported += sealed.uid
            if (taken) {
                continue
            }
            uniqueOwned += pokemon.pokemonId
            val position = free.removeFirst()
            PokemonCopies.insert {
                it.fill(userId, pokemon, position)
                it[PokemonCopies.isProtected] = isProtected
                it[capturedAt] = Instant.ofEpochMilli(sealed.capturedAt)
                it[originalTrainer] = trainer.takeUnless { sealed.fromAdmin }
                it[fromAdmin] = sealed.fromAdmin
            }
        }
        leftOut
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
     * Puts that copy in [box] and [slot]. When another copy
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

        if (box > BOXES) {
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
     * Moves several copies together to [box]. They keep their order and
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
        if (box > BOXES) {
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
        if (box != null && box > BOXES) {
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

/**
 * The free slots, first to last, each counted from the first one of the first Box: 0 to 29 in Box 1,
 * 30 to 59 in Box 2...
 */
private fun freePositions(userId: Long): ArrayDeque<Int> {
    val taken = PokemonCopies
        .select(PokemonCopies.boxNumber, PokemonCopies.boxSlot)
        .where { PokemonCopies.userId eq userId }
        .map { (it[PokemonCopies.boxNumber] - 1) * BOX_SIZE + it[PokemonCopies.boxSlot] }
        .toHashSet()
    return ArrayDeque((0 until BOXES * BOX_SIZE).filter { it !in taken })
}

/** The unique species the user has. Inside a transaction only. */
fun uniqueOwnedBy(userId: Long): Set<Int> = PokemonCopies
    .select(PokemonCopies.pokemonId)
    .where { (PokemonCopies.userId eq userId) and (PokemonCopies.pokemonId inList UNIQUE_POKEMON) }
    .map { it[PokemonCopies.pokemonId] }
    .toSet()

/** Locks the user until the transaction ends and answers their name. */
private fun lock(userId: Long): String =
    Users.select(Users.username).where { Users.id eq userId }.forUpdate().single()[Users.username]

private fun UpdateBuilder<*>.fill(userId: Long, pokemon: NewPokemon, position: Int) {
    this[PokemonCopies.userId] = userId
    this[PokemonCopies.pokemonId] = pokemon.pokemonId
    this[PokemonCopies.boxNumber] = position / BOX_SIZE + 1
    this[PokemonCopies.boxSlot] = position % BOX_SIZE
    this[PokemonCopies.shiny] = pokemon.shiny
    this[PokemonCopies.level] = pokemon.level
    this[PokemonCopies.nature] = pokemon.nature
    this[PokemonCopies.ability] = pokemon.ability
    this[PokemonCopies.gender] = pokemon.gender
    this[PokemonCopies.moves] = pokemon.moves.joinToString(",")
}

/**
 * Adds a copy the user just caught, or was given when [fromAdmin], in the first free slot, unless
 * the Boxes are full or the Pokémon is unique and the user already has it. The user's row is locked
 * meanwhile so that two captures never take the same slot. Inside a transaction only.
 */
fun addCopy(
    userId: Long,
    pokemon: NewPokemon,
    countsForRanking: Boolean = true,
    fromAdmin: Boolean = false,
): SaveResult {
    val trainer = lock(userId)
    val owned = quantityOf(userId, pokemon.pokemonId)
    if (pokemon.pokemonId in UNIQUE_POKEMON && owned > 0) {
        return SaveResult(owned)
    }

    val position = freePositions(userId).firstOrNull() ?: return SaveResult(owned, full = true)
    val copyId = PokemonCopies.insert {
        it.fill(userId, pokemon, position)
        it[PokemonCopies.countsForRanking] = countsForRanking
        it[originalTrainer] = trainer.takeUnless { fromAdmin }
        it[PokemonCopies.fromAdmin] = fromAdmin
    }[PokemonCopies.id]
    return SaveResult(owned + 1, copyId)
}

/** Copies of one species to give at once, all at the same level and all shiny or none. */
data class NewCopies(val pokemonId: Int, val shiny: Boolean, val level: Int, val quantity: Int)

/**
 * Gives many copies in the free slots, first to last, and answers how many of each entry went in:
 * only those that fit, and a unique Pokémon once, and not at all when the user already has it.
 * Inside a transaction only.
 */
fun addCopies(userId: Long, copies: List<NewCopies>): List<Int> {
    lock(userId)
    val free = freePositions(userId)
    val uniqueOwned = uniqueOwnedBy(userId).toMutableSet()

    val slots = mutableListOf<Pair<NewCopies, Int>>()
    val added = copies.map { entry ->
        val wanted = when {
            entry.pokemonId !in UNIQUE_POKEMON -> entry.quantity
            entry.pokemonId !in uniqueOwned -> 1
            else -> 0
        }
        val count = minOf(wanted, free.size)
        repeat(count) { slots += entry to free.removeFirst() }
        if (count > 0 && entry.pokemonId in UNIQUE_POKEMON) {
            uniqueOwned += entry.pokemonId
        }
        count
    }
    PokemonCopies.batchInsert(slots, shouldReturnGeneratedValues = false) { (entry, position) ->
        fill(userId, newPokemon(entry.pokemonId, entry.shiny, entry.level), position)
        this[PokemonCopies.fromAdmin] = true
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
    val trainer = Users.select(Users.username).where { Users.id eq userId }.singleOrNull()?.get(Users.username)
    return PokemonCopies
        .selectAll()
        .where {
            val own = PokemonCopies.userId eq userId
            if (ids == null) own else own and (PokemonCopies.id inList ids)
        }
        .orderBy(PokemonCopies.boxNumber to SortOrder.ASC, PokemonCopies.boxSlot to SortOrder.ASC)
        .map {
            PokemonCopy(
                id = it[PokemonCopies.id],
                pokemonId = it[PokemonCopies.pokemonId],
                capturedAt = it[PokemonCopies.capturedAt],
                boxNumber = it[PokemonCopies.boxNumber],
                boxSlot = it[PokemonCopies.boxSlot],
                isProtected = it[PokemonCopies.isProtected],
                shiny = it[PokemonCopies.shiny],
                working = it[PokemonCopies.id] in working,
                level = it[PokemonCopies.level],
                experience = it[PokemonCopies.experience],
                nickname = it[PokemonCopies.nickname],
                nature = it[PokemonCopies.nature],
                ability = it[PokemonCopies.ability],
                gender = it[PokemonCopies.gender],
                statPoints = StatBlock(
                    it[PokemonCopies.hpPoints],
                    it[PokemonCopies.attackPoints],
                    it[PokemonCopies.defensePoints],
                    it[PokemonCopies.specialAttackPoints],
                    it[PokemonCopies.specialDefensePoints],
                    it[PokemonCopies.speedPoints],
                ),
                moves = it[PokemonCopies.moves].split(',').filter(String::isNotEmpty),
                originalTrainer = it[PokemonCopies.originalTrainer],
                fromAdmin = it[PokemonCopies.fromAdmin],
                currentTrainer = trainer,
            )
        }
}

/** The copies of the user among [ids]. Inside a transaction only. */
fun copiesWithIds(userId: Long, ids: Collection<Long>): List<PokemonCopy> = copiesOf(userId, ids)

/** Releases every copy of the user, protected ones too. Inside a transaction only. */
fun releaseAllCopies(userId: Long) {
    PokemonCopies.deleteWhere { PokemonCopies.userId eq userId }
}
