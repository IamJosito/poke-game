package dev.pokegame.users

import kotlinx.serialization.Serializable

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
)

fun User.toResponse() = UserResponse(id, username, createdAt.toString(), trainerSprite, cardStyle, language, theme)
