package dev.pokegame.gyms

import dev.pokegame.battle.BattleRepository
import dev.pokegame.battle.EatenBerryResponse
import dev.pokegame.battle.respondCoded
import dev.pokegame.battle.respondNoRun
import dev.pokegame.battle.respondRefused
import dev.pokegame.battle.toResponse
import dev.pokegame.captures.CopyResponse
import dev.pokegame.challenge.ChallengeResponse
import dev.pokegame.challenge.WeeklyChallengeRepository
import dev.pokegame.captures.toResponse
import dev.pokegame.reputation.ReputationBoost
import dev.pokegame.reputation.earnedReputation
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable

/** The item to hold a first win gives; [money] is what was paid for it instead as the user already had one */
@Serializable
data class GymItemResponse(val id: String, val money: Long? = null)

/** What beating a leader pays, apart from the experience */
@Serializable
data class GymRewardResponse(val money: Int, val reputation: Int, val item: GymItemResponse?)

/** With the reputation a win would give now, for the tables that tell what each one pays */
private fun GymReward.boosted(user: GymStanding) =
    copy(reputation = earnedReputation(reputation, user.boost, bonusPercent = user.fame))

fun GymReward.toResponse(paid: Long? = null) =
    GymRewardResponse(money, reputation, itemId?.let { GymItemResponse(it, paid) })

/** A leader for the list: who is in their team is only seen by fighting it. */
@Serializable
data class LeaderResponse(
    val id: String,
    val type: String,
    val region: String,
    val minLevel: Int,
    val maxLevel: Int,
    val requiredLevel: Int,
    val teamSize: Int,
    val beaten: Boolean,
    val firstReward: GymRewardResponse,
    val repeatReward: GymRewardResponse,
)

/** The leaders of a [medal], from the weakest to the strongest; it is [won] by beating any of them */
@Serializable
data class TierResponse(val medal: Int, val open: Boolean, val won: Boolean, val leaders: List<LeaderResponse>)

/** One of those drawn for the league; [type] is null when their team is of several */
@Serializable
data class LeagueRivalResponse(val id: String, val type: String?, val region: String, val champion: Boolean)

/** An entry in the Hall of Fame: who was beaten, in order, and the team as it was */
@Serializable
data class HallEntryResponse(val enteredAt: String, val rivals: List<LeagueRivalResponse>, val team: List<HallPokemon>)

/**
 * The five battles the user is in the middle of. [team] are the copies chosen that are still theirs, [wins] the
 * battles won and [battle] tells whether the next one is halfway. When it cannot start as things are, [blocked]
 * tells why.
 */
@Serializable
data class LeagueRunResponse(
    val rivals: List<LeagueRivalResponse>,
    val team: List<CopyResponse>,
    val wins: Int,
    val battle: Boolean,
    val blocked: TeamProblem?,
)

/** What the league pays: the money of each one of the [battles] before the Champion, and the rest by beating them */
@Serializable
data class LeagueRewardResponse(
    val battles: List<Int>,
    val money: Int,
    val reputation: Int,
    val item: GymItemResponse?,
)

/** The Elite Four and the Champion; [beaten] is how many times */
@Serializable
data class EliteResponse(
    val open: Boolean,
    val requiredLevel: Int,
    val beaten: Int,
    val run: LeagueRunResponse?,
    val firstReward: LeagueRewardResponse,
    val repeatReward: LeagueRewardResponse,
)

/**
 * A difficulty: the [medals] won, all of its leaders and the [league] that comes after them. [open] is only told of
 * the one that has to be opened, and while it is not neither is any of its medals.
 */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class LeagueResponse(
    val medals: List<Int>,
    val tiers: List<TierResponse>,
    val league: EliteResponse,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val open: Boolean? = null,
)

/** Without a [difficulty] it is the normal one */
@Serializable
data class EnterLeagueRequest(val team: List<Long> = emptyList(), val difficulty: String? = null)

/** What leaving the league gives back: the berries eaten in the battle there was halfway */
@Serializable
data class LeaveLeagueResponse(val berries: List<EatenBerryResponse>)

fun LeagueRival.toResponse(league: League) = LeagueRivalResponse(id, type, region, league.isChampion(this))

fun HallEntry.toResponse(league: League) =
    HallEntryResponse(enteredAt.toString(), rivals.map { it.toResponse(league) }, team)

