package dev.pokegame.support

import dev.pokegame.config.DatabaseConfig
import dev.pokegame.configureApi
import dev.pokegame.database.createDataSource
import dev.pokegame.database.migrate
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import java.time.Clock
import javax.sql.DataSource

/** The API on a migrated, throwaway database, telling the time with [clock]. */
fun withApi(clock: Clock = Clock.systemUTC(), block: suspend ApplicationTestBuilder.(DataSource) -> Unit) {
    startPostgres().use { postgres ->
        createDataSource(DatabaseConfig(postgres.jdbcUrl(), "postgres", "postgres")).use { dataSource ->
            migrate(dataSource)
            testApplication {
                application { configureApi(dataSource, testEmailHasher, testGuestWallets, clock) }
                block(dataSource)
            }
        }
    }
}

private val tokenPattern = Regex(""""token":"[A-Za-z0-9_-]+"""")

private val createdAtPattern = Regex(""""(createdAt|capturedAt)":"\d{4}-\d{2}-\d{2}T[0-9:.]+Z"""")

/** Tokens are random and dates change, so snapshots show placeholders instead. */
fun maskTokens(text: String) = text
    .replace(tokenPattern, "\"token\":\"<token>\"")
    .replace(createdAtPattern) { "\"${it.groupValues[1]}\":\"<date>\"" }

suspend fun HttpResponse.describe() = "${status.value} ${maskTokens(bodyAsText())}".trimEnd()

suspend fun ApplicationTestBuilder.postJson(path: String, body: String, token: String? = null) =
    client.post(path) {
        contentType(ContentType.Application.Json)
        token?.let { bearerAuth(it) }
        setBody(body)
    }

/** Registers a user and returns their session token. */
suspend fun ApplicationTestBuilder.registerAndGetToken(username: String): String {
    val body = postJson(
        "/api/auth/register",
        """{"username":"$username","email":"$username@example.com","password":"pikachu-1234"}""",
    ).bodyAsText()
    return checkNotNull(Regex(""""token":"([^"]+)"""").find(body)).groupValues[1]
}
