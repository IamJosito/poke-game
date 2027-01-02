package dev.pokegame.shinyshop

import dev.pokegame.battle.BattleState
import dev.pokegame.battle.Team
import dev.pokegame.battle.combatant
import dev.pokegame.battle.pokemon
import dev.pokegame.battle.withPlayer
import dev.pokegame.battle.withRival
import dev.pokegame.support.TestClock
import dev.pokegame.support.copies
import dev.pokegame.support.describe
import dev.pokegame.support.giveCopies
import dev.pokegame.support.int
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.string
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import java.time.Duration
import java.time.Instant
import javax.sql.DataSource
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.transactions.transaction

/** Draws [value] whenever out of a hundred, as Return Ball does, and is unlucky in the rest */
private class Percent(private val value: Int) : Random() {
    override fun nextBits(bitCount: Int) = 0
    override fun nextInt(until: Int) = if (until == 100) value else until - 1
    override fun nextDouble() = 0.999
}

/** Gentle Hit, Return Ball, Lasting Berries and Eternal Berries. Ash is user 1. */
class BattleUpgradesRoutesTest {
    private val catalog = ShinyCatalog.load()

    @Test
    fun `the four upgrades of battles are on sale`() {
        for (id in listOf(GENTLE_HIT, RETURN_BALL, LASTING_BERRIES, ETERNAL_BERRIES)) {
            assertTrue(catalog[id].available, id)
        }
    }

    @Test
    fun `the switch is only there with the upgrade, is kept between battles and holds the wild one at 1 HP`() =
        withApi { db ->
            val ash = trainer(db)

            assertEquals("""409 {"error":"That upgrade is not yours","code":"NOT_OWNED"}""", flip(ash, "true"))
            assertFalse("gentleHit" in start(ash).jsonObject())

            db.own(GENTLE_HIT)
            var battle = start(ash).jsonObject()
            assertEquals("false", battle["gentleHit"].toString())
            assertEquals("""200 {"enabled":true}""", flip(ash, "true"))

            // The battle there was takes it from its next turn, and a new one from the start
            db.rival(hp = 1)
            battle = turn(ash, battle, """{"type":"move","move":"swift"}""").jsonObject().battle()
            assertEquals("true", battle["gentleHit"].toString())
            assertEquals(1, battle.members("rival").single().int("hp"))
            assertEquals("CHOOSING", battle.string("phase"))
            assertEquals("true", start(ash).jsonObject()["gentleHit"].toString())

            // Turned off halfway, the same move knocks it out
            battle = start(ash).jsonObject()
            flip(ash, "false")
            db.rival(hp = 1)
            assertEquals("WON", turn(ash, battle, """{"type":"move","move":"swift"}""").jsonObject().battle().string("outcome"))

            // Against trainers there is none
            flip(ash, "true")
            assertFalse("gentleHit" in start(ash, "story").jsonObject())
            assertEquals("400", flip(ash, "\"yes\"").take(3))
        }

    @Test
    fun `a ball that fails comes back half of the times, with the upgrade only`() {
        for ((drawn, owned, back) in listOf(Triple(49, true, true), Triple(50, true, false), Triple(0, false, false))) {
            withApi(random = Percent(drawn)) { db ->
                val ash = trainer(db)
                if (owned) db.own(RETURN_BALL)
                val battle = start(ash).jsonObject()
                db.rival(hp = 30)

                val played = turn(ash, battle, ball("normal")).jsonObject()

                assertEquals(if (back) 5 else 4, balls(ash), "$drawn $owned")
                val thrown = played.events().single { it.string("type") == "ball" }
                assertEquals(if (back) "true" else null, thrown["returned"]?.toString())
            }
        }
    }

    @Test
    fun `a ball that catches never comes back`() = withApi(random = Percent(0)) { db ->
        val ash = trainer(db)
        db.own(RETURN_BALL)
        db.run("UPDATE inventory_items SET item_id = 'master-ball'")
        val battle = start(ash).jsonObject()

        val played = turn(ash, battle, """{"type":"ball","ball":"master-ball","throw":"normal"}""").jsonObject()

        assertEquals("CAUGHT", played.battle().string("outcome"))
        // The one thrown of the five is spent
        assertEquals(4, balls(ash, "master-ball"))
    }

