package dev.pokegame.support

import dev.pokegame.database.migrate
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres
import java.util.concurrent.atomic.AtomicInteger
import javax.sql.DataSource

/**
 * One real PostgreSQL server for the whole test run, so tests need neither Docker nor a local
 * install, and pay for starting it only once.
 */
private val sharedServer: EmbeddedPostgres by lazy {
    EmbeddedPostgres.start().also { server -> Runtime.getRuntime().addShutdownHook(Thread(server::close)) }
}

private const val MIGRATED_TEMPLATE = "migrated_template"

/** A database with every migration applied, copied for each test that wants a migrated one. */
private val migratedTemplate: String by lazy {
    sharedServer.execute("CREATE DATABASE $MIGRATED_TEMPLATE")
    migrate(sharedServer.getDatabase("postgres", MIGRATED_TEMPLATE))
    MIGRATED_TEMPLATE
}

private val databaseCount = AtomicInteger()

/** A throwaway database of its own on the shared server, dropped on [close]. */
class TestDatabase internal constructor(private val name: String) : AutoCloseable {
    /** Connections to this database, without a pool. */
    val postgresDatabase: DataSource = sharedServer.getDatabase("postgres", name)

    fun jdbcUrl(): String = sharedServer.getJdbcUrl("postgres", name)

    override fun close() {
        sharedServer.execute("DROP DATABASE IF EXISTS $name WITH (FORCE)")
    }
}

/** An empty database, for tests that migrate it themselves. */
fun startPostgres(): TestDatabase = createDatabase(template = "template0")

/** A database with the schema already migrated: a copy of a template, far quicker than migrating. */
fun startMigratedPostgres(): TestDatabase = createDatabase(template = migratedTemplate)

private fun createDatabase(template: String): TestDatabase = synchronized(sharedServer) {
    val name = "test_${databaseCount.incrementAndGet()}"
    sharedServer.execute("CREATE DATABASE $name TEMPLATE $template")
    TestDatabase(name)
}

/** A PostgreSQL server of its own, for tests that shut it down to see the database go away. */
fun startOwnPostgres(): EmbeddedPostgres = EmbeddedPostgres.start()

fun EmbeddedPostgres.jdbcUrl(): String = getJdbcUrl("postgres", "postgres")

private fun EmbeddedPostgres.execute(sql: String) {
    postgresDatabase.connection.use { connection -> connection.createStatement().use { it.execute(sql) } }
}
