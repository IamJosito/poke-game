package dev.pokegame.captures

import kotlin.random.Random
import dev.pokegame.wallet.Limits
import dev.pokegame.workshop.WorkshopCatalog
import dev.pokegame.prices.trainingPercentOf
import dev.pokegame.prices.percentOf
import dev.pokegame.shinyshop.boughtFigure
import dev.pokegame.shinyshop.ShinyCatalog
import dev.pokegame.daycare.daycareCopiesOf
import dev.pokegame.database.InstantColumnType
import dev.pokegame.friends.offeredCopiesOf
import dev.pokegame.friends.giftedCopiesOf
import dev.pokegame.friends.reservedCopiesOf
import dev.pokegame.idle.workingCopiesOf
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.items.giveObject
import dev.pokegame.items.ownedObjectsOf
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.pokedex.StatBlock
import dev.pokegame.prices.PriceList
import dev.pokegame.prices.TrainingPrices
import dev.pokegame.shop.changeItem
import dev.pokegame.shop.itemsOf
import dev.pokegame.shop.setItem
import dev.pokegame.users.Users
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.addToWallet
import dev.pokegame.wallet.lockWallet
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.count
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.isNotNull
import org.jetbrains.exposed.v1.core.max
import org.jetbrains.exposed.v1.core.statements.UpdateBuilder
import org.jetbrains.exposed.v1.jdbc.batchInsert
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import java.time.Instant

/**
 * The legendary and mythical Pokémon: a user can only have one of each, apart from the ones of a
 * reputation reward or sent by a friend. The database keeps it too, by [PokemonCopies.legendary].
 */
val UNIQUE_POKEMON: Set<Int> = Pokedex.species.filter { it.legendary }.mapTo(mutableSetOf()) { it.id }

/** How many Pokémon fit in one Box of the Box screen: 6 columns by 5 rows. */
const val BOX_SIZE = 30

/**
 * Every user has all their Boxes from the start. Only a starter can be past the last one, when nothing
 * else fits: that Box is there while it has something, and nothing can be put in it.
 */
const val BOXES = 40

/** How many copies the team holds. */
const val TEAM_SIZE = 6

/** Box number a copy waits in for a moment while two copies swap places: no real Box gets that far. */
private const val SWAP_BOX = Int.MAX_VALUE

private object PokemonCopies : Table("pokemon_copies") {
    val id = long("id").autoIncrement()
    val userId = long("user_id")
    val pokemonId = integer("pokemon_id")

    /** One of [UNIQUE_POKEMON]: what the index that keeps them unique looks at. None evolves, nor comes from evolving */
    val legendary = bool("legendary")
    val capturedAt = registerColumn("captured_at", InstantColumnType()).databaseGenerated()
    val boxNumber = integer("box_number").nullable()
    val boxSlot = integer("box_slot").nullable()
    val teamSlot = integer("team_slot").nullable()

    /** Its place in the Camp, which joining the team or changing hands takes away. The rest is in `camp/` */
    val campPlace = integer("camp_place").nullable()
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

    /** Given by a reputation reward: these may repeat a unique Pokémon */
    val fromReward = bool("from_reward").default(false)

    /** Sent by a friend: these may repeat a unique Pokémon too */
    val fromFriend = bool("from_friend").default(false)

    /** Hatched at the daycare: a Phione may repeat one the user has */
    val fromDaycare = bool("from_daycare").default(false)

    /** What it holds. An equipped berry is not in the inventory; the other items are always in `held_items` */
    val heldItem = varchar("held_item", 32).nullable()

    override val primaryKey = PrimaryKey(id)
}

/** How many copies of a species the user has. */
data class CaptureCount(val pokemonId: Int, val quantity: Int)

/**
 * One copy of a Pokémon and where it is: in a Box, where [boxNumber] starts at 1 and [boxSlot] at 0,
 * or in the team at [teamSlot], from 0 on, and then it takes no slot of the Boxes. It is [reserved]
 * while a friend has not answered the trade or gift it is in, or while it fights one.
 */
data class PokemonCopy(
    val id: Long,
    val pokemonId: Int,
    val capturedAt: Instant,
    val boxNumber: Int?,
    val boxSlot: Int?,
    val teamSlot: Int? = null,
    val isProtected: Boolean = false,
    val shiny: Boolean = false,
    val working: Boolean = false,
    /** It is working because it is at the daycare, not on the farm */
    val atDaycare: Boolean = false,
    val reserved: Boolean = false,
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
    val heldItem: String? = null,
) {
    /** Whether it can be sent to a friend */
    val sendable get() = teamSlot == null && !isProtected && !working && !reserved
}

/** What the training zone sets on a copy: the six stat points in the order of [StatBlock], up to four moves. */
data class Training(val points: StatBlock, val moves: List<String>, val nature: String, val ability: String)

sealed interface TrainResult {
    data class Trained(val copy: PokemonCopy, val balance: Money, val charged: Long) : TrainResult
    data object NotFound : TrainResult
    data object Reserved : TrainResult
    data object InvalidMove : TrainResult
    data object InvalidAbility : TrainResult
    data class NotEnoughMoney(val missing: Long) : TrainResult
}

/**
 * [copyId] is the new copy. It is null when nothing changed, because the Boxes are [full] or else
 * because the user already had that unique Pokémon.
 */
data class SaveResult(val quantity: Int, val copyId: Long? = null, val full: Boolean = false) {
    val added get() = copyId != null
}

/** What happened when a copy was given an item to hold, or its item taken off. */
sealed interface HoldResult {
    data class Changed(val copy: PokemonCopy) : HoldResult
    data object NotFound : HoldResult

    /** The copy, or the one the item would be taken from, waits for a friend or fights one */
    data object Reserved : HoldResult
    data object NotOwned : HoldResult

    /** Another copy of the team holds the same */
    data object Repeated : HoldResult
}

/** A slot of a Box. */
data class BoxPosition(val box: Int, val slot: Int)

