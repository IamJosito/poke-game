package dev.pokegame.health

import io.ktor.http.HttpStatusCode
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.transactions.transaction

@Serializable
data class HealthResponse(val status: String, val database: String)

@Serializable
data class LivenessResponse(val status: String)

fun Route.healthRoutes(database: Database) {
    // Called every few seconds by Render and by the keep-alive task, so it must not query the
    // database: Neon would never suspend and its monthly compute quota would run out
    get("/health") {
        call.respond(LivenessResponse(status = "ok"))
    }
    // On demand only: it wakes the database up
    get("/health/db") {
        if (database.isReachable()) {
            call.respond(HealthResponse(status = "ok", database = "up"))
        } else {
            call.respond(
                HttpStatusCode.ServiceUnavailable,
                HealthResponse(status = "degraded", database = "down"),
            )
        }
    }
}

private suspend fun Database.isReachable(): Boolean = withContext(Dispatchers.IO) {
    runCatching { transaction(this@isReachable) { exec("SELECT 1") } }.isSuccess
}
