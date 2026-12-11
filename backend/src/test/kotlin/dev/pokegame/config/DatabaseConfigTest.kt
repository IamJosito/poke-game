package dev.pokegame.config

import io.ktor.server.config.MapApplicationConfig
import kotlin.test.assertEquals
import kotlin.test.Test

class DatabaseConfigTest {
    @Test
    fun `database url is always turned into a JDBC url`() {
        val urls = listOf(
            "jdbc:postgresql://localhost:5432/pokegame",
            "postgresql://user:secret@db-host:5432/pokegame",
            "postgres://user:secret@db-host/pokegame",
            "postgresql://db-host/pokegame?sslmode=require",
            // The shape Neon gives
            "postgresql://user:secret@ep-name.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require",
        )

        val result = urls.joinToString("\n") { url ->
            val config = MapApplicationConfig(
                "database.url" to url,
                "database.user" to "pokegame",
                "database.password" to "secret",
            )
            "$url -> ${DatabaseConfig.from(config).url}"
        }

        assertEquals("""
            jdbc:postgresql://localhost:5432/pokegame -> jdbc:postgresql://localhost:5432/pokegame
            postgresql://user:secret@db-host:5432/pokegame -> jdbc:postgresql://db-host:5432/pokegame
            postgres://user:secret@db-host/pokegame -> jdbc:postgresql://db-host/pokegame
            postgresql://db-host/pokegame?sslmode=require -> jdbc:postgresql://db-host/pokegame?sslmode=require
            postgresql://user:secret@ep-name.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require -> jdbc:postgresql://ep-name.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require
        """.trimIndent(), result)
    }
}
