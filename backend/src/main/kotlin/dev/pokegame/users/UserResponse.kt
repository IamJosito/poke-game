package dev.pokegame.users

import dev.pokegame.gyms.HallOfFameResponse
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable

@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class UserResponse(
    val id: Long,
    val username: String,
    /** ISO 8601 instant: when the adventure started */
    val createdAt: String,
    val trainerSprite: String?,
    val cardStyle: String?,
    /** Language of the app chosen by the user; null when they never chose */
    val language: String?,
    /** Theme of the app the user wears; null when they never chose, which is Kanto */
    val theme: String?,
    /** Music and sounds the user wears; null when they never chose, which is Aventura */
    val soundStyle: String?,
    /** USER, TESTER or ADMIN */
    val role: String,
    /** Whether every capture comes out shiny; only an ADMIN can turn it on */
    val alwaysShiny: Boolean,
    /** Whether their friends are told when they were last connected */
    val showLastSeen: Boolean,
    /** What the trainer card tells of the Hall of Fame; not there until they beat the Champion */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val hallOfFame: HallOfFameResponse? = null,
    /** The same in the hard mode */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val hardHallOfFame: HallOfFameResponse? = null,
)

fun User.toResponse() = UserResponse(
    id,
    username,
    createdAt.toString(),
    trainerSprite,
    cardStyle,
    language,
    theme,
    soundStyle,
    role.name,
    alwaysShiny,
    showLastSeen,
    hallOfFame,
    hardHallOfFame,
)
