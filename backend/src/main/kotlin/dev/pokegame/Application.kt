package dev.pokegame

import dev.pokegame.arcade.ArcadeRepository
import dev.pokegame.arcade.arcadeRoutes
import dev.pokegame.auth.EmailHasher
import dev.pokegame.auth.authRoutes
import dev.pokegame.captures.CaptureRepository
import dev.pokegame.captures.captureRoutes
import dev.pokegame.config.DatabaseConfig
import dev.pokegame.database.createDataSource
import dev.pokegame.database.migrate
import dev.pokegame.effects.SeenEffectRepository
import dev.pokegame.effects.effectRoutes
import dev.pokegame.health.healthRoutes
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.shop.InventoryRepository
import dev.pokegame.shop.shopRoutes
import dev.pokegame.keepalive.keepAlive
import dev.pokegame.users.UserRepository
import dev.pokegame.users.trainerRoutes
import dev.pokegame.wallet.GuestWalletSigner
import dev.pokegame.wallet.WalletRepository
import dev.pokegame.wallet.walletRoutes
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.application.Application
import io.ktor.server.application.ApplicationStopped
import io.ktor.server.application.install
import io.ktor.server.plugins.contentnegotiation.ContentNegotiation
import io.ktor.server.routing.routing
import org.jetbrains.exposed.v1.jdbc.Database
import java.time.Clock
import javax.sql.DataSource

fun Application.module() {
    // Read before opening the database, so a missing or short key fails right away
    val key = environment.config.property("security.emailHashKey").getString()
    val emails = EmailHasher(key)
    val dataSource = createDataSource(DatabaseConfig.from(environment.config))
    monitor.subscribe(ApplicationStopped) { dataSource.close() }
    migrate(dataSource)
    configureApi(dataSource, emails, GuestWalletSigner(key))
    // Only Render provides a public URL, so nothing is scheduled elsewhere
    environment.config.propertyOrNull("keepAlive.url")?.getString()
        ?.takeIf { it.isNotBlank() }
        ?.let { keepAlive(it) }
}

/** [clock] says when berries start and end and which day the rescue balls count for. */
fun Application.configureApi(
    dataSource: DataSource,
    emails: EmailHasher,
    guestWallets: GuestWalletSigner,
    clock: Clock = Clock.systemUTC(),
) {
    val database = Database.connect(dataSource)
    install(ContentNegotiation) {
        json()
    }
    val sessions = SessionRepository(database)
    val users = UserRepository(database)
    val wallets = WalletRepository(database, clock)
    val inventories = InventoryRepository(database, clock)
    routing {
        healthRoutes(database)
        captureRoutes(CaptureRepository(database), sessions, wallets)
        arcadeRoutes(ArcadeRepository(database), sessions)
        authRoutes(users, emails, sessions)
        trainerRoutes(users, sessions, inventories)
        walletRoutes(wallets, sessions, guestWallets, clock)
        shopRoutes(inventories, sessions, guestWallets, clock)
        effectRoutes(SeenEffectRepository(database), sessions)
    }
}
