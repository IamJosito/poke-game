package dev.pokegame.daycare

import dev.pokegame.captures.PokemonCopy
import dev.pokegame.captures.addHatchlings
import dev.pokegame.captures.copiesWithIds
import dev.pokegame.shinyshop.ShinyCatalog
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
    val twin = text("twin").nullable()
    val wins = integer("wins").default(0)
    val battlesNeeded = integer("battles_needed")

    override val primaryKey = PrimaryKey(pairId)
}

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

/** [mysteryEgg] is null without the upgrade that gives it */
data class DaycareState(val slots: Int, val pairs: List<DaycarePair>, val mysteryEgg: MysteryEgg?)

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
    /** [twin] is the second one of an egg of twins */
    data class Hatched(val born: HatchedPokemon, val twin: HatchedPokemon?, val daycare: DaycareState) : HatchResult

    data object NotFound : HatchResult
    data object NotReady : HatchResult

    /** The egg stays ready */
    data object BoxesFull : HatchResult

    /** As [BoxesFull], for an egg of twins that needs room for the two */
    data object NoRoomForTwins : HatchResult
}

/** One that has just hatched, and what it inherited from whom */
data class HatchedPokemon(val copy: PokemonCopy, val newSpecies: Boolean, val hatchling: Hatchling)

/** The copies of the user left at the daycare. Inside a transaction only. */
fun daycareCopiesOf(userId: Long): Set<Long> = DaycarePairs
    .selectAll()
    .where { DaycarePairs.userId eq userId }
    .flatMapTo(mutableSetOf()) { listOf(it[DaycarePairs.firstCopyId], it[DaycarePairs.secondCopyId]) }

/** Drops every couple of the user and their eggs, the mystery one too. Inside a transaction only. */
fun clearDaycare(userId: Long) {
    DaycarePairs.deleteWhere { DaycarePairs.userId eq userId }
    clearMysteryEgg(userId)
}

/**
 * Counts a battle the user has just won towards every couple: each one gets closer to its egg, or its
 * egg closer to hatching, and a ready egg waits. The mystery egg advances too. It goes inside the
 * transaction that ends the battle, which holds the user's row, so a battle counts once.
 */
fun advanceDaycare(userId: Long, random: Random, shop: ShinyCatalog) {
    val perks = daycarePerksOf(userId, shop)
    advanceMysteryEgg(userId, perks)
    val pairs = DaycarePairs.selectAll().where { DaycarePairs.userId eq userId }.orderBy(DaycarePairs.slot).toList()
    if (pairs.isEmpty()) return
    val eggs = eggsOf(pairs.map { it[DaycarePairs.id] })
    pairs.forEach { pair ->
        val id = pair[DaycarePairs.id]
        val egg = eggs[id]
        val wins = pair[DaycarePairs.wins] + 1
        when {
            egg != null -> if (egg.wins < perks.battlesToHatch(egg.needed)) {
                DaycareEggs.update({ DaycareEggs.pairId eq id }) { it[DaycareEggs.wins] = egg.wins + 1 }
            }
            wins < DaycareRules.BATTLES_FOR_AN_EGG -> DaycarePairs.update({ DaycarePairs.id eq id }) {
                it[DaycarePairs.wins] = wins
            }
            else -> layEgg(
                userId,
                id,
                listOf(pair[DaycarePairs.firstCopyId], pair[DaycarePairs.secondCopyId]),
                perks,
                random,
            )
        }
    }
}

/** What will hatch is decided here, twins too, so nothing done with the ready egg draws it again */
private fun layEgg(userId: Long, pairId: Long, copyIds: List<Long>, perks: DaycarePerks, random: Random) {
    val (first, second) = parentsOf(userId, copyIds)
    // One that has evolved since into a species that breeds with nobody, as Nidorina, lays nothing
    if (breedingBlock(first.asParent(), second.asParent()) != null) return
    val hatchling = breed(first, second, random)
    val twin = if (perks.laysTwins(random)) breed(first, second, random) else null
    DaycareEggs.insert {
        it[DaycareEggs.pairId] = pairId
        it[DaycareEggs.hatchling] = Json.encodeToString(hatchling)
        it[DaycareEggs.twin] = twin?.let { other -> Json.encodeToString(other) }
        it[battlesNeeded] = hatchBattles(hatchling.pokemon.pokemonId)
    }
    DaycarePairs.update({ DaycarePairs.id eq pairId }) { it[wins] = 0 }
}

private fun parentsOf(userId: Long, copyIds: List<Long>): List<PokemonCopy> {
    val copies = copiesWithIds(userId, copyIds).associateBy { it.id }
    return copyIds.map { copies.getValue(it) }
}

