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
)

fun User.toResponse() = UserResponse(id, username, createdAt.toString(), trainerSprite, cardStyle)
