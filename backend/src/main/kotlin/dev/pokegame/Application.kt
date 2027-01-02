package dev.pokegame

import dev.pokegame.admin.AdminAccess
import dev.pokegame.admin.AdminRepository
import dev.pokegame.admin.BatchSetRepository
import dev.pokegame.admin.GithubIconDownloader
import dev.pokegame.admin.IconDownloader
import dev.pokegame.admin.adminRoutes
import dev.pokegame.admin.batchSetRoutes
import dev.pokegame.arcade.ArcadeRepository
import dev.pokegame.arcade.arcadeRoutes
import dev.pokegame.auth.AccountCodeRepository
import dev.pokegame.auth.EmailHasher
import dev.pokegame.auth.LoginLimiter
import dev.pokegame.auth.PendingRegistrationRepository
import dev.pokegame.auth.Registration
import dev.pokegame.auth.VerificationCodes
import dev.pokegame.auth.accountRoutes
import dev.pokegame.auth.authRoutes
import dev.pokegame.battle.BattleRepository
import dev.pokegame.battle.BattleZones
import dev.pokegame.battle.ZoneRepository
import dev.pokegame.battle.battleRoutes
import dev.pokegame.battle.zoneRoutes
import dev.pokegame.camp.CampRepository
import dev.pokegame.camp.campRoutes
import dev.pokegame.candy.CandyRepository
import dev.pokegame.candy.candyRoutes
import dev.pokegame.captures.CaptureRepository
import dev.pokegame.captures.captureRoutes
import dev.pokegame.challenge.WeeklyChallengeRepository
import dev.pokegame.captures.EncounterRepository
import dev.pokegame.captures.encounterRoutes
import dev.pokegame.captures.LinkCableRepository
import dev.pokegame.captures.linkCableRoutes
import dev.pokegame.captures.SavedTeamRepository
import dev.pokegame.captures.savedTeamRoutes
import dev.pokegame.config.DatabaseConfig
import dev.pokegame.database.createDataSource
import dev.pokegame.database.migrate
import dev.pokegame.effects.SeenEffectRepository
import dev.pokegame.effects.effectRoutes
import dev.pokegame.daycare.DaycareRepository
import dev.pokegame.daycare.daycareRoutes
import dev.pokegame.email.CodeMailer
import dev.pokegame.email.EmailConfig
import dev.pokegame.email.EmailSender
import dev.pokegame.email.emailSenderFor
import dev.pokegame.friends.FriendBattleRepository
import dev.pokegame.friends.FriendGroupRepository
import dev.pokegame.friends.FriendRepository
import dev.pokegame.friends.FriendTeamRepository
import dev.pokegame.friends.LiveBattles
import dev.pokegame.friends.LiveSessions
import dev.pokegame.friends.LiveTimes
import dev.pokegame.friends.LiveTrades
import dev.pokegame.friends.LOCAL_ORIGINS
import dev.pokegame.friends.MAX_LIVE_MESSAGE
import dev.pokegame.friends.OfferRepository
import dev.pokegame.friends.challengeRoutes
import dev.pokegame.friends.friendBattleRoutes
import dev.pokegame.friends.friendGroupRoutes
import dev.pokegame.friends.friendRoutes
import dev.pokegame.friends.friendTeamRoutes
import dev.pokegame.friends.liveOriginsOf
import dev.pokegame.friends.liveRoutes
import dev.pokegame.friends.offerRoutes
import dev.pokegame.friends.tellFriendsOfPresence
import dev.pokegame.gift.DailyGiftRepository
import dev.pokegame.gift.dailyGiftRoutes
import dev.pokegame.gyms.GymLeagues
import dev.pokegame.gyms.GymRepository
import dev.pokegame.gyms.gymRoutes
import dev.pokegame.health.healthRoutes
import dev.pokegame.idle.Farm
import dev.pokegame.idle.FarmRepository
import dev.pokegame.idle.farmRoutes
import dev.pokegame.idle.MineRepository
import dev.pokegame.idle.mineRoutes
import dev.pokegame.items.HeldItemRepository
import dev.pokegame.items.globalItemRoutes
import dev.pokegame.items.heldItemRoutes
import dev.pokegame.notices.NoticeHub
import dev.pokegame.notices.NoticeRepository
import dev.pokegame.notices.noticeRoutes
import dev.pokegame.prices.PriceRepository
import dev.pokegame.prices.priceRoutes
import dev.pokegame.reputation.ReputationRepository
import dev.pokegame.reputation.ReputationRewardRepository
import dev.pokegame.reputation.RewardTable
import dev.pokegame.reputation.reputationRoutes
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.shinyshop.ShinyCatalog
import dev.pokegame.shinyshop.ShinyShopRepository
import dev.pokegame.shinyshop.shinyShopRoutes
import dev.pokegame.shop.InventoryRepository
import dev.pokegame.shop.shopRoutes
import dev.pokegame.keepalive.keepAlive
import dev.pokegame.starter.StarterRepository
import dev.pokegame.starter.starterRoutes
import dev.pokegame.tournament.Tournament
import dev.pokegame.tournament.TournamentRepository
import dev.pokegame.tournament.tournamentRoutes
import dev.pokegame.users.UserRepository
import dev.pokegame.users.trainerRoutes
import dev.pokegame.tokens.ShinyTokenRepository
import dev.pokegame.tokens.settleTokens
import dev.pokegame.tokens.shinyTokenRoutes
import dev.pokegame.wallet.WalletRepository
import dev.pokegame.wallet.walletRoutes
import dev.pokegame.workshop.WorkshopRepository
import dev.pokegame.workshop.workshopRoutes
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.application.Application
import io.ktor.server.application.ApplicationStopped
import io.ktor.server.application.install
import io.ktor.server.plugins.contentnegotiation.ContentNegotiation
import io.ktor.server.routing.routing
import io.ktor.server.websocket.WebSockets
import io.ktor.server.websocket.pingPeriod
import io.ktor.server.websocket.timeout
import org.jetbrains.exposed.v1.jdbc.Database
import java.time.Clock
import javax.sql.DataSource
import kotlin.random.Random

