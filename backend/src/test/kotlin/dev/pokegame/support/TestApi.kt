package dev.pokegame.support

import dev.pokegame.admin.IconDownloader
import dev.pokegame.admin.IconUnavailableException
import dev.pokegame.captures.newPokemon
import dev.pokegame.config.DatabaseConfig
import dev.pokegame.configureApi
import dev.pokegame.database.createDataSource
import dev.pokegame.friends.LiveTimes
import dev.pokegame.idle.Farm
import dev.pokegame.wallet.SealedCopy
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import java.time.Clock
import java.time.Instant
import java.util.concurrent.atomic.AtomicLong
import javax.sql.DataSource
import kotlin.random.Random
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** The mailbox of the API that is running, read by [registerAndGetToken]. */
private var currentMailbox = TestMailbox()

/**
 * The API on a migrated, throwaway database, telling the time with [clock]. Its emails stay in
 * [mailbox] instead of being sent, and [random] decides what is left to luck.
 */
fun withApi(
    clock: Clock = Clock.systemUTC(),
    mailbox: TestMailbox = TestMailbox(),
    harvest: () -> Int = { Farm.HARVEST.random() },
    icons: IconDownloader = IconDownloader { throw IconUnavailableException("no sprites in tests") },
    liveTimes: LiveTimes = LiveTimes(),
    random: Random = Random.Default,
    block: suspend ApplicationTestBuilder.(DataSource) -> Unit,
) {
    currentMailbox = mailbox
    startMigratedPostgres().use { postgres ->
        createDataSource(DatabaseConfig(postgres.jdbcUrl(), "postgres", "postgres")).use { dataSource ->
            testApplication {
                application {
                    configureApi(
                        dataSource,
                        testEmailHasher,
                        testGuestWallets,
                        mailbox,
                        testCodes,
                        clock,
                        harvest,
                        icons,
                        random,
                        liveTimes = liveTimes,
                    )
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

private val sealedAt = AtomicLong()

/** The body that imports a visitor's copies of those species, in order */
fun importBody(pokemonIds: List<Int>): String = pokemonIds.joinToString(",", """{"copies":[""", "]}") {
    val copy = SealedCopy.of(newPokemon(it, false, 5), Instant.ofEpochMilli(sealedAt.incrementAndGet()), false)
    """{"seal":"${testGuestWallets.seal(copy)}"}"""
}

/**
 * Meets a wild Pokémon and catches it: the status and body of the capture. What it may hold is
 * chance and ends up in the bag or as money, so it is taken from it first.
 */
suspend fun ApplicationTestBuilder.catchWild(token: String, dataSource: DataSource): String {
    val met = postJson("/api/encounters", "{}", token).bodyAsText()
    val id = checkNotNull(Regex(""""encounterId":"([^"]+)"""").find(met)) { met }.groupValues[1]
    dataSource.connection.use { connection ->
        connection.createStatement().use { it.executeUpdate("UPDATE encounters SET held_item = NULL WHERE used_at IS NULL") }
    }
    return client.put("/api/captures/encounter/$id") { bearerAuth(token) }.describe()
}

/** The body of an answer, parsed: copy stats are random, so tests assert fields, not whole JSON. */
suspend fun HttpResponse.jsonObject(): JsonObject =
    Json.parseToJsonElement(bodyAsText()) as JsonObject

fun JsonObject.int(field: String): Int =
    (this[field]!! as JsonPrimitive).content.toInt()

fun JsonObject.long(field: String): Long =
    (this[field]!! as JsonPrimitive).content.toLong()

fun JsonObject.bool(field: String): Boolean =
    (this[field]!! as JsonPrimitive).content.toBoolean()

fun JsonObject.string(field: String): String =
    (this[field]!! as JsonPrimitive).content

/** The copies of a copies answer, in the order of the Boxes. */
fun JsonObject.copies(): List<JsonObject> =
    (this["copies"]!! as JsonArray).map { it as JsonObject }

/** Where each copy of a copies answer is, as "id:pokemonId:box:slot", in the order of the Boxes. */
fun JsonObject.placements(): List<String> = copies().map {
    "${it.long("id")}:${it.int("pokemonId")}:${it.int("box")}:${it.int("slot")}"
}
