package dev.pokegame.database

import com.zaxxer.hikari.HikariConfig
import com.zaxxer.hikari.HikariDataSource
import dev.pokegame.config.DatabaseConfig
import org.flywaydb.core.Flyway
import javax.sql.DataSource

fun createDataSource(config: DatabaseConfig): HikariDataSource {
    val hikari = HikariConfig().apply {
        jdbcUrl = config.url
        username = config.user
        password = config.password
        maximumPoolSize = 10
        // Neon suspends an idle database, which keeps the free plan within its monthly quota.
        // So the pool closes unused connections and never queries them on its own.
        minimumIdle = 0
        idleTimeout = 60_000
        keepaliveTime = 0
        // Seconds to wait for an answer, so a connection that went silent cannot hang a request forever
        addDataSourceProperty("socketTimeout", "30")
    }
    return HikariDataSource(hikari)
}

fun migrate(dataSource: DataSource) {
    Flyway.configure().dataSource(dataSource).load().migrate()
}