    @Test
    fun `lasting berries work ten minutes and several at once`() {
        val clock = TestClock(Instant.parse("2026-12-07T10:00:00Z"))
        withApi(clock = clock) { db ->
            val ash = trainer(db)
            db.berries("cheri-berry", 3)
            db.berries("occa-berry", 2)

            use(ash, "cheri-berry")
            db.own(LASTING_BERRIES)
            // The one that was working keeps its time
            assertEquals(listOf("cheri-berry" to 180L), working(ash))

            clock.advance(Duration.ofMinutes(1))
            assertEquals(listOf("occa-berry" to 600L, "cheri-berry" to 120L), use(ash, "occa-berry").working())
            // The same one again starts over, and the other stays
            assertEquals(listOf("cheri-berry" to 600L, "occa-berry" to 600L), use(ash, "cheri-berry").working())
            assertContains(inventory(ash).toString(), """"activeBerry":{"id":"cheri-berry"""")

            clock.advance(Duration.ofMinutes(10))
            assertEquals(emptyList(), working(ash))
        }
    }

    @Test
    fun `without the upgrade a berry replaces the one working and the list is not told`() = withApi { db ->
        val ash = trainer(db)
        db.berries("cheri-berry", 1)
        db.berries("occa-berry", 1)

        use(ash, "cheri-berry")
        val after = use(ash, "occa-berry")

        assertEquals("occa-berry", (after["activeBerry"] as JsonObject).string("id"))
        assertFalse("activeBerries" in after)
        assertEquals("1", db.value("SELECT count(*) FROM active_berries"))
    }

    @Test
    fun `an eaten berry comes back when the battle is given up, fled, won or lost, and no more than that`() {
        for (end in listOf("abandon", "flee", "win", "lose", "catch")) {
            for (eternal in listOf(true, false)) {
                withApi { db ->
                    val ash = trainer(db)
                    if (eternal) db.own(ETERNAL_BERRIES)
                    db.run("UPDATE pokemon_copies SET held_item = 'sitrus-berry', moves = 'splash,swift'")
                    db.berries("sitrus-berry", 1)
                    db.run("INSERT INTO inventory_items (user_id, item_id, quantity) SELECT id, 'master-ball', 1 FROM users")
                    val battle = start(ash).jsonObject()
                    db.rig { state ->
                        state.withPlayer { it.copy(hp = it.stats.hp / 2) }
                            .copy(rival = Team(listOf(combatant(pokemon(143, 100, "splash")))))
                    }
                    val eaten = turn(ash, battle, """{"type":"move","move":"splash"}""").jsonObject().battle()
                    // Within the battle it stays eaten
                    assertEquals(JsonNull, eaten.members("player").single()["heldItem"] ?: JsonNull)
                    assertEquals(null to 1, held(ash))

                    val answer = when (end) {
                        "abandon" -> client.delete("/api/battles/${battle.long("id")}") { bearerAuth(ash) }.jsonObject()
                        "flee" -> turn(ash, eaten, """{"type":"flee"}""").jsonObject()
                        "win" -> {
                            db.rival(hp = 1, rebuild = false)
                            turn(ash, eaten, """{"type":"move","move":"swift"}""").jsonObject()
                        }
                        "lose" -> {
                            db.rig { state ->
                                state.withPlayer { it.copy(hp = 1) }
                                    .withRival { it.copy(moves = combatant(pokemon(143, 100, "swift")).moves) }
                            }
                            turn(ash, eaten, """{"type":"move","move":"splash"}""").jsonObject()
                        }
                        else -> turn(ash, eaten, """{"type":"ball","ball":"master-ball","throw":"normal"}""").jsonObject()
                    }

                    val told = (answer["berries"] as JsonArray).single().toString()
                    assertEquals("sitrus-berry" to if (eternal) 1 else 0, held(ash), "$end $eternal")
                    assertEquals(eternal, "\"returned\":true" in told, "$end $told")
                }
            }
        }
    }

    @Test
    fun `the reset of an account forgets the switch`() = withApi { db ->
        val ash = trainer(db)
        db.own(GENTLE_HIT)
        flip(ash, "true")

        transaction(Database.connect(db)) { forgetBattleUpgrades(1) }

        assertEquals("0", db.value("SELECT count(*) FROM gentle_hits"))
    }

    /** An account with a level 50 Charizard as its team and 5 Poké Balls */
    private suspend fun ApplicationTestBuilder.trainer(db: DataSource): String {
        val token = registerAndGetToken("ash")
        giveCopies(token, listOf(6))
        val ids = client.get("/api/captures/copies") { bearerAuth(token) }.jsonObject().copies().map { it.long("id") }
        client.put("/api/captures/team") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"copyIds":$ids}""")
        }
        db.run("UPDATE pokemon_copies SET level = 50, moves = 'swift', ability = 'run-away'")
        inventory(token)
        db.run("DELETE FROM inventory_items")
        db.run("INSERT INTO inventory_items (user_id, item_id, quantity) SELECT id, 'poke-ball', 5 FROM users")
        return token
    }

    private suspend fun ApplicationTestBuilder.start(token: String, mode: String = "wild") =
        postJson("/api/battles", """{"mode":"$mode"}""", token)

    private suspend fun ApplicationTestBuilder.turn(token: String, battle: JsonObject, action: String) = postJson(
        "/api/battles/${battle.long("id")}/turn",
        """{"version":${battle.int("version")},"action":$action}""",
        token,
    )

    private fun ball(quality: String) = """{"type":"ball","ball":"poke-ball","throw":"$quality"}"""

    private suspend fun ApplicationTestBuilder.flip(token: String, enabled: String) =
        client.put("/api/battles/gentle-hit") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"enabled":$enabled}""")
        }.describe()

    private suspend fun ApplicationTestBuilder.inventory(token: String) =
        client.get("/api/inventory") { bearerAuth(token) }.jsonObject()

    private suspend fun ApplicationTestBuilder.balls(token: String, ball: String = "poke-ball") =
        (inventory(token)["pokeballs"] as JsonArray).map { it as JsonObject }
            .find { it.string("id") == ball }?.int("quantity") ?: 0

    private suspend fun ApplicationTestBuilder.use(token: String, berry: String) =
        postJson("/api/inventory/berries", """{"berry":"$berry"}""", token).jsonObject()

    private suspend fun ApplicationTestBuilder.working(token: String) = inventory(token).working()

    private fun JsonObject.working() = (this["activeBerries"] as JsonArray).map { it as JsonObject }
        .map { it.string("id") to it.long("secondsLeft") }

    /** What the only copy holds and the Sitrus Berries in the bag */
    private suspend fun ApplicationTestBuilder.held(token: String): Pair<String?, Int> {
        val bag = client.get("/api/held-items") { bearerAuth(token) }.jsonObject()["items"] as JsonArray
        val left = bag.map { it as JsonObject }.find { it.string("id") == "sitrus-berry" }?.int("quantity") ?: 0
        val copy = client.get("/api/captures/copies") { bearerAuth(token) }.jsonObject().copies().first()
        return copy["heldItem"]?.takeIf { it != JsonNull }?.jsonPrimitive?.content to left
    }

    private fun JsonObject.battle() = this["battle"] as JsonObject

    private fun JsonObject.events() = (this["events"] as JsonArray).map { it as JsonObject }

    private fun JsonObject.members(side: String) =
        ((this[side] as JsonObject)["members"] as JsonArray).map { it as JsonObject }

    private fun DataSource.berries(berry: String, quantity: Int) =
        run("INSERT INTO inventory_items (user_id, item_id, quantity) SELECT id, '$berry', $quantity FROM users")

    private fun DataSource.own(upgrade: String) =
        run("INSERT INTO shiny_upgrades (user_id, upgrade_id, bought_at) VALUES (1, '$upgrade', now())")

    /** The wild one is a Snorlax with that [hp] that does nothing, or the one there was with that [hp] */
    private fun DataSource.rival(hp: Int, rebuild: Boolean = true) = rig { state ->
        val rival = if (rebuild) combatant(pokemon(143, 100, "splash")) else state.rival.current
        state.copy(rival = Team(listOf(rival.copy(hp = hp))))
    }

    private fun DataSource.value(sql: String): String? = connection.use { connection ->
        connection.createStatement().use { statement ->
            statement.executeQuery(sql).use { if (it.next()) it.getString(1) else null }
        }
    }

    private fun DataSource.run(sql: String) {
        connection.use { connection -> connection.createStatement().use { it.execute(sql) } }
    }

    /** Rewrites the saved battle, so what happens next does not depend on chance */
    private fun DataSource.rig(change: (BattleState) -> BattleState) {
        val state = Json.decodeFromString<BattleState>(checkNotNull(value("SELECT state FROM battles")))
        connection.use { connection ->
            connection.prepareStatement("UPDATE battles SET state = ?").use {
                it.setString(1, Json.encodeToString(change(state)))
                it.executeUpdate()
            }
        }
    }
}
