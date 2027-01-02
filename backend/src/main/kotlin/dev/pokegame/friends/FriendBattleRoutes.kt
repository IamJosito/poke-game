package dev.pokegame.friends

import dev.pokegame.camp.CampGrowth
import dev.pokegame.captures.CopyGrowth
import dev.pokegame.reputation.ReputationBoost
import dev.pokegame.reputation.ReputationResponse
import dev.pokegame.reputation.toResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import dev.pokegame.wallet.WalletResponse
import dev.pokegame.wallet.toResponse
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable

@Serializable
data class TallyResponse(val wins: Int, val losses: Int)

/** [forfeit]: whoever lost gave it up or did not come back. */
@Serializable
data class PastBattleResponse(val mode: FriendBattleMode, val won: Boolean, val forfeit: Boolean, val endedAt: String)

/** The battles against a friend, as who asks sees them. [latest] goes from the last one back. */
@Serializable
data class BattleHistoryResponse(
    val wins: Int,
    val losses: Int,
    val normal: TallyResponse,
    val even: TallyResponse,
    val latest: List<PastBattleResponse>,
)

/** What a copy got in a battle: [gained] is its experience, and [experience] the one inside [level] now. */
@Serializable
data class CopyGrowthResponse(
    val copyId: Long,
    val pokemonId: Int,
    /** What it was before, if it evolved */
    val evolvedFrom: Int?,
    val gained: Int,
    val fromLevel: Int,
    val level: Int,
    val experience: Int,
)

/** What a battle gave one of the two and how they are after it. [wins] and [losses] are against that friend. */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class BattleGainsResponse(
    val money: Int,
    val reputation: Int,
    val wallet: WalletResponse,
    val standing: ReputationResponse,
    val pokemon: List<CopyGrowthResponse>,
    val wins: Int,
    val losses: Int,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val reputationBoost: ReputationBoost? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val camp: List<CampGrowth> = emptyList(),
)

private fun Tally.toResponse() = TallyResponse(wins, losses)

private fun CopyGrowth.toResponse() =
    CopyGrowthResponse(copyId, pokemonId, evolvedFrom, gained, fromLevel, level, experience)

internal fun BattleGains.toResponse() = BattleGainsResponse(
    money,
    reputation,
    balance.toResponse(),
    standing.toResponse(),
    copies.map { it.toResponse() },
    against.wins,
    against.losses,
    boost,
    camp,
)

/** The history of battles against each friend. */
fun Route.friendBattleRoutes(battles: FriendBattleRepository, sessions: SessionRepository) {
    get("/api/friends/{id}/battles") {
        val userId = call.requireUserId(sessions) ?: return@get
        val history = call.pathId()?.let { battles.history(userId, it) } ?: return@get call.respondNotFriends()
        call.respond(
            BattleHistoryResponse(
                history.total.wins,
                history.total.losses,
                history.byMode.getValue(FriendBattleMode.NORMAL).toResponse(),
                history.byMode.getValue(FriendBattleMode.EVEN).toResponse(),
                history.latest.map { PastBattleResponse(it.mode, it.won, it.forfeit, it.endedAt.toString()) },
            ),
        )
    }
}
