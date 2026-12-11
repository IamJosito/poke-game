package dev.pokegame

import dev.pokegame.auth.EmailHasher
import dev.pokegame.auth.VerificationCodes
import dev.pokegame.config.DatabaseConfig
import dev.pokegame.database.createDataSource
import dev.pokegame.database.migrate
import dev.pokegame.email.EmailConfig
import dev.pokegame.email.emailSenderFor
import dev.pokegame.support.jdbcUrl
import dev.pokegame.wallet.GuestWalletSigner
import io.ktor.server.engine.embeddedServer
import io.ktor.server.netty.Netty
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres
import java.io.File
import javax.sql.DataSource

// Not a secret: it only protects the throwaway local database
private const val LOCAL_EMAIL_HASH_KEY = "local-development-only-email-hash-key"

/**
 * Development only: the API on an embedded PostgreSQL, for machines without Docker.
 * The data survives restarts; delete `backend/.local-db` to start over.
 * Without BREVO_API_KEY and EMAIL_SENDER, the registration codes are written to the log.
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
    promoteLocalAdmins(dataSource, System.getenv("LOCAL_ADMINS").orEmpty())

    val key = System.getenv("EMAIL_HASH_KEY") ?: LOCAL_EMAIL_HASH_KEY
    val emails = EmailHasher(key)
    val emailConfig = EmailConfig(
        brevoApiKey = System.getenv("BREVO_API_KEY").orEmpty(),
        sender = System.getenv("EMAIL_SENDER").orEmpty(),
        required = false,
    )

    println("PostgreSQL: ${postgres.jdbcUrl()}")
    embeddedServer(Netty, port = 8080, host = "127.0.0.1") {
        configureApi(dataSource, emails, GuestWalletSigner(key), emailSenderFor(emailConfig), VerificationCodes(key))
    }.start(wait = true)
}

/**
 * Makes ADMIN the accounts listed, comma separated, in LOCAL_ADMINS of the root .env. Only
 * `runLocal` reads it: in production ADMIN is only given from the database.
 */
internal fun promoteLocalAdmins(dataSource: DataSource, localAdmins: String): Int {
    val usernames = localAdmins.split(",").map { it.trim().lowercase() }.filter { it.isNotEmpty() }
    if (usernames.isEmpty()) return 0
    return dataSource.connection.use { connection ->
        connection.prepareStatement("UPDATE users SET role = 'ADMIN' WHERE lower(username) = ANY (?)").use {
            it.setArray(1, connection.createArrayOf("varchar", usernames.toTypedArray()))
            it.executeUpdate()
        }
    }.also { println("LOCAL_ADMINS: $it account(s) are ADMIN") }
}