private fun RunStanding.toResponse(league: League) = LeagueRunResponse(
    run.rivals.map { it.toResponse(league) },
    team.map { it.toResponse() },
    run.wins,
    battle,
    blocked,
)

private fun League.rewards(firstWin: Boolean, user: GymStanding): LeagueRewardResponse {
    val champion = reward(LEAGUE_BATTLES, firstWin).boosted(user).toResponse()
    val battles = (1..ELITE_RIVALS).map { reward(it, firstWin).money }
    return LeagueRewardResponse(battles, champion.money, champion.reputation, champion.item)
}

@Serializable
data class GymsResponse(
    val normal: LeagueResponse,
    val hard: LeagueResponse,
    /** Only with its upgrade of the shiny shop */
    @OptIn(ExperimentalSerializationApi::class)
    @EncodeDefault(EncodeDefault.Mode.NEVER) val weekly: ChallengeResponse? = null,
)

/** How the user is in these gyms; [open] is null for those that always are */
private fun Gyms.standing(user: GymStanding, open: Boolean? = null): LeagueResponse {
    val beaten = user.beaten
    val medals = medals(beaten)
    return LeagueResponse(
        medals.sorted(),
        (1..MEDALS).map { medal ->
            TierResponse(
                medal,
                open = open != false && Gyms.isOpen(medal, medals),
                won = medal in medals,
                leadersOf(medal).map {
                    LeaderResponse(
                        it.id,
                        it.type,
                        it.region,
                        it.minLevel,
                        it.maxLevel,
                        requiredLevel(it),
                        it.team.size,
                        beaten = it.id in beaten,
                        reward(it, firstWin = true).boosted(user).toResponse(),
                        reward(it, firstWin = false).boosted(user).toResponse(),
                    )
                },
            )
        },
        EliteResponse(
            open = medals.size == MEDALS,
            league.requiredLevel,
            user.times,
            user.run?.toResponse(league),
            league.rewards(firstWin = true, user),
            league.rewards(firstWin = false, user),
        ),
        open,
    )
}

/** The difficulty of that [id], the normal one without any; null when there is no such one, which has already been answered */
internal suspend fun ApplicationCall.gymDifficulty(id: String?): GymDifficulty? {
    val difficulty = if (id == null) GymDifficulty.NORMAL else GymDifficulty.of(id)
    if (difficulty == null) respondCoded(HttpStatusCode.BadRequest, "difficulty must be normal or hard", "NO_DIFFICULTY")
    return difficulty
}

/** The gym leaders and the league for an account, in both difficulties; visitors do not fight. */
fun Route.gymRoutes(
    repository: GymRepository,
    battles: BattleRepository,
    challenges: WeeklyChallengeRepository,
    gyms: GymLeagues,
    sessions: SessionRepository,
) {
    get("/api/gyms") {
        val userId = call.requireUserId(sessions) ?: return@get
        val normal = gyms[GymDifficulty.NORMAL].standing(repository.standing(userId, GymDifficulty.NORMAL))
        val hard = gyms[GymDifficulty.HARD]
            .standing(repository.standing(userId, GymDifficulty.HARD), open = normal.medals.size == MEDALS)
        call.respond(GymsResponse(normal, hard, challenges.current(userId)))
    }

    route("/api/gyms/league") {
        post {
            val userId = call.requireUserId(sessions) ?: return@post
            val request = runCatching { call.receive<EnterLeagueRequest>() }.getOrDefault(EnterLeagueRequest())
            val difficulty = call.gymDifficulty(request.difficulty) ?: return@post
            battles.enterLeague(userId, request.team, difficulty)?.let { return@post call.respondRefused(it) }
            // Another request may have left it in the meantime
            val run = repository.standing(userId, difficulty).run ?: return@post call.respondNoRun()
            call.respond(HttpStatusCode.Created, run.toResponse(gyms[difficulty].league))
        }

        delete {
            val userId = call.requireUserId(sessions) ?: return@delete
            val difficulty = call.gymDifficulty(call.request.queryParameters["difficulty"]) ?: return@delete
            val berries = battles.leaveLeague(userId, difficulty) ?: return@delete call.respondNoRun()
            call.respond(LeaveLeagueResponse(berries.map { it.toResponse() }))
        }
    }
}
