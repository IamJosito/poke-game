package dev.pokegame.keepalive

import dev.pokegame.module
import dev.pokegame.support.TEST_EMAIL_HASH_KEY
import dev.pokegame.support.startPostgres
import io.ktor.http.HttpStatusCode
import io.ktor.server.config.MapApplicationConfig
import io.ktor.server.engine.embeddedServer
import io.ktor.server.netty.Netty
import io.ktor.server.response.respond
import io.ktor.server.routing.get
import io.ktor.server.routing.routing
import io.ktor.server.testing.testApplication
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import java.io.IOException
import java.net.URI
import kotlin.test.Test
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.milliseconds
import kotlin.test.assertEquals
import kotlin.time.Duration.Companion.seconds

class KeepAliveTest {
    @Test
    fun `keeps requesting the health URL after failed requests, until cancelled`() = testApplication {
        val requests = Channel<URI>(Channel.UNLIMITED)
        var attempts = 0
        val seen = mutableListOf<String>()

        application {
            val task = keepAlive("https://api.example.com/", interval = 10.milliseconds) { url ->
                requests.send(url)
                when (++attempts) {
                    1 -> throw IOException("unreachable")
                    2 -> 503
                    else -> 200
                }
            }
            runBlocking {
                withTimeout(5.seconds) { repeat(3) { seen += requests.receive().toString() } }
                task.cancel()
                task.join()
                assertTrue(task.isCancelled)
            }
        }
        startApplication()

        assertEquals("""
            https://api.example.com/health
            https://api.example.com/health
            https://api.example.com/health
        """.trimIndent(), seen.joinToString("\n"))
    }

    @Test
    fun `reports the status code of a real request`() = runBlocking {
        val server = embeddedServer(Netty, port = 0, host = "127.0.0.1") {
            routing { get("/health") { call.respond(HttpStatusCode.OK) } }
        }.start()
        try {
            val base = "http://127.0.0.1:${server.engine.resolvedConnectors().first().port}"

            val found = httpStatus(URI.create("$base/health"))
            val missing = httpStatus(URI.create("$base/missing"))

            assertEquals("""
                200
                404
            """.trimIndent(), "$found\n$missing")
        } finally {
            server.stop()
        }
    }

    @Test
    fun `module starts the keep-alive when there is a public URL`() {
        startPostgres().use { postgres ->
            testApplication {
                environment {
                    config = MapApplicationConfig(
                        "database.url" to postgres.jdbcUrl(),
                        "database.user" to "postgres",
                        "database.password" to "postgres",
                        "security.emailHashKey" to TEST_EMAIL_HASH_KEY,
                        "keepAlive.url" to "http://127.0.0.1:9",
                    )
                }
                application { module() }
                startApplication()
            }
        }
    }
}
