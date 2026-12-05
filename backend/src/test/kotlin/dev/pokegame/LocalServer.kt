package dev.pokegame

import dev.pokegame.auth.EmailHasher
import dev.pokegame.config.DatabaseConfig
import dev.pokegame.database.createDataSource
import dev.pokegame.database.migrate
import dev.pokegame.support.jdbcUrl
import io.ktor.server.engine.embeddedServer
import io.ktor.server.netty.Netty
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres
import java.io.File

// Not a secret: it only protects the throwaway local database
private const val LOCAL_EMAIL_HASH_KEY = "local-development-only-email-hash-key"

/**
 * Development only: the API on an embedded PostgreSQL, for machines without Docker.
 * The data survives restarts; delete `backend/.local-db` to start over.
 * Run it with `./gradlew runLocal`.
 */
fun main() {
    val postgres = EmbeddedPostgres.builder()
        .setDataDirectory(File(".local-db"))
        .setCleanDataDirectory(false)
        .start()
    Runtime.getRuntime().addShutdownHook(Thread { postgres.close() })

    val dataSource = createDataSource(DatabaseConfig(postgres.jdbcUrl(), "postgres", "postgres"))
    migrate(dataSource)

    val emails = EmailHasher(System.getenv("EMAIL_HASH_KEY") ?: LOCAL_EMAIL_HASH_KEY)

    println("PostgreSQL: ${postgres.jdbcUrl()}")
    embeddedServer(Netty, port = 8080, host = "127.0.0.1") { configureApi(dataSource, emails) }
        .start(wait = true)
}
