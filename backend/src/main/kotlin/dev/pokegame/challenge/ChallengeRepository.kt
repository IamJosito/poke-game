package dev.pokegame.challenge

import dev.pokegame.battle.BattleConfig
import dev.pokegame.captures.NewPokemon
import dev.pokegame.captures.copiesOfUser
import dev.pokegame.gyms.GymDifficulty
import dev.pokegame.gyms.GymLeader
import dev.pokegame.gyms.GymLeagues
import dev.pokegame.gyms.Gyms
import dev.pokegame.gyms.beatenLeaders
import dev.pokegame.gyms.toResponse
import dev.pokegame.shinyshop.hasShinyUpgrade
import dev.pokegame.tokens.hasClaimed
import dev.pokegame.tokens.tokenWeek
import dev.pokegame.users.Users
import java.time.Clock
import java.time.Instant
import kotlin.random.Random
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction

/** The id of the upgrade of the shiny shop, and the source of its token */
const val WEEKLY_CHALLENGE = "weekly-challenge"

private object Challenges : Table("weekly_challenges") {
    val userId = long("user_id")
    val week = varchar("week", 10)
    val leader = varchar("leader", 20)
    val team = text("team")
    override val primaryKey = PrimaryKey(userId, week)
}

/** The challenge of a [week]: who is fought, with which [team], and whether its token has been won */
data class WeeklyChallenge(val week: String, val leader: GymLeader, val team: List<NewPokemon>, val won: Boolean)

/**
 * The challenge of the week of [now], drawn the first time it is asked for and the same from then on; null without
 * the upgrade. The leader is one of [gyms], the normal ones, among those of the medals the user has open, and their
 * team is at the level of the best Pokémon of the user. Inside a transaction that holds the user only.
 */
fun weeklyChallengeOf(userId: Long, gyms: Gyms, now: Instant, random: Random): WeeklyChallenge? {
    if (!hasShinyUpgrade(userId, WEEKLY_CHALLENGE)) return null
    val week = tokenWeek(now)
    val won = hasClaimed(userId, WEEKLY_CHALLENGE, week)
    val saved = Challenges.selectAll()
        .where { (Challenges.userId eq userId) and (Challenges.week eq week) }
        .singleOrNull()
    if (saved != null) {
        val leader = checkNotNull(gyms.leader(saved[Challenges.leader]))
        return WeeklyChallenge(week, leader, Json.decodeFromString(saved[Challenges.team]), won)
    }
    val medals = gyms.medals(beatenLeaders(userId, GymDifficulty.NORMAL))
    val leader = gyms.leaders.filter { Gyms.isOpen(it.medal, medals) }.random(random)
    val team = challengeTeam(leader.type, leader.team.size, levelOf(userId), random)
    Challenges.deleteWhere { Challenges.userId eq userId }
    Challenges.insert {
        it[Challenges.userId] = userId
        it[Challenges.week] = week
        it[Challenges.leader] = leader.id
        it[Challenges.team] = Json.encodeToString(team)
    }
    return WeeklyChallenge(week, leader, team, won)
}

/** The average of the best Pokémon of the user, as many as fit in a team, so that it cannot be lowered by choosing */
private fun levelOf(userId: Long): Int {
    val levels = copiesOfUser(userId).map { it.level }.sortedDescending().take(BattleConfig.TEAM_SIZE)
    return if (levels.isEmpty()) 1 else (levels.sum() + levels.size / 2) / levels.size
}

/** Forgets the challenge drawn, for the reset of an account. Inside a transaction only. */
fun forgetWeeklyChallenge(userId: Long) {
    Challenges.deleteWhere { Challenges.userId eq userId }
}

class WeeklyChallengeRepository(
    private val database: Database,
    private val gyms: GymLeagues,
    private val random: Random,
    private val clock: Clock,
) {
    suspend fun current(userId: Long): ChallengeResponse? = withContext(Dispatchers.IO) {
        transaction(database) {
            // Two requests at once must not draw two of them
            Users.select(Users.id).where { Users.id eq userId }.forUpdate().single()
            val normal = gyms[GymDifficulty.NORMAL]
            weeklyChallengeOf(userId, normal, clock.instant(), random)?.let { (_, leader, team, won) ->
                ChallengeResponse(
                    leader.id,
                    leader.type,
                    leader.region,
                    team.minOf { it.level },
                    team.maxOf { it.level },
                    team.size,
                    won,
                    normal.reward(leader, firstWin = false).toResponse(),
                )
            }
        }
    }
}
