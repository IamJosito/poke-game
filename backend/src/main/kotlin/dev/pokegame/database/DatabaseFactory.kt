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
    }
    return HikariDataSource(hikari)
}

fun migrate(dataSource: DataSource) {
    Flyway.configure().dataSource(dataSource).load().migrate()
}