/** What happened when the team was changed. */
enum class TeamResult { CHANGED, NOT_FOUND, WORKING, RESERVED, ITEM_REPEATED, NO_ROOM }

/** What happened when a copy was protected, or its protection taken off. */
enum class ProtectResult { DONE, NOT_FOUND, RESERVED }

/** What happened when the copies were sorted. */
enum class SortResult { SORTED, NO_SUCH_BOX }

/** What happened when a copy was moved. */
enum class MoveResult { MOVED, NOT_FOUND, NO_SUCH_BOX, WORKING }

/** What happened when several copies were moved together. */
enum class MoveManyResult { MOVED, NOT_FOUND, NO_SUCH_BOX, NO_ROOM, WORKING }

/** What the recycling gave for the released Pokémon: the [materials], and how many were [lost] for not fitting. */
data class Recycled(val materials: Map<String, Int>, val lost: Int)

/** What happened when one copy was released: [Released] has how many of its species are left. */
sealed interface ReleaseCopyResult {
    data class Released(val left: CaptureCount, val recycled: Recycled? = null) : ReleaseCopyResult
    data object NotFound : ReleaseCopyResult
    data object Protected : ReleaseCopyResult
    data object Working : ReleaseCopyResult
    data object Reserved : ReleaseCopyResult
    data object Last : ReleaseCopyResult
}

/** What happened when several copies were released: either all of them or none. */
enum class ReleaseManyResult { RELEASED, NOT_FOUND, PROTECTED, WORKING, RESERVED, LAST }

/** The species the user has in their Pokédex. Runs inside the caller's transaction. */
fun speciesOwnedBy(userId: Long): Set<Int> = PokemonCopies
    .select(PokemonCopies.pokemonId)
    .where { PokemonCopies.userId eq userId }
    .withDistinct()
    .map { it[PokemonCopies.pokemonId] }
    .toSet()

/** How many species the user has. Runs inside the caller's transaction. */
fun speciesCountOf(userId: Long): Int = PokemonCopies
    .select(PokemonCopies.pokemonId)
    .where { PokemonCopies.userId eq userId }
    .withDistinct()
    .count()
    .toInt()

/** The [limit] species the user caught most recently, the latest first. Runs inside the caller's transaction. */
fun latestSpeciesOf(userId: Long, limit: Int): List<Int> {
    val latest = PokemonCopies.capturedAt.max()
    return PokemonCopies
        .select(PokemonCopies.pokemonId, latest)
        .where { PokemonCopies.userId eq userId }
        .groupBy(PokemonCopies.pokemonId)
        .orderBy(latest to SortOrder.DESC, PokemonCopies.pokemonId to SortOrder.DESC)
        .limit(limit)
        .map { it[PokemonCopies.pokemonId] }
}

