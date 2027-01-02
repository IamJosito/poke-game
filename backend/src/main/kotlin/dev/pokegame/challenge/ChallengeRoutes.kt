package dev.pokegame.challenge

import dev.pokegame.gyms.GymRewardResponse
import kotlinx.serialization.Serializable

/** The weekly challenge, as `/api/gyms` tells it; who is in the team is only seen by fighting it. [won] once its token is */
@Serializable
data class ChallengeResponse(
    val leader: String,
    val type: String,
    val region: String,
    val minLevel: Int,
    val maxLevel: Int,
    val teamSize: Int,
    val won: Boolean,
    /** What winning pays, apart from the token */
    val reward: GymRewardResponse,
)
