package dev.pokegame.support

import dev.pokegame.admin.IconDownloader
import dev.pokegame.admin.IconUnavailableException
import dev.pokegame.config.DatabaseConfig
import dev.pokegame.configureApi
import dev.pokegame.database.createDataSource
import dev.pokegame.idle.Farm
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

/** The mailbox of the API that is running, read by [registerAndGetToken]. */
private var currentMailbox = TestMailbox()

/**
 * The API on a migrated, throwaway database, telling the time with [clock]. Its emails stay in
 * [mailbox] instead of being sent.
 */
fun withApi(
    clock: Clock = Clock.systemUTC(),
    mailbox: TestMailbox = TestMailbox(),
    harvest: () -> Int = { Farm.HARVEST.random() },
    icons: IconDownloader = IconDownloader { throw IconUnavailableException("no sprites in tests") },
    block: suspend ApplicationTestBuilder.(DataSource) -> Unit,
) {
    currentMailbox = mailbox
    startMigratedPostgres().use { postgres ->
        createDataSource(DatabaseConfig(postgres.jdbcUrl(), "postgres", "postgres")).use { dataSource ->
            testApplication {
                application {
                    configureApi(dataSource, testEmailHasher, testGuestWallets, mailbox, testCodes, clock, harvest, icons)
                }
                block(dataSource)
            }
        }
    }
}

private val tokenPattern = Regex(""""(token|registrationToken|operationToken)":"[A-Za-z0-9_-]+"""")

private val createdAtPattern = Regex(""""(createdAt|capturedAt)":"\d{4}-\d{2}-\d{2}T[0-9:.]+Z"""")

/** Tokens are random and dates change, so tests compare placeholders instead. */
fun maskTokens(text: String) = text
    .replace(tokenPattern) { "\"${it.groupValues[1]}\":\"<token>\"" }
    .replace(createdAtPattern) { "\"${it.groupValues[1]}\":\"<date>\"" }

suspend fun HttpResponse.describe() = "${status.value} ${maskTokens(bodyAsText())}".trimEnd()

suspend fun ApplicationTestBuilder.postJson(path: String, body: String, token: String? = null) =
    client.post(path) {
        contentType(ContentType.Application.Json)
        token?.let { bearerAuth(it) }
        setBody(body)
    }

/** A password that follows the rules, used by every test account. */
const val TEST_PASSWORD = "Pikachu-1234"

fun valueOf(field: String, body: String): String =
    checkNotNull(Regex(""""$field":"([^"]+)"""").find(body)) { "No $field in: $body" }.groupValues[1]

/** Registers a user, verifies their email with the code sent and returns their session token. */
suspend fun ApplicationTestBuilder.registerAndGetToken(username: String): String {
    val email = "$username@example.com"
    val pending = postJson(
        "/api/auth/register",
        """{"username":"$username","email":"$email","password":"$TEST_PASSWORD"}""",
    ).bodyAsText()
    val registrationToken = valueOf("registrationToken", pending)
    val session = postJson(
        "/api/auth/register/verify",
        """{"registrationToken":"$registrationToken","code":"${currentMailbox.lastCode(email)}"}""",
    ).bodyAsText()
    return valueOf("token", session)
}
