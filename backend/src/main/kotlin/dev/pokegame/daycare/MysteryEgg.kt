package dev.pokegame.daycare

import dev.pokegame.captures.Born
import dev.pokegame.captures.NewPokemon
import dev.pokegame.captures.newHatchling
import dev.pokegame.captures.ownedSpeciesOf
import dev.pokegame.pokedex.Pokedex
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.update
import java.time.Clock
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.ZoneId
import java.time.temporal.TemporalAdjusters
import kotlin.random.Random

// The mystery egg of the shiny token shop: one a week, of a species the user is missing. It is not of a
// couple, takes none of their places and never brings twins.

private object MysteryEggs : Table("mystery_eggs") {
    val userId = long("user_id")
    val week = varchar("week", 10)
    val taken = integer("taken")
    val speciesId = integer("species_id").nullable()
    val wins = integer("wins").default(0)

    override val primaryKey = PrimaryKey(userId)
}

/** Where the weeks of the mystery egg start and end */
private val SPAIN: ZoneId = ZoneId.of("Europe/Madrid")

/** The week of now, named by its Monday, which starts at 00:00 in Spain */
fun mysteryWeek(clock: Clock): LocalDate =
    clock.instant().atZone(SPAIN).toLocalDate().with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))

/**
 * Every species an egg of the daycare can give but the legendary and mythical ones: what a Ditto shows
 * each one lays, so no evolution, Ditto or Unown is among them.
 */
internal val EGG_SPECIES: List<Int> by lazy {
    Pokedex.species
        .flatMap { offspringSpecies(Parent(it.id, null), Parent(DaycareRules.DITTO, null)) }
        .distinct()
        .filterNot { Pokedex.species(it).legendary }
}

/** [WAITING] for the next Monday, or [COMPLETE] when no species of an egg is missing */
enum class MysteryEggStage { AVAILABLE, INCUBATING, READY, WAITING, COMPLETE }

/** [wins] of the [needed] battles to open it, both 0 while there is no egg */
data class MysteryEgg(val stage: MysteryEggStage, val wins: Int = 0, val needed: Int = 0)

sealed interface TakeEggResult {
    data class Taken(val daycare: DaycareState) : TakeEggResult
    data object NotOwned : TakeEggResult

    /** One is held already, or those of the week are taken */
    data object NotAvailable : TakeEggResult
    data object NothingMissing : TakeEggResult
}

sealed interface MysteryHatchResult {
    data class Hatched(val born: Born, val daycare: DaycareState) : MysteryHatchResult
    data object NotReady : MysteryHatchResult

    /** The egg stays ready */
    data object BoxesFull : MysteryHatchResult
}

private data class Held(val week: LocalDate, val taken: Int, val species: Int?, val wins: Int)

private fun rowOf(userId: Long): Held? = MysteryEggs.selectAll()
    .where { MysteryEggs.userId eq userId }
    .singleOrNull()
    ?.let { Held(LocalDate.parse(it[MysteryEggs.week]), it[MysteryEggs.taken], it[MysteryEggs.speciesId], it[MysteryEggs.wins]) }

private fun missingSpecies(userId: Long): List<Int> {
    val owned = ownedSpeciesOf(userId)
    return EGG_SPECIES.filterNot { it in owned }
}

/** The eggs of [week] already taken, none of another week */
private fun Held?.takenIn(week: LocalDate): Int = if (this?.week == week) taken else 0

/** What the daycare shows of it, null without the upgrade. Inside a transaction only. */
fun mysteryEggOf(userId: Long, perks: DaycarePerks, week: LocalDate): MysteryEgg? {
    if (perks.mysteryEggsPerWeek == 0) return null
    val row = rowOf(userId)
    val species = row?.species
    if (species != null) {
        val needed = perks.battlesToHatch(hatchBattles(species))
        val wins = minOf(row.wins, needed)
        return MysteryEgg(if (wins < needed) MysteryEggStage.INCUBATING else MysteryEggStage.READY, wins, needed)
    }
    return MysteryEgg(
        when {
            row.takenIn(week) >= perks.mysteryEggsPerWeek -> MysteryEggStage.WAITING
            missingSpecies(userId).isEmpty() -> MysteryEggStage.COMPLETE
            else -> MysteryEggStage.AVAILABLE
        },
    )
}

/**
 * Takes an egg of [week], unless one is held: they do not pile up. Answers why not, or null when it is
 * taken. Inside a transaction that holds the user's row only.
 */
fun takeMysteryEggOf(userId: Long, perks: DaycarePerks, week: LocalDate, random: Random): TakeEggResult? {
    if (perks.mysteryEggsPerWeek == 0) return TakeEggResult.NotOwned
    val row = rowOf(userId)
    if (row?.species != null || row.takenIn(week) >= perks.mysteryEggsPerWeek) return TakeEggResult.NotAvailable
    val missing = missingSpecies(userId)
    if (missing.isEmpty()) return TakeEggResult.NothingMissing
    val species = missing.random(random)
    val taken = row.takenIn(week) + 1
    if (row == null) {
        MysteryEggs.insert {
            it[MysteryEggs.userId] = userId
            it[MysteryEggs.week] = week.toString()
            it[MysteryEggs.taken] = taken
            it[speciesId] = species
        }
    } else {
        MysteryEggs.update({ MysteryEggs.userId eq userId }) {
            it[MysteryEggs.week] = week.toString()
            it[MysteryEggs.taken] = taken
            it[speciesId] = species
            it[wins] = 0
        }
    }
    return null
}

/** Counts a won battle towards the egg held, until it is ready. Inside a transaction only. */
fun advanceMysteryEgg(userId: Long, perks: DaycarePerks) {
    val row = rowOf(userId) ?: return
    val species = row.species ?: return
    if (row.wins < perks.battlesToHatch(hatchBattles(species))) {
        MysteryEggs.update({ MysteryEggs.userId eq userId }) { it[wins] = row.wins + 1 }
    }
}

/** The species of the egg held if it is ready to open, or null. Inside a transaction only. */
fun readyMysterySpecies(userId: Long, perks: DaycarePerks): Int? {
    val row = rowOf(userId) ?: return null
    return row.species?.takeIf { row.wins >= perks.battlesToHatch(hatchBattles(it)) }
}

/** A level 1 one with no parents: shiny as often as with two that are not, whatever the other upgrades say */
fun mysteryHatchling(species: Int, random: Random): NewPokemon =
    newHatchling(species, random.nextInt(100) < DaycareRules.SHINY_CHANCES.first(), random)

/** Once opened, the week it was taken in stays counted. Inside a transaction only. */
fun emptyMysteryEgg(userId: Long) {
    MysteryEggs.update({ MysteryEggs.userId eq userId }) {
        it[speciesId] = null
        it[wins] = 0
    }
}

/** Inside a transaction only. */
fun clearMysteryEgg(userId: Long) {
    MysteryEggs.deleteWhere { MysteryEggs.userId eq userId }
}