/** Every user has their own copies, each one in a slot of their Boxes or in their team. */
class CaptureRepository(
    private val database: Database,
    private val catalog: ShinyCatalog = ShinyCatalog.load(),
    private val random: Random = Random.Default,
    /** What runs before the recycling adds materials, with the user's row locked: the automatic harvest of the farm */
    private val beforeRecycling: (userId: Long) -> Unit = {},
) {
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

    /** Every copy: the team in its order and then the Boxes in theirs. */
    suspend fun findCopies(userId: Long): List<PokemonCopy> = query { copiesOf(userId) }

    /** Releases that copy only, unless it is protected, working on the farm, reserved or the last one. */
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
        if (copyId in reservedCopiesOf(userId)) {
            return@query ReleaseCopyResult.Reserved
        }
        if (leavesNone(userId, setOf(copyId))) {
            return@query ReleaseCopyResult.Last
        }

        val pokemonId = copy[PokemonCopies.pokemonId]
        returnHeldItems(listOf(copyId))
        PokemonCopies.deleteWhere { (PokemonCopies.id eq copyId) and (PokemonCopies.userId eq userId) }
        compactTeam(userId)
        ReleaseCopyResult.Released(CaptureCount(pokemonId, quantityOf(userId, pokemonId)), recycle(userId, 1))
    }

    /** Releases all those copies, or none when one of them is not the user's, is protected, works or is reserved, or none would be left. */
    suspend fun releaseCopies(userId: Long, copyIds: Set<Long>): Pair<ReleaseManyResult, Recycled?> = query {
        lock(userId)
        val found = PokemonCopies
            .select(PokemonCopies.isProtected)
            .where { (PokemonCopies.userId eq userId) and (PokemonCopies.id inList copyIds) }
            .map { it[PokemonCopies.isProtected] }
        val result = when {
            found.size != copyIds.size -> ReleaseManyResult.NOT_FOUND
            found.any { it } -> ReleaseManyResult.PROTECTED
            workingCopiesOf(userId).any { it in copyIds } -> ReleaseManyResult.WORKING
            reservedCopiesOf(userId).any { it in copyIds } -> ReleaseManyResult.RESERVED
            leavesNone(userId, copyIds) -> ReleaseManyResult.LAST
            else -> {
                returnHeldItems(copyIds)
                PokemonCopies.deleteWhere { (PokemonCopies.userId eq userId) and (PokemonCopies.id inList copyIds) }
                compactTeam(userId)
                ReleaseManyResult.RELEASED
            }
        }
        result to if (result == ReleaseManyResult.RELEASED) recycle(userId, copyIds.size) else null
    }

    /**
     * With the recycling, gives a random material of the Workshop for each of the [released] Pokémon, among the ones
     * that still fit; null without it. Inside a transaction that holds the user's row.
     */
    private fun recycle(userId: Long, released: Int): Recycled? {
        val each = catalog.boughtFigure(userId, "recycling", "materials") ?: return null
        beforeRecycling(userId)
        // The wallet is what the shop and the Workshop lock while they change the inventory
        lockWallet(userId)
        val items = itemsOf(userId)
        val stock = WorkshopCatalog.MATERIALS.associateWith { items[it] ?: 0 }.toMutableMap()
        val given = mutableMapOf<String, Int>()
        var lost = 0
        repeat(released * each) {
            val material = WorkshopCatalog.MATERIALS.filter { stock.getValue(it) < Limits.MAX_ITEMS }.randomOrNull(random)
            if (material == null) {
                lost++
            } else {
                stock[material] = stock.getValue(material) + 1
                given.merge(material, 1, Int::plus)
            }
        }
        given.keys.forEach { setItem(userId, it, stock.getValue(it)) }
        return Recycled(WorkshopCatalog.MATERIALS.filter { it in given }.associateWith { given.getValue(it) }, lost)
    }

    /** Protects that copy from being released, or takes the protection off, unless it is reserved. */
    suspend fun protectCopy(userId: Long, copyId: Long, protect: Boolean): ProtectResult = query {
        lock(userId)
        if (copyId in reservedCopiesOf(userId)) {
            return@query ProtectResult.RESERVED
        }
        val changed = PokemonCopies.update({ (PokemonCopies.id eq copyId) and (PokemonCopies.userId eq userId) }) {
            it[isProtected] = protect
        }
        if (changed > 0) ProtectResult.DONE else ProtectResult.NOT_FOUND
    }

    /**
     * Sets the points, moves, nature and ability of that copy and charges what [prices] say for each
     * change from what it had, all in one transaction. A move or ability the copy already has stays
     * allowed. Nothing changes when something is invalid or the money is not enough.
     */
    suspend fun trainCopy(userId: Long, copyId: Long, training: Training, prices: PriceList): TrainResult = query {
        lock(userId)
        val copy = copiesOf(userId, listOf(copyId)).singleOrNull() ?: return@query TrainResult.NotFound
        if (copy.reserved) {
            return@query TrainResult.Reserved
        }
        val species = Pokedex.species(copy.pokemonId)
        val learnable = Pokedex.learnableMoves(copy.pokemonId, copy.level)
        if (training.moves.any { it !in learnable && it !in copy.moves }) {
            return@query TrainResult.InvalidMove
        }
        if (training.ability != copy.ability && species.abilities.none { it.id == training.ability }) {
            return@query TrainResult.InvalidAbility
        }

        val old = copy.statPoints
        val pointsChanged = listOf(
            training.points.hp - old.hp,
            training.points.attack - old.attack,
            training.points.defense - old.defense,
            training.points.specialAttack - old.specialAttack,
            training.points.specialDefense - old.specialDefense,
            training.points.speed - old.speed,
        ).sumOf { kotlin.math.abs(it) }
        val percent = catalog.trainingPercentOf(userId)
        fun unit(id: String) = percentOf(prices.training(id), percent)
        val price = pointsChanged * unit(TrainingPrices.POINT) +
            training.moves.count { it !in copy.moves } * unit(TrainingPrices.MOVE) +
            (if (training.nature != copy.nature) unit(TrainingPrices.NATURE) else 0L) +
            (if (training.ability != copy.ability) unit(TrainingPrices.ABILITY) else 0L)

        val money = lockWallet(userId)
        if (money.pokedollars < price) {
            return@query TrainResult.NotEnoughMoney(price - money.pokedollars)
        }
        val balance = addToWallet(userId, Money(-price))
        PokemonCopies.update({ (PokemonCopies.id eq copyId) and (PokemonCopies.userId eq userId) }) {
            it[hpPoints] = training.points.hp
            it[attackPoints] = training.points.attack
            it[defensePoints] = training.points.defense
            it[specialAttackPoints] = training.points.specialAttack
            it[specialDefensePoints] = training.points.specialDefense
            it[speedPoints] = training.points.speed
            it[moves] = training.moves.joinToString(",")
            it[nature] = training.nature
            it[ability] = training.ability
        }
        TrainResult.Trained(copiesOf(userId, listOf(copyId)).single(), balance, price)
    }

    /** Gives that copy a nickname, or takes it off with null, and answers it; null when the user has no such copy. */
    suspend fun renameCopy(userId: Long, copyId: Long, nickname: String?): PokemonCopy? = query {
        PokemonCopies.update({ (PokemonCopies.id eq copyId) and (PokemonCopies.userId eq userId) }) {
            it[PokemonCopies.nickname] = nickname
        }
        copiesOf(userId, listOf(copyId)).singleOrNull()
    }

    /**
     * Gives that copy [itemId] to hold, or takes off what it holds with null. What it held goes back
     * to the inventory. An item that another copy holds comes from it, a berry only when there is none
     * left in the inventory. Nothing changes when it is refused.
     */
    suspend fun holdItem(userId: Long, copyId: Long, itemId: String?): HoldResult = query {
        lock(userId)
        val copies = copiesOf(userId)
        val copy = copies.find { it.id == copyId } ?: return@query HoldResult.NotFound
        if (copy.reserved) {
            return@query HoldResult.Reserved
        }
        if (copy.heldItem == itemId) {
            return@query HoldResult.Changed(copy)
        }

        if (itemId != null) {
            val holders = copies.filter { it.heldItem == itemId }
            val inBag = if (HeldItemCatalog.isBerry(itemId)) {
                (itemsOf(userId)[itemId] ?: 0) > 0
            } else {
                holders.isEmpty() && itemId in ownedObjectsOf(userId)
            }
            // From the team first, so that taking it from there does not count as repeating it
            val from = if (inBag) null else holders.filter { !it.reserved }.minByOrNull { it.teamSlot ?: TEAM_SIZE }
            if (!inBag && from == null) {
                return@query if (holders.isEmpty()) HoldResult.NotOwned else HoldResult.Reserved
            }
            if (copy.teamSlot != null && holders.any { it.teamSlot != null && it.id != from?.id }) {
                return@query HoldResult.Repeated
            }
            if (from != null) {
                returnHeldItems(listOf(from.id))
            }
            if (HeldItemCatalog.isBerry(itemId)) {
                setItem(userId, itemId, itemsOf(userId).getValue(itemId) - 1)
            }
        }
        returnHeldItems(listOf(copyId))
        PokemonCopies.update({ PokemonCopies.id eq copyId }) { it[heldItem] = itemId }
        HoldResult.Changed(copiesOf(userId, listOf(copyId)).single())
    }

    /**
     * Makes [copyIds] the whole team, in that order. The copies leaving it go to [to], the first one
     * to that slot if it ends up free and the rest to the first free slots of its Box. Without [to]
     * they take the slots the ones joining leave, and then the first free ones. Nothing changes when
     * one of them does not fit.
     */
    suspend fun setTeam(userId: Long, copyIds: List<Long>, to: BoxPosition?): TeamResult = query {
        lockCopies(userId)
        changeTeam(userId, copyIds, to)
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
        // A copy of the team only leaves it by changing the team
        val fromBox = copy[PokemonCopies.boxNumber] ?: return@query MoveResult.NOT_FOUND
        val fromSlot = checkNotNull(copy[PokemonCopies.boxSlot])

        if (box > BOXES) {
            return@query MoveResult.NO_SUCH_BOX
        }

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
        val moving = all.filter { it.id in copyIds && it.teamSlot == null }
        if (moving.size != copyIds.size) {
            return@query MoveManyResult.NOT_FOUND
        }
        if (moving.any { it.working }) {
            return@query MoveManyResult.WORKING
        }
        if (box > BOXES) {
            return@query MoveManyResult.NO_SUCH_BOX
        }

        val taken = all.filter { it.id !in copyIds && it.boxNumber == box }.map { it.boxSlot!! }.toSet()
        val free = (0 until BOX_SIZE).map { (slot + it) % BOX_SIZE }.filter { it !in taken }
        if (free.size < moving.size) {
            return@query MoveManyResult.NO_ROOM
        }

        // The slots are unique, so the copies wait out of the way until all have left their place
        moving.forEach { place(it.id, SWAP_BOX - it.boxNumber!!, it.boxSlot!!) }
        moving.zip(free).forEach { (copy, target) -> place(copy.id, box, target) }
        MoveManyResult.MOVED
    }

    /**
     * Sorts the copies by Pokédex number, the older capture first among the same species, and packs
     * them from the first slot. With a [box] only that Box is sorted, otherwise every Box is and
     * the copies fill them in order, so the last Boxes may end up empty. The copies working on the
     * farm stay where they are and the rest fill the slots around them. The team is left alone.
     */
    suspend fun sortCopies(userId: Long, box: Int?): SortResult = query {
        lock(userId)
        if (box != null && box > BOXES) {
            return@query SortResult.NO_SUCH_BOX
        }

        val (working, copies) = copiesOf(userId)
            .filter { it.teamSlot == null && (box == null || it.boxNumber == box) }
            .partition { it.working }
        val sorted = copies.sortedWith(compareBy({ it.pokemonId }, { it.capturedAt }, { it.id }))
        // Positions are counted from the first slot of the first Box being sorted
        val firstBox = box ?: 1
        val taken = working.map { (it.boxNumber!! - firstBox) * BOX_SIZE + it.boxSlot!! }.toSet()
        val free = generateSequence(0) { it + 1 }.filter { it !in taken }
        val moves = sorted.asSequence().zip(free).mapNotNull { (copy, position) ->
            val targetBox = firstBox + position / BOX_SIZE
            val targetSlot = position % BOX_SIZE
            if (copy.boxNumber == targetBox && copy.boxSlot == targetSlot) null else Triple(copy, targetBox, targetSlot)
        }.toList()
        // The slots are unique, so the copies that change wait out of the way until all have left their place
        moves.forEach { (copy, _, _) -> place(copy.id, SWAP_BOX - copy.boxNumber!!, copy.boxSlot!!) }
        moves.forEach { (copy, targetBox, targetSlot) -> place(copy.id, targetBox, targetSlot) }
        SortResult.SORTED
    }

    private fun at(userId: Long, box: Int, slot: Int) =
        (PokemonCopies.userId eq userId) and (PokemonCopies.boxNumber eq box) and (PokemonCopies.boxSlot eq slot)

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}