fun Application.module() {
    // Read before opening the database, so a missing or short key fails right away
    val key = environment.config.property("security.emailHashKey").getString()
    val emails = EmailHasher(key)
    val dataSource = createDataSource(DatabaseConfig.from(environment.config))
    monitor.subscribe(ApplicationStopped) { dataSource.close() }
    migrate(dataSource)
    // Without Brevo, registering fails in production and only logs the emails elsewhere
    val emailSender = emailSenderFor(EmailConfig.from(environment.config))
    val origins = liveOriginsOf(environment.config.propertyOrNull("live.origins")?.getString().orEmpty())
    configureApi(
        dataSource,
        emails,
        emailSender,
        VerificationCodes(key),
        liveOrigins = origins,
    )
    // Only Render provides a public URL, so nothing is scheduled elsewhere
    environment.config.propertyOrNull("keepAlive.url")?.getString()
        ?.takeIf { it.isNotBlank() }
        ?.let { keepAlive(it) }
}

/**
 * [clock] says when berries start and end, which day the rescue balls count for and when codes
 * expire. [emailSender] delivers the codes that [codes] generates. [harvest] says how many Apricorns
 * a farm tree gives. [icons] downloads the sprites used as icons of the saved batches and [random]
 * picks the wild Pokémon and decides what happens in battles. [liveOrigins] are the pages that can open
 * a live trade or battle, which waits as [liveTimes] says. [shinyCatalog] is what the shiny token shop sells.
 */
