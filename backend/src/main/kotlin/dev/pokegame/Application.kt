package dev.pokegame

import dev.pokegame.captures.CaptureRepository
import dev.pokegame.captures.captureRoutes
import dev.pokegame.config.DatabaseConfig
import dev.pokegame.database.createDataSource
import dev.pokegame.database.migrate
import dev.pokegame.health.healthRoutes
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.application.Application
import io.ktor.server.application.ApplicationStopped
import io.ktor.server.application.install
import io.ktor.server.plugins.contentnegotiation.ContentNegotiation
import io.ktor.server.routing.routing
import org.jetbrains.exposed.v1.jdbc.Database
import javax.sql.DataSource

fun Application.module() {
    val dataSource = createDataSource(DatabaseConfig.from(environment.config))
    monitor.subscribe(ApplicationStopped) { dataSource.close() }
    migrate(dataSource)
    configureApi(dataSource)
}

fun Application.configureApi(dataSource: DataSource) {
    val database = Database.connect(dataSource)
    install(ContentNegotiation) {
        json()
    }
    routing {
        healthRoutes(database)
        captureRoutes(CaptureRepository(database))
    }
}