/**
 * What [CaptureRepository.setTeam] does, for whoever changes the team inside a transaction of their own, which has to
 * hold the user ([lockCopies]).
 */
internal fun changeTeam(userId: Long, copyIds: List<Long>, to: BoxPosition?): TeamResult {
    val byId = copiesOf(userId).associateBy { it.id }
    val team = copyIds.map { byId[it] ?: return TeamResult.NOT_FOUND }
    val joining = team.filter { it.teamSlot == null }
    if (joining.any { it.working }) {
        return TeamResult.WORKING
    }
    if (joining.any { it.reserved }) {
        return TeamResult.RESERVED
    }
    val held = team.mapNotNull { it.heldItem }
    if (held.toSet().size != held.size) {
        return TeamResult.ITEM_REPEATED
    }

    val leaving = byId.values.filter { it.teamSlot != null && it.id !in copyIds }
    // The slots of the ones joining count as free
    val free = freePositions(userId, leftBehind = joining.map { it.id }.toSet())
    val targets = if (to == null) {
        val left = joining.map { positionOf(it.boxNumber!!, it.boxSlot!!) }.take(leaving.size)
        free.removeAll(left.toSet())
        left + free.take(leaving.size - left.size)
    } else {
        val inBox = free.filter { it / BOX_SIZE + 1 == to.box }
        val wanted = positionOf(to.box, to.slot)
        (inBox.filter { it == wanted } + inBox.filter { it != wanted }).take(leaving.size)
    }
    if (targets.size < leaving.size) {
        return TeamResult.NO_ROOM
    }

    // The ones joining go first, as they may free the slots of the ones leaving
    copyIds.forEachIndexed { index, id -> joinTeam(id, index) }
    leaving.zip(targets).forEach { (copy, position) ->
        place(copy.id, position / BOX_SIZE + 1, position % BOX_SIZE)
    }
    return TeamResult.CHANGED
}

private fun place(copyId: Long, box: Int, slot: Int) {
    PokemonCopies.update({ PokemonCopies.id eq copyId }) {
        it[boxNumber] = box
        it[boxSlot] = slot
        it[teamSlot] = null
    }
}

