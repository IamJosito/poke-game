package dev.pokegame

import kotlinx.serialization.Serializable

@Serializable
data class ErrorResponse(val error: String)

/** An error the app tells apart by its [code], such as `TARGET_IS_ADMIN`. */
@Serializable
data class CodedErrorResponse(val error: String, val code: String)
