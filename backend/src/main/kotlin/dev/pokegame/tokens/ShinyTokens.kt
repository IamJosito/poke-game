package dev.pokegame.tokens

import dev.pokegame.captures.speciesCountOf
import dev.pokegame.database.InstantColumnType
import dev.pokegame.gyms.GymDifficulty
import dev.pokegame.gyms.GymLeagues
import dev.pokegame.gyms.beatenLeaders
import dev.pokegame.gyms.timesChampion
import dev.pokegame.wallet.Currency
import dev.pokegame.wallet.changeWallet
import dev.pokegame.wallet.lockWallet
import java.time.DayOfWeek
import java.time.Instant
import java.time.ZoneId
import java.time.temporal.TemporalAdjusters
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.less
import org.jetbrains.exposed.v1.core.plus
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.update

// The ways of getting shiny tokens besides catching shinies and the reputation

/** The missions of a week: reaching its [goal] gives [TOKENS_PER_WEEKLY] at once, with nothing to claim */
enum class WeeklyMission(val id: String, val goal: Int) {
    /** Wild Pokémon caught */
    CATCHES("catch-wild", 30),

    /** Battles won against trainers: those of the zones, gym leaders, the league and the tournament */
    TRAINER_WINS("beat-trainers", 20),

    /** Eggs of the daycare opened */
    EGGS("hatch-eggs", 3),
}

/** What a mission, or winning the tournament for the first time in the week, gives */
const val TOKENS_PER_WEEKLY = 1

/** The source of the weekly token of the Random Tournament */
const val TOURNAMENT_SOURCE = "tournament"

const val TOKENS_PER_MEDAL = 1
const val TOKENS_PER_HARD_MEDAL = 2
const val TOKENS_PER_CHAMPION = 5

/** Every [SPECIES_STEP] species in the Pokédex give [TOKENS_PER_SPECIES_STEP], up to [SPECIES_STEPS] times */
const val SPECIES_STEP = 100
const val SPECIES_STEPS = 6
const val TOKENS_PER_SPECIES_STEP = 3

private val SPAIN = ZoneId.of("Europe/Madrid")

/** The week [now] falls in, as the date of its Monday: weeks start on Monday at 00:00 in Spain */
fun tokenWeek(now: Instant): String =
    now.atZone(SPAIN).toLocalDate().with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).toString()

private object Claims : Table("shiny_token_claims") {
    val userId = long("user_id")
    val sourceId = varchar("source", 32)
    val period = varchar("period", 10)
    val claimedAt = registerColumn("claimed_at", InstantColumnType())
    override val primaryKey = PrimaryKey(userId, sourceId, period)
}

private object Progress : Table("weekly_mission_progress") {
    val userId = long("user_id")
    val mission = varchar("mission", 32)
    val week = varchar("week", 10)
    val progress = integer("progress")
    override val primaryKey = PrimaryKey(userId, mission, week)
}

/**
 * Gives [tokens] to the user unless [source] has already given them in that [period], which is empty for what is
 * given only once. The wallet is locked first, so of two requests at once only one pays. A new weekly source only
 * needs to call this with [tokenWeek]. Inside a transaction only.
 */
fun claimTokens(userId: Long, source: String, period: String, tokens: Int, now: Instant) {
    lockWallet(userId)
    val first = Claims.insertIgnore {
        it[Claims.userId] = userId
        it[sourceId] = source
        it[Claims.period] = period
        it[claimedAt] = now
    }.insertedCount > 0
    if (first) changeWallet(userId, Currency.SHINY_TOKENS, tokens.toLong(), give = true)
}

/** The one-time sources that have already paid. Inside a transaction only. */
private fun claimedOnce(userId: Long): Set<String> = Claims
    .select(Claims.sourceId)
    .where { (Claims.userId eq userId) and (Claims.period eq "") }
    .map { it[Claims.sourceId] }
    .toSet()

/** Whether [source] has already paid in that [period]. Inside a transaction only. */
fun hasClaimed(userId: Long, source: String, period: String): Boolean = Claims
    .select(Claims.sourceId)
    .where { (Claims.userId eq userId) and (Claims.sourceId eq source) and (Claims.period eq period) }
    .any()

/** Gives what the species of the Pokédex have earned and not paid yet. Inside a transaction only. */
fun settleSpeciesTokens(userId: Long, now: Instant) {
    val claimed = claimedOnce(userId)
    val pending = (1..SPECIES_STEPS).map { it * SPECIES_STEP }.filter { "species-$it" !in claimed }
    if (pending.isEmpty()) return
    val species = speciesCountOf(userId)
    pending.filter { it <= species }.forEach { claimTokens(userId, "species-$it", "", TOKENS_PER_SPECIES_STEP, now) }
}

/**
 * Gives every one-time token the user has earned and not been paid yet: medals, being Champion and species. It is
 * asked for after what can earn one and when the tokens are read, which is how those who already had it before
 * these tokens existed get them. Inside a transaction only.
 */
fun settleTokens(userId: Long, gyms: GymLeagues, now: Instant) {
    val claimed = claimedOnce(userId)
    for (difficulty in GymDifficulty.entries) {
        val perMedal = if (difficulty == GymDifficulty.HARD) TOKENS_PER_HARD_MEDAL else TOKENS_PER_MEDAL
        gyms[difficulty].medals(beatenLeaders(userId, difficulty))
            .sorted()
            .map { "medal-${difficulty.id}-$it" }
            .filter { it !in claimed }
            .forEach { claimTokens(userId, it, "", perMedal, now) }
        val champion = "champion-${difficulty.id}"
        if (champion !in claimed && timesChampion(userId, difficulty) > 0) {
            claimTokens(userId, champion, "", TOKENS_PER_CHAMPION, now)
        }
    }
    settleSpeciesTokens(userId, now)
}

/**
 * Counts one more towards [mission] in the week of [now] and pays it when it reaches its goal. It goes inside the
 * transaction of what is counted, which holds the user's row, so that counts once.
 */
fun countMission(userId: Long, mission: WeeklyMission, now: Instant) {
    val week = tokenWeek(now)
    Progress.insertIgnore {
        it[Progress.userId] = userId
        it[Progress.mission] = mission.id
        it[Progress.week] = week
        it[progress] = 0
    }
    val own = (Progress.userId eq userId) and (Progress.mission eq mission.id) and (Progress.week eq week)
    Progress.update({ own and (Progress.progress less mission.goal) }) { it[progress] = progress + 1 }
    if (missionProgress(userId, week)[mission] == mission.goal) {
        claimTokens(userId, mission.id, week, TOKENS_PER_WEEKLY, now)
    }
}

/** How far the user is in each mission of that [week]. Inside a transaction only. */
fun missionProgress(userId: Long, week: String): Map<WeeklyMission, Int> {
    val done = Progress
        .select(Progress.mission, Progress.progress)
        .where { (Progress.userId eq userId) and (Progress.week eq week) }
        .associate { it[Progress.mission] to it[Progress.progress] }
    return WeeklyMission.entries.associateWith { done[it.id] ?: 0 }
}

/** Forgets what was counted and paid, for the reset of an account. Inside a transaction only. */
fun forgetShinyTokens(userId: Long) {
    Claims.deleteWhere { Claims.userId eq userId }
    Progress.deleteWhere { Progress.userId eq userId }
}
