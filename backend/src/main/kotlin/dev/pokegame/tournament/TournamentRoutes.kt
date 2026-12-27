package dev.pokegame.tournament

import dev.pokegame.battle.BattleRepository
import dev.pokegame.battle.CombatantResponse
import dev.pokegame.battle.TrainerCategory
import dev.pokegame.battle.lentTeamResponse
import dev.pokegame.battle.respondNoTournament
import dev.pokegame.battle.respondRefused
import dev.pokegame.gyms.MEDALS
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.http.HttpStatusCode
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable

/**
 * The rare item of the final. Before winning it nobody knows which one it is, so [id] is null. It is also null when the
 * user has them all, and then [money] is what is paid instead.
 */
@Serializable
data class TournamentItemResponse(val id: String?, val money: Long?)

/** What winning the tournament would give the user now */
@Serializable
data class TournamentWinResponse(val money: Int, val reputation: Int, val item: TournamentItemResponse)

/** The money of the three [rounds] before the final, and what the final gives */
@Serializable
data class TournamentRewardsResponse(val rounds: List<Int>, val win: TournamentWinResponse)

/**
 * One of the 16; the [category] is null only for the [player]. [woman] tells which sprite and name of the class it has,
 * if it has two.
 */
@Serializable
data class EntrantResponse(
    val index: Int,
    val name: String,
    val category: TrainerCategory?,
    val woman: Boolean,
    val player: Boolean,
    val out: Boolean,
)

/** [rival] is the index of who comes next and [battle] tells whether that one is halfway */
@Serializable
data class TournamentRunResponse(
    val round: Int,
    val entrants: List<EntrantResponse>,
    val bracket: List<List<BracketBattle>>,
    val rival: Int,
    val team: List<CombatantResponse>,
    val earned: Int,
    val battle: Boolean,
)

@Serializable
data class TournamentResponse(
    val open: Boolean,
    val medals: Int,
    val rewards: TournamentRewardsResponse,
    val run: TournamentRunResponse?,
)

/** How a battle of the tournament, or all of it when it is left, ended; [item] is only there for the [champion] */
@Serializable
data class TournamentEndResponse(
    val won: Boolean,
    val round: Int,
    val champion: Boolean,
    val money: Int,
    val earned: Int,
    val item: TournamentItemResponse?,
    val bracket: List<List<BracketBattle>>,
)

fun TournamentEnd.toResponse() = TournamentEndResponse(
    won,
    round,
    champion,
    money,
    earned,
    item?.let { TournamentItemResponse(it.itemId, it.money) },
    bracket,
)

private fun TournamentStanding.toRunResponse(): TournamentRunResponse? = run?.let { run ->
    TournamentRunResponse(
        run.round,
        run.entrants.mapIndexed { index, it ->
            EntrantResponse(index, it.name ?: name, it.category, it.woman, index == PLAYER, run.isOut(index))
        },
        run.bracket,
        run.rival,
        lentTeamResponse(run.entrants[PLAYER].team),
        run.earned,
        battle,
    )
}

/** The Torneo Random of an account; its battles are those of `/api/battles` in the mode `tournament`. */
fun Route.tournamentRoutes(
    repository: TournamentRepository,
    battles: BattleRepository,
    tournament: Tournament,
    sessions: SessionRepository,
) {
    route("/api/tournament") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            val standing = repository.standing(userId)
            val prize = tournament.rewards.win
            val item = TournamentItemResponse(null, prize.moneyWithoutRares.toLong().takeIf { standing.everyRare })
            call.respond(
                TournamentResponse(
                    open = standing.medals == MEDALS,
                    standing.medals,
                    TournamentRewardsResponse(
                        tournament.rewards.rounds,
                        TournamentWinResponse(prize.money, standing.reputation, item),
                    ),
                    standing.toRunResponse(),
                ),
            )
        }

        post {
            val userId = call.requireUserId(sessions) ?: return@post
            battles.enterTournament(userId)?.let { return@post call.respondRefused(it) }
            // Another request may have left it in the meantime
            val run = repository.standing(userId).toRunResponse() ?: return@post call.respondNoTournament()
            call.respond(HttpStatusCode.Created, run)
        }

        delete {
            val userId = call.requireUserId(sessions) ?: return@delete
            val end = battles.leaveTournament(userId) ?: return@delete call.respondNoTournament()
            call.respond(end.toResponse())
        }
    }
}
