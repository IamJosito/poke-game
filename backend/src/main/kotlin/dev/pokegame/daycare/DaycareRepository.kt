package dev.pokegame.daycare

import dev.pokegame.captures.PokemonCopy
import dev.pokegame.captures.addHatchling
import dev.pokegame.captures.copiesWithIds
import dev.pokegame.tokens.WeeklyMission
import dev.pokegame.tokens.countMission
import dev.pokegame.tokens.settleSpeciesTokens
import dev.pokegame.users.Users
import java.time.Clock
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import kotlin.random.Random

private object DaycarePairs : Table("daycare_pairs") {
    val id = long("id").autoIncrement()
    val userId = long("user_id")
    val slot = integer("slot")
    val firstCopyId = long("first_copy_id")
    val secondCopyId = long("second_copy_id")
    val wins = integer("wins").default(0)

    override val primaryKey = PrimaryKey(id)
}

private object DaycareEggs : Table("daycare_eggs") {
    val pairId = long("pair_id")
    val hatchling = text("hatchling")
    val wins = integer("wins").default(0)
    val battlesNeeded = integer("battles_needed")

    override val primaryKey = PrimaryKey(pairId)
}

/** The couples a user can leave. The one place that says it: an upgrade changes it here */
fun daycareSlotsOf(@Suppress("UNUSED_PARAMETER") userId: Long): Int = DaycareRules.BASE_SLOTS

/** Where a couple is: waiting for its egg, hatching it, or with it ready to open */
enum class DaycareStage { BREEDING, INCUBATING, READY }

/** [wins] of the [needed] battles of its stage */
data class DaycarePair(
    val id: Long,
    val slot: Int,
    val parents: List<PokemonCopy>,
    val stage: DaycareStage,
    val wins: Int,
    val needed: Int,
)

data class DaycareState(val slots: Int, val pairs: List<DaycarePair>)

sealed interface LeaveResult {
    data class Left(val daycare: DaycareState) : LeaveResult
    data object NotFound : LeaveResult
    data object NoFreeSlot : LeaveResult

    /** On the farm or already at the daycare */
    data object Busy : LeaveResult
    data object InTeam : LeaveResult
    data object Reserved : LeaveResult
    data class Incompatible(val block: BreedingBlock) : LeaveResult
}

sealed interface HatchResult {
    data class Hatched(
        val copy: PokemonCopy,
        val newSpecies: Boolean,
        val hatchling: Hatchling,
        val daycare: DaycareState,
    ) : HatchResult

    data object NotFound : HatchResult
    data object NotReady : HatchResult

    /** The egg stays ready */
    data object BoxesFull : HatchResult
}

/** The copies of the user left at the daycare. Inside a transaction only. */
fun daycareCopiesOf(userId: Long): Set<Long> = DaycarePairs
    .selectAll()
    .where { DaycarePairs.userId eq userId }
    .flatMapTo(mutableSetOf()) { listOf(it[DaycarePairs.firstCopyId], it[DaycarePairs.secondCopyId]) }

/** Drops every couple of the user and their eggs. Inside a transaction only. */
fun clearDaycare(userId: Long) {
    DaycarePairs.deleteWhere { DaycarePairs.userId eq userId }
}

/**
 * Counts a battle the user has just won towards every couple: each one gets closer to its egg, or its
 * egg closer to hatching, and a ready egg waits. It goes inside the transaction that ends the battle,
 * which holds the user's row, so a battle counts once.
 */
fun advanceDaycare(userId: Long, random: Random) {
    val pairs = DaycarePairs.selectAll().where { DaycarePairs.userId eq userId }.orderBy(DaycarePairs.slot).toList()
    if (pairs.isEmpty()) return
    val eggs = eggsOf(pairs.map { it[DaycarePairs.id] })
    pairs.forEach { pair ->
        val id = pair[DaycarePairs.id]
        val egg = eggs[id]
        val wins = pair[DaycarePairs.wins] + 1
        when {
            egg != null -> if (egg.wins < egg.needed) {
                DaycareEggs.update({ DaycareEggs.pairId eq id }) { it[DaycareEggs.wins] = egg.wins + 1 }
            }
            wins < DaycareRules.BATTLES_FOR_AN_EGG -> DaycarePairs.update({ DaycarePairs.id eq id }) {
                it[DaycarePairs.wins] = wins
            }
            else -> layEgg(userId, id, listOf(pair[DaycarePairs.firstCopyId], pair[DaycarePairs.secondCopyId]), random)
        }
    }
}

private fun layEgg(userId: Long, pairId: Long, copyIds: List<Long>, random: Random) {
    val (first, second) = parentsOf(userId, copyIds)
    // One that has evolved since into a species that breeds with nobody, as Nidorina, lays nothing
    if (breedingBlock(first.asParent(), second.asParent()) != null) return
    val hatchling = breed(first, second, random)
    DaycareEggs.insert {
        it[DaycareEggs.pairId] = pairId
        it[DaycareEggs.hatchling] = Json.encodeToString(hatchling)
        it[battlesNeeded] = hatchBattles(hatchling.pokemon.pokemonId)
    }
    DaycarePairs.update({ DaycarePairs.id eq pairId }) { it[wins] = 0 }
}