private fun joinTeam(copyId: Long, slot: Int) {
    PokemonCopies.update({ PokemonCopies.id eq copyId }) {
        it[boxNumber] = null
        it[boxSlot] = null
        it[teamSlot] = slot
        it[campPlace] = null
    }
}

private fun owned(userId: Long, pokemonId: Int) =
    (PokemonCopies.userId eq userId) and (PokemonCopies.pokemonId eq pokemonId)

/**
 * Whether the user would be left with no Pokémon, in the team or in the Boxes, without those copies. The
 * ones given and not answered yet count as gone. Inside a transaction that holds the user only.
 */
internal fun leavesNone(userId: Long, leaving: Set<Long>): Boolean {
    val gone = leaving + giftedCopiesOf(userId)
    return PokemonCopies
        .select(PokemonCopies.id)
        .where { PokemonCopies.userId eq userId }
        .all { it[PokemonCopies.id] in gone }
}

internal fun quantityOf(userId: Long, pokemonId: Int): Int {
    val copies = PokemonCopies.id.count()
    return PokemonCopies
        .select(copies)
        .where { owned(userId, pokemonId) }
        .single()[copies]
        .toInt()
}

/**
 * The free slots, first to last, each counted from the first one of the first Box: 0 to 29 in Box 1,
 * 30 to 59 in Box 2... The slots of the copies in [leftBehind] count as free.
 */
internal fun freePositions(userId: Long, leftBehind: Set<Long> = emptySet()): ArrayDeque<Int> {
    val taken = takenPositions(userId, leftBehind)
    return ArrayDeque((0 until BOXES * BOX_SIZE).filter { it !in taken })
}

private fun takenPositions(userId: Long, leftBehind: Set<Long> = emptySet()): Set<Int> =
    PokemonCopies
        .select(PokemonCopies.id, PokemonCopies.boxNumber, PokemonCopies.boxSlot)
        .where { PokemonCopies.userId eq userId }
        .filter { it[PokemonCopies.id] !in leftBehind }
        .mapNotNull { row ->
            val box = row[PokemonCopies.boxNumber] ?: return@mapNotNull null
            positionOf(box, checkNotNull(row[PokemonCopies.boxSlot]))
        }
        .toHashSet()

private fun positionOf(box: Int, slot: Int) = (box - 1) * BOX_SIZE + slot

/** The ids of the team, in its order, with their slots. */
private fun teamOf(userId: Long): List<Pair<Long, Int>> = PokemonCopies
    .select(PokemonCopies.id, PokemonCopies.teamSlot)
    .where { (PokemonCopies.userId eq userId) and PokemonCopies.teamSlot.isNotNull() }
    .orderBy(PokemonCopies.teamSlot to SortOrder.ASC, PokemonCopies.id to SortOrder.ASC)
    .map { it[PokemonCopies.id] to checkNotNull(it[PokemonCopies.teamSlot]) }

/** Closes the gaps of the team, so its slots go from 0 on. */
private fun compactTeam(userId: Long) {
    teamOf(userId).forEachIndexed { index, (id, slot) ->
        if (slot != index) {
            PokemonCopies.update({ PokemonCopies.id eq id }) { it[teamSlot] = index }
        }
    }
}

/**
 * Takes off what those copies hold and gives it back to the inventory of their owner, over the limit
 * too, so nothing is lost. Inside a transaction that holds the owners only.
 */
private fun returnHeldItems(copyIds: Collection<Long>) {
    val held = PokemonCopies
        .select(PokemonCopies.userId, PokemonCopies.heldItem)
        .where { (PokemonCopies.id inList copyIds) and PokemonCopies.heldItem.isNotNull() }
        .map { it[PokemonCopies.userId] to checkNotNull(it[PokemonCopies.heldItem]) }
    if (held.isEmpty()) return
    // The other items never left the ones the user has
    held.filter { (_, itemId) -> HeldItemCatalog.isBerry(itemId) }
        .groupingBy { it }
        .eachCount()
        .forEach { (owned, quantity) ->
            val (userId, berry) = owned
            setItem(userId, berry, (itemsOf(userId)[berry] ?: 0) + quantity)
        }
    PokemonCopies.update({ PokemonCopies.id inList copyIds }) { it[heldItem] = null }
}

/**
 * That copy has eaten its [berry] in a battle: it no longer holds it. If it was given to another one
 * or taken off meanwhile, it comes from the inventory, and with none there nothing is lost, which is
 * answered with false. Inside a transaction that holds the user only.
 */
internal fun spendBerry(userId: Long, copyId: Long, berry: String): Boolean {
    val taken = PokemonCopies.update({
        (PokemonCopies.id eq copyId) and (PokemonCopies.userId eq userId) and (PokemonCopies.heldItem eq berry)
    }) { it[heldItem] = null }
    if (taken > 0) return true
    val left = itemsOf(userId)[berry] ?: 0
    if (left == 0) return false
    setItem(userId, berry, left - 1)
    return true
}

/**
 * That copy has had back in the same battle the [berry] [spendBerry] took. It goes to the inventory if
 * the copy cannot hold it now, as in [holdAnother]. Inside a transaction that holds the user only.
 */
internal fun restoreBerry(userId: Long, copyId: Long, berry: String): Boolean {
    changeItem(userId, berry, 1, true)
    return holdAnother(userId, copyId, berry)
}

/**
 * Gives that copy, which ate its [berry] in a battle, another one of the inventory. It is left as it
 * is when the user no longer has it, it holds something else, it is reserved or another one of its
 * team already holds that berry. Answers whether it holds one in the end. Inside a transaction that
 * holds the user only.
 */
internal fun holdAnother(userId: Long, copyId: Long, berry: String): Boolean {
    val copy = copiesOf(userId, listOf(copyId)).singleOrNull() ?: return false
    if (copy.heldItem != null || copy.reserved) return copy.heldItem == berry
    val left = itemsOf(userId)[berry] ?: 0
    if (left == 0 || (copy.teamSlot != null && teamCopies(userId).any { it.heldItem == berry })) return false
    setItem(userId, berry, left - 1)
    PokemonCopies.update({ PokemonCopies.id eq copyId }) { it[heldItem] = berry }
    return true
}