fun Application.configureApi(
    dataSource: DataSource,
    emails: EmailHasher,
    emailSender: EmailSender,
    codes: VerificationCodes,
    clock: Clock = Clock.systemUTC(),
    harvest: () -> Int = { Farm.HARVEST.random() },
    icons: IconDownloader = GithubIconDownloader(),
    random: Random = Random.Default,
    liveOrigins: Set<String> = LOCAL_ORIGINS,
    liveTimes: LiveTimes = LiveTimes(),
    shinyCatalog: ShinyCatalog = ShinyCatalog.load(),
) {
    val database = Database.connect(dataSource)
    install(ContentNegotiation) {
        json()
    }
    install(WebSockets) {
        // A browser that is gone without saying so is found out in seconds
        pingPeriod = liveTimes.ping
        timeout = liveTimes.ping * 2
        maxFrameSize = MAX_LIVE_MESSAGE
    }
    // The open notice streams, which close when their session logs out, and so who is online
    val noticeHub = NoticeHub(this)
    val friends = FriendRepository(database, clock)
    val friendGroups = FriendGroupRepository(database)
    val offers = OfferRepository(database, clock)
    val friendTeams = FriendTeamRepository(database)
    lateinit var liveBattles: LiveBattles
    val liveTrades = LiveTrades(friends, offers, noticeHub, this, liveTimes) { liveBattles.isFighting(it) }
    val friendBattles = FriendBattleRepository(database, clock, random, shinyCatalog)
    liveBattles = LiveBattles(friends, friendTeams, friendBattles, liveTrades, noticeHub, this, clock, random)
    val liveSessions = LiveSessions()
    tellFriendsOfPresence(noticeHub, friends, liveTrades, liveBattles)
    val sessions = SessionRepository(database, noticeHub, liveSessions)
    val users = UserRepository(database)
    val gyms = GymLeagues.load()
    val settle = { userId: Long -> settleTokens(userId, gyms, clock.instant()) }
    val wallets = WalletRepository(database, settle)
    val farms = FarmRepository(database, clock, harvest, shinyCatalog)
    val mines = MineRepository(database, clock, random, shinyCatalog)
    val inventories = InventoryRepository(database, clock, shinyCatalog, farms::collectByItself)
    val heldItems = HeldItemRepository(database)
    val admins = AdminRepository(database, clock, noticeHub)
    val prices = PriceRepository(database, clock, noticeHub, shinyCatalog)
    val zones = BattleZones.load()
    val tournament = Tournament.load()
    val battles = BattleRepository(database, zones, gyms, tournament, random, clock, shinyCatalog)
    val registration = Registration(
        PendingRegistrationRepository(database),
        codes,
        CodeMailer(database, emailSender, clock),
        LoginLimiter(clock),
        clock,
    )
    val shinyShop = ShinyShopRepository(database, clock, settle) { userId, upgradeId, grant ->
        farms.aroundPurchase(userId, upgradeId) { mines.aroundPurchase(userId, upgradeId, grant) }
    }
    routing {
        healthRoutes(database)
        val captures = CaptureRepository(database, shinyCatalog, random, farms::collectByItself)
        captureRoutes(captures, sessions, wallets, prices)
        savedTeamRoutes(SavedTeamRepository(database), shinyCatalog, sessions)
        linkCableRoutes(LinkCableRepository(database), sessions)
        encounterRoutes(EncounterRepository(database, clock, random, shinyCatalog), sessions, prices)
        starterRoutes(StarterRepository(database, random), sessions)
        candyRoutes(CandyRepository(database, random), sessions)
        dailyGiftRoutes(DailyGiftRepository(database, clock, random), sessions, prices)
        farmRoutes(farms, sessions)
        daycareRoutes(DaycareRepository(database, random, shinyCatalog, clock), sessions)
        mineRoutes(mines, sessions, prices)
        arcadeRoutes(ArcadeRepository(database, shinyCatalog), sessions)
        reputationRoutes(
            ReputationRepository(database),
            ReputationRewardRepository(database, clock, random),
            RewardTable.load(),
            sessions,
            prices,
        )
        battleRoutes(battles, zones, gyms, sessions, prices)
        zoneRoutes(ZoneRepository(database, zones, shinyCatalog, clock), zones, sessions)
        val challenges = WeeklyChallengeRepository(database, gyms, random, clock)
        gymRoutes(GymRepository(database, gyms, shinyCatalog), battles, challenges, gyms, sessions)
        tournamentRoutes(TournamentRepository(database, gyms, tournament, shinyCatalog), battles, tournament, sessions)
        authRoutes(users, emails, sessions, registration)
        accountRoutes(users, emails, sessions, registration, AccountCodeRepository(database), LoginLimiter(clock))
        trainerRoutes(users, sessions, inventories, shinyShop)
        walletRoutes(wallets, sessions)
        shinyTokenRoutes(ShinyTokenRepository(database, gyms, clock), sessions)
        shinyShopRoutes(shinyShop, shinyCatalog, sessions)
        campRoutes(CampRepository(database, shinyCatalog), sessions)
        heldItemRoutes(heldItems, sessions)
        globalItemRoutes(heldItems, sessions)
        shopRoutes(inventories, sessions, prices, clock)
        priceRoutes(prices, sessions, clock)
        val workshops = WorkshopRepository(database, shinyCatalog, random, farms::collectByItself)
        workshopRoutes(workshops, sessions)
        effectRoutes(SeenEffectRepository(database), sessions)
        adminRoutes(users, sessions, AdminAccess(admins, heldItems, LoginLimiter(clock), clock))
        batchSetRoutes(sessions, admins, BatchSetRepository(database), icons, clock)
        noticeRoutes(NoticeRepository(database, clock), sessions, noticeHub)
        friendRoutes(friends, friendGroups, offers, sessions, noticeHub, liveTrades, liveBattles, gyms)
        friendGroupRoutes(friendGroups, sessions, noticeHub)
        challengeRoutes(liveBattles, sessions)
        friendBattleRoutes(friendBattles, sessions)
        offerRoutes(offers, sessions, noticeHub)
        liveRoutes(liveTrades, liveBattles, sessions, liveSessions, noticeHub, liveOrigins)
        friendTeamRoutes(friendTeams, sessions)
    }
}