/** [needed] are the official battles, before what an upgrade takes off them */
private data class Egg(val hatchling: String, val twin: String?, val wins: Int, val needed: Int)

private fun eggsOf(pairIds: List<Long>): Map<Long, Egg> = DaycareEggs
    .selectAll()
    .where { DaycareEggs.pairId inList pairIds }
    .associate {
        val egg = Egg(
            it[DaycareEggs.hatchling],
            it[DaycareEggs.twin],
            it[DaycareEggs.wins],
            it[DaycareEggs.battlesNeeded],
        )
        it[DaycareEggs.pairId] to egg
    }

/**
 * The couples of the daycare and the mystery egg. [shop] says what the upgrades of a user change,
 * [random] what hatches and [clock] which week it is.
 */
class DaycareRepository(
    private val database: Database,
    private val random: Random = Random.Default,
    private val shop: ShinyCatalog = ShinyCatalog.load(),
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
        val free = (1..daycarePerksOf(userId, shop).slots).firstOrNull { it !in taken } ?: return@query LeaveResult.NoFreeSlot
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
        if (egg == null || egg.wins < daycarePerksOf(userId, shop).battlesToHatch(egg.needed)) {
            return@query HatchResult.NotReady
        }

        val hatchlings = listOfNotNull(egg.hatchling, egg.twin).map { Json.decodeFromString<Hatchling>(it) }
        val born = addHatchlings(userId, hatchlings.map { it.pokemon })
            ?: return@query if (egg.twin == null) HatchResult.BoxesFull else HatchResult.NoRoomForTwins
        DaycareEggs.deleteWhere { DaycareEggs.pairId eq pairId }
        val hatched = born.zip(hatchlings) { one, hatchling -> HatchedPokemon(one.copy, one.newSpecies, hatchling) }
        countMission(userId, WeeklyMission.EGGS, clock.instant())
        settleSpeciesTokens(userId, clock.instant())
        HatchResult.Hatched(hatched.first(), hatched.getOrNull(1), stateOf(userId))
    }

    /** Takes the mystery egg of the week, whose species is drawn now and told to nobody */
    suspend fun takeMysteryEgg(userId: Long): TakeEggResult = query(userId) {
        val refused = takeMysteryEggOf(userId, daycarePerksOf(userId, shop), mysteryWeek(clock), random)
        if (refused == null) TakeEggResult.Taken(stateOf(userId)) else refused
    }

    /** Opens the ready mystery egg into a Box */
    suspend fun hatchMysteryEgg(userId: Long): MysteryHatchResult = query(userId) {
        val species = readyMysterySpecies(userId, daycarePerksOf(userId, shop))
            ?: return@query MysteryHatchResult.NotReady
        val born = addHatchlings(userId, listOf(mysteryHatchling(species, random)))?.single()
            ?: return@query MysteryHatchResult.BoxesFull
        emptyMysteryEgg(userId)
        countMission(userId, WeeklyMission.EGGS, clock.instant())
        settleSpeciesTokens(userId, clock.instant())
        MysteryHatchResult.Hatched(born, stateOf(userId))
    }

    private fun stateOf(userId: Long): DaycareState {
        val perks = daycarePerksOf(userId, shop)
        val rows = DaycarePairs.selectAll()
            .where { DaycarePairs.userId eq userId }
            .orderBy(DaycarePairs.slot to SortOrder.ASC)
            .toList()
        val eggs = eggsOf(rows.map { it[DaycarePairs.id] })
        val pairs = rows.map {
            val id = it[DaycarePairs.id]
            val egg = eggs[id]
            val needed = egg?.let { laid -> perks.battlesToHatch(laid.needed) } ?: DaycareRules.BATTLES_FOR_AN_EGG
            val wins = minOf(egg?.wins ?: it[DaycarePairs.wins], needed)
            val stage = when {
                egg == null -> DaycareStage.BREEDING
                wins < needed -> DaycareStage.INCUBATING
                else -> DaycareStage.READY
            }
            DaycarePair(
                id,
                it[DaycarePairs.slot],
                parentsOf(userId, listOf(it[DaycarePairs.firstCopyId], it[DaycarePairs.secondCopyId])),
                stage,
                wins,
                needed,
            )
        }
        return DaycareState(perks.slots, pairs, mysteryEggOf(userId, perks, mysteryWeek(clock)))
    }

    /** One change at a time for each user, as the captures and the battles do */
    private suspend fun <T> query(userId: Long, block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) {
            Users.select(Users.id).where { Users.id eq userId }.forUpdate().single()
            block()
        }
    }
}