/** Leaves the copies of the user that hold [itemId] without it, and gives nothing back. Inside a transaction only. */
internal fun takeOff(userId: Long, itemId: String) {
    PokemonCopies.update({ (PokemonCopies.userId eq userId) and (PokemonCopies.heldItem eq itemId) }) {
        it[heldItem] = null
    }
}

/** Which copies of the user hold each item, by its id. Inside a transaction only. */
internal fun holdersOf(userId: Long): Map<String, List<Long>> = PokemonCopies
    .select(PokemonCopies.id, PokemonCopies.heldItem)
    .where { (PokemonCopies.userId eq userId) and PokemonCopies.heldItem.isNotNull() }
    .orderBy(PokemonCopies.id to SortOrder.ASC)
    .groupBy({ checkNotNull(it[PokemonCopies.heldItem]) }, { it[PokemonCopies.id] })

/** The unique species the user has. Inside a transaction only. */
fun uniqueOwnedBy(userId: Long): Set<Int> = PokemonCopies
    .select(PokemonCopies.pokemonId)
    .where { (PokemonCopies.userId eq userId) and (PokemonCopies.pokemonId inList UNIQUE_POKEMON) }
    .map { it[PokemonCopies.pokemonId] }
    .toSet()

/** Holds the user until the transaction ends, so two changes of their Pokémon never cross. Inside a transaction only. */
internal fun lockCopies(userId: Long) {
    lock(userId)
}

/** Locks the user until the transaction ends and answers their name. */
private fun lock(userId: Long): String =
    Users.select(Users.username).where { Users.id eq userId }.forUpdate().single()[Users.username]