private fun parentsOf(userId: Long, copyIds: List<Long>): List<PokemonCopy> {
    val copies = copiesWithIds(userId, copyIds).associateBy { it.id }
    return copyIds.map { copies.getValue(it) }
}

private data class Egg(val hatchling: String, val wins: Int, val needed: Int)

private fun eggsOf(pairIds: List<Long>): Map<Long, Egg> = DaycareEggs
    .selectAll()
    .where { DaycareEggs.pairId inList pairIds }
    .associate {
        it[DaycareEggs.pairId] to Egg(it[DaycareEggs.hatchling], it[DaycareEggs.wins], it[DaycareEggs.battlesNeeded])
    }

/** The couples of the daycare. [slots] says how many a user may leave, and [random] what hatches. */
class DaycareRepository(
    private val database: Database,
    private val random: Random = Random.Default,
    private val slots: (Long) -> Int = ::daycareSlotsOf,
    private val clock: Clock = Clock.systemUTC(),
) {
    suspend fun daycare(userId: Long): DaycareState = query(userId) { stateOf(userId) }

    /** Leaves the two as a couple in the first free slot */
    suspend fun leave(userId: Long, firstId: Long, secondId: Long): LeaveResult = query(userId) {
        val copies = copiesWithIds(userId, listOf(firstId, secondId))
        if (copies.size != 2) return@query LeaveResult.NotFound
        if (copies.any { it.working }) return@query LeaveResult.Busy
        if (copies.any { it.teamSlot != null }) return@query LeaveResult.InTeam
        if (copies.any { it.reserved }) return@query LeaveResult.Reserved
        val (first, second) = parentsOf(userId, listOf(firstId, secondId))
        breedingBlock(first.asParent(), second.asParent())?.let { return@query LeaveResult.Incompatible(it) }

        val taken = DaycarePairs.selectAll().where { DaycarePairs.userId eq userId }.map { it[DaycarePairs.slot] }
        val free = (1..slots(userId)).firstOrNull { it !in taken } ?: return@query LeaveResult.NoFreeSlot
        DaycarePairs.insert {
            it[DaycarePairs.userId] = userId
            it[slot] = free
            it[firstCopyId] = firstId
            it[secondCopyId] = secondId
        }
        LeaveResult.Left(stateOf(userId))
    }

    /** Takes the couple back, losing its egg and what it had counted; null when there is no such couple */
    suspend fun takeBack(userId: Long, pairId: Long): DaycareState? = query(userId) {
        val gone = DaycarePairs.deleteWhere { (DaycarePairs.id eq pairId) and (DaycarePairs.userId eq userId) }
        if (gone == 0) null else stateOf(userId)
    }

    /** Opens a ready egg into a Box; the couple starts over */
    suspend fun hatch(userId: Long, pairId: Long): HatchResult = query(userId) {
        DaycarePairs.selectAll()
            .where { (DaycarePairs.id eq pairId) and (DaycarePairs.userId eq userId) }
            .singleOrNull() ?: return@query HatchResult.NotFound
        val egg = eggsOf(listOf(pairId))[pairId]
        if (egg == null || egg.wins < egg.needed) return@query HatchResult.NotReady

        val hatchling = Json.decodeFromString<Hatchling>(egg.hatchling)
        val born = addHatchling(userId, hatchling.pokemon) ?: return@query HatchResult.BoxesFull
        DaycareEggs.deleteWhere { DaycareEggs.pairId eq pairId }
        countMission(userId, WeeklyMission.EGGS, clock.instant())
        settleSpeciesTokens(userId, clock.instant())
        HatchResult.Hatched(born.copy, born.newSpecies, hatchling, stateOf(userId))
    }

    private fun stateOf(userId: Long): DaycareState {
        val rows = DaycarePairs.selectAll()
            .where { DaycarePairs.userId eq userId }
            .orderBy(DaycarePairs.slot to SortOrder.ASC)
            .toList()
        val eggs = eggsOf(rows.map { it[DaycarePairs.id] })
        val pairs = rows.map {
            val id = it[DaycarePairs.id]
            val egg = eggs[id]
            val stage = when {
                egg == null -> DaycareStage.BREEDING
                egg.wins < egg.needed -> DaycareStage.INCUBATING
                else -> DaycareStage.READY
            }
            DaycarePair(
                id,
                it[DaycarePairs.slot],
                parentsOf(userId, listOf(it[DaycarePairs.firstCopyId], it[DaycarePairs.secondCopyId])),
                stage,
                egg?.wins ?: it[DaycarePairs.wins],
                egg?.needed ?: DaycareRules.BATTLES_FOR_AN_EGG,
            )
        }
        return DaycareState(slots(userId), pairs)
    }

    /** One change at a time for each user, as the captures and the battles do */
    private suspend fun <T> query(userId: Long, block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) {
            Users.select(Users.id).where { Users.id eq userId }.forUpdate().single()
            block()
        }
    }
}
