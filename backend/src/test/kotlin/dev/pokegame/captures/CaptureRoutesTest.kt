package dev.pokegame.captures

import dev.pokegame.config.DatabaseConfig
import dev.pokegame.configureApi
import dev.pokegame.database.createDataSource
import dev.pokegame.database.migrate
import dev.pokegame.support.assertMatchesSnapshot
import dev.pokegame.support.jdbcUrl
import dev.pokegame.support.startPostgres
import dev.pokegame.support.testEmailHasher
import io.ktor.client.request.get
import io.ktor.client.request.put
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import kotlin.test.Test

class CaptureRoutesTest {
    @Test
    fun `captures are saved once and listed in pokedex order`() = withApi {
        val exchanges = listOf(
            "list" to client.get("/api/captures"),
            "capture 25" to client.put("/api/captures/25"),
            "capture 1" to client.put("/api/captures/1"),
            "capture 25 again" to client.put("/api/captures/25"),
            "list" to client.get("/api/captures"),
        )

        assertMatchesSnapshot("captures-save-and-list", describe(exchanges))
    }

    @Test
    fun `missing or invalid pokemon ids are rejected`() = withApi {
        val exchanges = listOf(
            "capture without id" to client.put("/api/captures"),
            "capture with empty id" to client.put("/api/captures/"),
            "capture 0" to client.put("/api/captures/0"),
            "capture -3" to client.put("/api/captures/-3"),
            "capture pikachu" to client.put("/api/captures/pikachu"),
            "list" to client.get("/api/captures"),
        )

        assertMatchesSnapshot("captures-invalid-id", describe(exchanges))
    }

    private suspend fun describe(exchanges: List<Pair<String, HttpResponse>>) =
        exchanges
            .map { (name, response) -> "$name -> ${response.status.value} ${response.bodyAsText()}" }
            .joinToString("\n")

    private fun withApi(block: suspend ApplicationTestBuilder.() -> Unit) {
        startPostgres().use { postgres ->
            createDataSource(DatabaseConfig(postgres.jdbcUrl(), "postgres", "postgres")).use { dataSource ->
                migrate(dataSource)
                testApplication {
                    application { configureApi(dataSource, testEmailHasher) }
                    block()
                }
            }
        }
    }
}