/** Without a [position] the copy takes no slot of the Boxes. */
private fun UpdateBuilder<*>.fill(userId: Long, pokemon: NewPokemon, position: Int?) {
    this[PokemonCopies.userId] = userId
    this[PokemonCopies.pokemonId] = pokemon.pokemonId
    this[PokemonCopies.legendary] = pokemon.pokemonId in UNIQUE_POKEMON
    this[PokemonCopies.boxNumber] = position?.let { it / BOX_SIZE + 1 }
    this[PokemonCopies.boxSlot] = position?.let { it % BOX_SIZE }
    this[PokemonCopies.shiny] = pokemon.shiny
    this[PokemonCopies.level] = pokemon.level
    this[PokemonCopies.nature] = pokemon.nature
    this[PokemonCopies.ability] = pokemon.ability
    this[PokemonCopies.gender] = pokemon.gender
    this[PokemonCopies.moves] = pokemon.moves.joinToString(",")
    this[PokemonCopies.experience] = pokemon.experience
    this[PokemonCopies.nickname] = pokemon.nickname
    this[PokemonCopies.hpPoints] = pokemon.points.hp
    this[PokemonCopies.attackPoints] = pokemon.points.attack
    this[PokemonCopies.defensePoints] = pokemon.points.defense
    this[PokemonCopies.specialAttackPoints] = pokemon.points.specialAttack
    this[PokemonCopies.specialDefensePoints] = pokemon.points.specialDefense
    this[PokemonCopies.speedPoints] = pokemon.points.speed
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

/** What hatched, and whether the user had none of its species */
data class Born(val copy: PokemonCopy, val newSpecies: Boolean)

/**
 * Adds what hatched from an egg in the first free slots of the Boxes, all of it or, when it does not
 * fit, nothing, answering null. It is no capture, so it pays nothing and counts for no ranking. Each is
 * new when the user had none of its species before the egg. Inside a transaction that holds the user's
 * row only.
 */
fun addHatchlings(userId: Long, pokemon: List<NewPokemon>): List<Born>? {
    val trainer = lock(userId)
    val free = freePositions(userId)
    if (free.size < pokemon.size) return null
    val newSpecies = pokemon.map { quantityOf(userId, it.pokemonId) == 0 }
    val ids = pokemon.map { one ->
        PokemonCopies.insert {
            it.fill(userId, one, free.removeFirst())
            it[countsForRanking] = false
            it[originalTrainer] = trainer
            it[fromDaycare] = true
        }[PokemonCopies.id]
    }
    val copies = copiesOf(userId, ids).associateBy { it.id }
    return ids.mapIndexed { index, id -> Born(copies.getValue(id), newSpecies[index]) }
}

/** The species the user has a copy of: those of their Pokédex. Inside a transaction only. */
fun ownedSpeciesOf(userId: Long): Set<Int> = PokemonCopies
    .select(PokemonCopies.pokemonId)
    .where { PokemonCopies.userId eq userId }
    .withDistinct()
    .mapTo(mutableSetOf()) { it[PokemonCopies.pokemonId] }

/**
 * Gives the starter the user chose: in the team if there is a place, or else in the first free slot of
 * the Boxes, past the last one when they are full. It is no capture, so it pays nothing and counts for no
 * ranking. Answers its id. Inside a transaction only.
 */
fun addStarter(userId: Long, pokemon: NewPokemon): Long {
    val trainer = lock(userId)
    val place = teamOf(userId).size.takeIf { it < TEAM_SIZE }
    val position = if (place == null) {
        val taken = takenPositions(userId)
        generateSequence(0) { it + 1 }.first { it !in taken }
    } else {
        null
    }
    return PokemonCopies.insert {
        it.fill(userId, pokemon, position)
        it[teamSlot] = place
        it[countsForRanking] = false
        it[originalTrainer] = trainer
    }[PokemonCopies.id]
}

/**
 * Gives the Pokémon of a reward as if the user had caught them, in the first free slots, a unique
 * one even when they already have it: only a reward may. The caller checks that they all fit.
 * Inside a transaction only.
 */
fun addRewardCopies(userId: Long, pokemon: List<NewPokemon>) {
    val trainer = lock(userId)
    val free = freePositions(userId)
    check(free.size >= pokemon.size) { "The Boxes have no room for the reward" }
    PokemonCopies.batchInsert(pokemon, shouldReturnGeneratedValues = false) {
        fill(userId, it, free.removeFirst())
        this[PokemonCopies.originalTrainer] = trainer
        this[PokemonCopies.fromReward] = true
    }
}

/** Copies of one species to give at once, all at the same level and all shiny or none. */
data class NewCopies(
    val pokemonId: Int,
    val shiny: Boolean,
    val level: Int,
    val quantity: Int,
    val details: PokemonDetails = PokemonDetails(),
)

/** How many copies went in, and whether they came without their item because the user already had it. */
data class AddedCopies(val count: Int, val heldItemSkipped: Boolean = false)

/**
 * Gives many copies in the free slots, first to last, and answers how many of each entry went in:
 * only those that fit, and a unique Pokémon once, and not at all when the user already has it.
 * Each copy brings the item it holds: a berry of its own, or an item that becomes the user's, unless
 * they already have it. Inside a transaction only.
 */
fun addCopies(userId: Long, copies: List<NewCopies>): List<AddedCopies> {
    lock(userId)
    val free = freePositions(userId)
    val uniqueOwned = uniqueOwnedBy(userId).toMutableSet()

    val slots = mutableListOf<Triple<NewCopies, Int, String?>>()
    val added = copies.map { entry ->
        val wanted = when {
            entry.pokemonId !in UNIQUE_POKEMON -> entry.quantity
            entry.pokemonId !in uniqueOwned -> 1
            else -> 0
        }
        val count = minOf(wanted, free.size)
        val item = entry.details.heldItem
        val skipped = item != null && count > 0 && HeldItemCatalog.isObject(item) && !giveObject(userId, item)
        repeat(count) { slots += Triple(entry, free.removeFirst(), item.takeUnless { skipped }) }
        if (count > 0 && entry.pokemonId in UNIQUE_POKEMON) {
            uniqueOwned += entry.pokemonId
        }
        AddedCopies(count, skipped)
    }
    PokemonCopies.batchInsert(slots, shouldReturnGeneratedValues = false) { (entry, position, item) ->
        fill(userId, newPokemon(entry.pokemonId, entry.shiny, entry.level, details = entry.details), position)
        this[PokemonCopies.fromAdmin] = true
        this[PokemonCopies.heldItem] = item
    }
    return added
}

/**
 * Takes up to [quantity] copies of a species, only the shiny ones or only the others, the newest
 * first, from the Boxes or the team. Protected copies, those working on the farm and the reserved
 * ones stay. Answers how many went. Inside a transaction only.
 */
fun removeCopies(userId: Long, pokemonId: Int, shiny: Boolean, quantity: Int): Int {
    lock(userId)
    val busy = workingCopiesOf(userId) + reservedCopiesOf(userId)
    val ids = PokemonCopies
        .select(PokemonCopies.id)
        .where {
            owned(userId, pokemonId) and (PokemonCopies.isProtected eq false) and (PokemonCopies.shiny eq shiny)
        }
        .map { it[PokemonCopies.id] }
        .filter { it !in busy }
        .sortedDescending()
        .take(quantity)
    if (ids.isNotEmpty()) {
        returnHeldItems(ids)
        PokemonCopies.deleteWhere { PokemonCopies.id inList ids }
        compactTeam(userId)
    }
    return ids.size
}

/** The copies of the user, or only the ones of [ids], the team first and then the Boxes. Inside a transaction only. */
private fun copiesOf(userId: Long, ids: Collection<Long>? = null): List<PokemonCopy> {
    val working = workingCopiesOf(userId)
    val daycare = daycareCopiesOf(userId)
    val reserved = reservedCopiesOf(userId)
    val trainer = Users.select(Users.username).where { Users.id eq userId }.singleOrNull()?.get(Users.username)
    return PokemonCopies
        .selectAll()
        .where {
            val own = PokemonCopies.userId eq userId
            if (ids == null) own else own and (PokemonCopies.id inList ids)
        }
        .orderBy(
            PokemonCopies.teamSlot to SortOrder.ASC_NULLS_LAST,
            PokemonCopies.boxNumber to SortOrder.ASC,
            PokemonCopies.boxSlot to SortOrder.ASC,
        )
        .map {
            PokemonCopy(
                id = it[PokemonCopies.id],
                pokemonId = it[PokemonCopies.pokemonId],
                capturedAt = it[PokemonCopies.capturedAt],
                boxNumber = it[PokemonCopies.boxNumber],
                boxSlot = it[PokemonCopies.boxSlot],
                teamSlot = it[PokemonCopies.teamSlot],
                isProtected = it[PokemonCopies.isProtected],
                shiny = it[PokemonCopies.shiny],
                working = it[PokemonCopies.id] in working,
                atDaycare = it[PokemonCopies.id] in daycare,
                reserved = it[PokemonCopies.id] in reserved,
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
                heldItem = it[PokemonCopies.heldItem],
            )
        }
}

/** The copies of the user among [ids]. Inside a transaction only. */
fun copiesWithIds(userId: Long, ids: Collection<Long>): List<PokemonCopy> = copiesOf(userId, ids)

/** Every copy of the user. Inside a transaction only. */
fun copiesOfUser(userId: Long): List<PokemonCopy> = copiesOf(userId)

/** The team of the user, in its order. Inside a transaction only. */
fun teamCopies(userId: Long): List<PokemonCopy> = copiesOf(userId).filter { it.teamSlot != null }

/**
 * Keeps what a battle gave that copy: its level, the experience inside it and its species, which
 * changes on evolving from [from], when [ability] may come with it. Nothing happens when the user no
 * longer has it as it was: it waits for the answer of a friend, or evolved meanwhile. It never goes
 * back: a battle against a friend may have left it further while this one waited. Answers whether it
 * was kept. Inside a transaction only.
 */
fun saveBattleProgress(
    userId: Long,
    copyId: Long,
    from: Int,
    pokemonId: Int,
    level: Int,
    experience: Int,
    ability: String?,
): Boolean {
    if (copyId in offeredCopiesOf(userId)) return false
    val asItWas = (PokemonCopies.id eq copyId) and owned(userId, from)
    val now = PokemonCopies
        .select(PokemonCopies.level, PokemonCopies.experience)
        .where { asItWas }
        .singleOrNull() ?: return false
    val (oldLevel, oldExperience) = now[PokemonCopies.level] to now[PokemonCopies.experience]
    val further = level > oldLevel || (level == oldLevel && experience > oldExperience)
    PokemonCopies.update({ asItWas }) {
        it[PokemonCopies.pokemonId] = pokemonId
        if (further) {
            it[PokemonCopies.level] = level
            it[PokemonCopies.experience] = experience
        }
        if (ability != null) it[PokemonCopies.ability] = ability
    }
    return true
}

/**
 * Gives what a copy leaves behind on evolving [from] a species that sheds, as Shedinja from Nincada: in the
 * Boxes, with the level, the nature and the colours of the copy, and nothing else of it. It is no
 * capture, so it pays nothing and counts for no ranking. Answers its species, or null when nothing is left
 * behind or there is no room. Inside a transaction only, once the evolution is saved.
 */
fun giveShed(userId: Long, copyId: Long, from: Int): Int? {
    val shed = Pokedex.shedBy(from)?.id ?: return null
    val copy = PokemonCopies.selectAll().where { PokemonCopies.id eq copyId }.single()
    val level = copy[PokemonCopies.level]
    // Its level may be under the lowest one its species is met at
    val pokemon = newPokemon(shed, copy[PokemonCopies.shiny], level, details = PokemonDetails(nature = copy[PokemonCopies.nature]))
        .copy(level = level, moves = Pokedex.movesAt(shed, level))
    return shed.takeIf { addCopy(userId, pokemon, countsForRanking = false).copyId != null }
}

/** What a copy got in a battle. [evolvedFrom] is what it was before, if it evolved, and [shed] what it left behind then. */
data class CopyGrowth(
    val copyId: Long,
    val pokemonId: Int,
    val evolvedFrom: Int?,
    val gained: Int,
    val fromLevel: Int,
    val level: Int,
    val experience: Int,
    val shed: Int? = null,
)

/**
 * Adds to that copy the experience it [gained] in a battle, over the one it has now, and turns it
 * from [from] into [to] with [ability] if they are not the same. Null when the user no longer has
 * it. Inside a transaction that holds the user only.
 */
fun addBattleExperience(userId: Long, copyId: Long, gained: Int, from: Int, to: Int, ability: String): CopyGrowth? {
    val own = (PokemonCopies.id eq copyId) and (PokemonCopies.userId eq userId)
    val now = PokemonCopies
        .select(PokemonCopies.pokemonId, PokemonCopies.level, PokemonCopies.experience)
        .where { own }
        .singleOrNull() ?: return null
    val species = now[PokemonCopies.pokemonId]
    val fromLevel = now[PokemonCopies.level]
    val (level, experience) = Pokedex.levelAfter(species, fromLevel, now[PokemonCopies.experience], gained)
    val evolves = from != to && species == from
    PokemonCopies.update({ own }) {
        it[PokemonCopies.level] = level
        it[PokemonCopies.experience] = experience
        if (evolves) {
            it[pokemonId] = to
            it[PokemonCopies.ability] = ability
        }
    }
    return CopyGrowth(copyId, if (evolves) to else species, from.takeIf { evolves }, gained, fromLevel, level, experience)
}

/**
 * Gives a copy to [userId] in their first free slot, as it is but without the item it holds, which
 * stays with its owner. False when their Boxes are full. Inside a transaction that holds both users
 * only.
 */
fun giveCopy(copyId: Long, userId: Long): Boolean {
    val position = freePositions(userId).firstOrNull() ?: return false
    returnHeldItems(listOf(copyId))
    handOver(copyId, userId, position / BOX_SIZE + 1, position % BOX_SIZE)
    return true
}

/**
 * Swaps the owners of two copies that are in the Boxes, as they are but without the items they hold,
 * which stay with their owners: each one takes the slot of the other. Inside a transaction that holds both users only.
 */
fun swapCopies(userId: Long, copy: PokemonCopy, otherId: Long, other: PokemonCopy) {
    returnHeldItems(listOf(copy.id, other.id))
    // The slots are unique, so one of them steps aside while the other takes its place
    PokemonCopies.update({ PokemonCopies.id eq copy.id }) { it[boxNumber] = SWAP_BOX }
    handOver(other.id, userId, checkNotNull(copy.boxNumber), checkNotNull(copy.boxSlot))
    handOver(copy.id, otherId, checkNotNull(other.boxNumber), checkNotNull(other.boxSlot))
}

private fun handOver(copyId: Long, userId: Long, box: Int, slot: Int) {
    PokemonCopies.update({ PokemonCopies.id eq copyId }) {
        it[PokemonCopies.userId] = userId
        it[boxNumber] = box
        it[boxSlot] = slot
        it[fromFriend] = true
        it[campPlace] = null
    }
}

/** Puts a copy at [level] with no experience inside it, as a Rare Candy leaves it. Inside a transaction only. */
fun setCopyLevel(copyId: Long, level: Int) {
    PokemonCopies.update({ PokemonCopies.id eq copyId }) {
        it[PokemonCopies.level] = level
        it[experience] = 0
    }
}

/** Turns a copy into another species, with the ability it has there. Inside a transaction only. */
fun evolveCopy(copyId: Long, pokemonId: Int, ability: String) {
    PokemonCopies.update({ PokemonCopies.id eq copyId }) {
        it[PokemonCopies.pokemonId] = pokemonId
        it[PokemonCopies.ability] = ability
    }
}

/**
 * Releases every copy of the user, protected ones too, and what they hold is gone: the reset that
 * calls it empties the inventory as well. Inside a transaction only.
 */
fun releaseAllCopies(userId: Long) {
    PokemonCopies.deleteWhere { PokemonCopies.userId eq userId }
}
