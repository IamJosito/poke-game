package dev.pokegame.shinyshop

import dev.pokegame.battle.BattleState
import dev.pokegame.battle.Team
import dev.pokegame.battle.combatant
import dev.pokegame.battle.pokemon
import dev.pokegame.support.TestClock
import dev.pokegame.support.copies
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
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import java.time.Duration
import java.time.Instant
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

/** The Protected streak, the Golden streak and the Fame. Ash is user 1. */
class StreakAndFameRoutesTest {
    @Test
    fun `without the Protected streak every loss ends it`() = withApi { db ->
        val ash = ash()
        db.streak(4)

        val lost = lose(ash, db)

        assertEquals(0, streakOf(lost))
        assertNull(lost["streakProtected"])
    }

    @Test
    fun `the first loss of each day keeps the streak, and its reputation tier`() = withApi { db ->
        val ash = ash()
        db.own("protected-streak")
        db.streak(4)

        val first = lose(ash, db)

        assertEquals("true", first["streakProtected"].toString())
        assertEquals(4, streakOf(first))
        assertEquals(20, zones(ash).int("reputationMultiplier"))
        val second = lose(ash, db)
        assertNull(second["streakProtected"])
        assertEquals(0, streakOf(second))
    }

    @Test
    fun `with no streak there is nothing to protect, so the pardon is kept`() = withApi { db ->
        val ash = ash()
        db.own("protected-streak")

        assertNull(lose(ash, db)["streakProtected"])
        db.streak(2)
        assertEquals("true", lose(ash, db)["streakProtected"].toString())
    }

    @Test
    fun `giving up counts as losing`() = withApi { db ->
        val ash = ash()
        db.own("protected-streak")
        db.streak(4)
        val battle = start(ash)

        val left = client.delete("/api/battles/${battle.long("id")}") { bearerAuth(ash) }.jsonObject()

        assertEquals("true", left["streakProtected"].toString())
        assertEquals(4, zones(ash).int("streak"))
        // Another battle in the place of one halfway is giving it up too, and the pardon is gone
        start(ash)
        start(ash)
        assertEquals(0, zones(ash).int("streak"))
    }

    @Test
    fun `the day changes at midnight in Spain, in winter and in summer`() {
        // 23:30 in Madrid, an hour ahead of UTC in January and two after the change of the 28th of March
        for (evening in listOf("2027-01-10T22:30:00Z", "2027-03-28T21:30:00Z")) {
            val clock = TestClock(Instant.parse(evening))
            withApi(clock) { db ->
                val ash = ash()
                db.own("protected-streak")
                db.streak(4)

                assertEquals(4, streakOf(lose(ash, db)))
                clock.advance(Duration.ofHours(1))
                assertEquals(4, streakOf(lose(ash, db)), evening)
                assertEquals(0, streakOf(lose(ash, db)))
            }
        }
    }

    @Test
    fun `the Golden streak raises the extra money up to twice as much`() = withApi { db ->
        val ash = ash()
        db.streak(15)
        assertEquals(50, zones(ash).int("streakBonus"))

        db.own("golden-streak")
        assertEquals(75, zones(ash).int("streakBonus"))
        db.execute("UPDATE reputation SET battle_streak = 40")
        assertEquals(100, zones(ash).int("streakBonus"))
        assertEquals(100, postJson("/api/battles", """{"mode":"story","zone":"pradera"}""", ash).jsonObject().int("streakBonus"))
    }

    @Test
    fun `Fame adds a quarter to a battle, a capture, the arcade and what the gyms and the tournament tell`() =
        withApi { db ->
            val ash = ash()
            val before = told(ash)
            db.own("fame")

            val after = told(ash)

            assertEquals(before.map { (it * 5 + 3) / 4 }, after)
        }

    @Test
    fun `a battle won and a capture pay the Fame they tell`() = withApi { db ->
        val ash = ash()
        db.own("fame")
        db.execute("UPDATE pokemon_copies SET level = 15, moves = 'swift'")
        val battle = start(ash)
        db.rig { state ->
            val rival = combatant(pokemon(RATTATA, 40, "tackle")).copy(hp = 1)
            val player = state.player.current.let { it.copy(stats = it.stats.copy(speed = 999)) }
            state.copy(player = state.player.copy(members = listOf(player)), rival = Team(listOf(rival)))
        }

        val won = turn(ash, battle, "swift")

        // 21 by 1.5 of the streak of one and 1.25 of the Fame
        val rewards = (won["events"] as JsonArray).map { it as JsonObject }.single { it.string("type") == "rewards" }
        assertEquals(40, rewards.int("reputation"))
        assertEquals(40, client.get("/api/reputation") { bearerAuth(ash) }.jsonObject().int("points"))

        val arcade = postJson("/api/arcade/captures", """{"pokemonId":150}""", ash).jsonObject()
        // A legendary: 100 / 4 by 1.5 by 1.25
        assertEquals(47, arcade.int("reputationGained"))

        val met = postJson("/api/encounters", "{}", ash).jsonObject()
        val caught = client.put("/api/captures/encounter/${met.string("encounterId")}") {
            bearerAuth(ash)
            contentType(ContentType.Application.Json)
            setBody("{}")
        }.jsonObject()
        // A capture of the story by 1.1, its first of the streak, or by the tier of 1.5, and the Fame
        assertEquals("true", (caught.int("reputationGained") in listOf(19, 47, 94, 188)).toString(), caught.toString())
        assertEquals(40 + 47 + caught.int("reputationGained"), total(ash))
    }

    /** What the gyms, the league and the tournament say winning would give now */
    private suspend fun ApplicationTestBuilder.told(token: String): List<Int> {
        val gyms = client.get("/api/gyms") { bearerAuth(token) }.jsonObject()["normal"] as JsonObject
        val tier = (gyms["tiers"] as JsonArray).first() as JsonObject
        val leader = (tier["leaders"] as JsonArray).first() as JsonObject
        val league = gyms["league"] as JsonObject
        val tournament = client.get("/api/tournament") { bearerAuth(token) }.jsonObject()["rewards"] as JsonObject
        return listOf(
            (leader["firstReward"] as JsonObject).int("reputation"),
            (leader["repeatReward"] as JsonObject).int("reputation"),
            (league["firstReward"] as JsonObject).int("reputation"),
            (tournament["win"] as JsonObject).int("reputation"),
        )
    }

    private suspend fun ApplicationTestBuilder.total(token: String): Int {
        val standing = client.get("/api/reputation") { bearerAuth(token) }.jsonObject()
        val level = standing.int("level")
        return (1 until level).sumOf { 100 + 10 * (it - 1) } + standing.int("points")
    }

    private suspend fun ApplicationTestBuilder.ash(): String {
        val ash = registerAndGetToken("ash")
        giveCopies(ash, listOf(CHARMANDER))
        val id = client.get("/api/captures/copies") { bearerAuth(ash) }.jsonObject().copies().single().long("id")
        client.put("/api/captures/team") {
            bearerAuth(ash)
            contentType(ContentType.Application.Json)
            setBody("""{"copyIds":[$id]}""")
        }
        return ash
    }

    private suspend fun ApplicationTestBuilder.zones(token: String) =
        client.get("/api/battles/zones") { bearerAuth(token) }.jsonObject()

    private suspend fun ApplicationTestBuilder.start(token: String) =
        postJson("/api/battles", """{"mode":"story"}""", token).jsonObject()

    private suspend fun ApplicationTestBuilder.turn(token: String, battle: JsonObject, move: String) = postJson(
        "/api/battles/${battle.long("id")}/turn",
        """{"version":${battle.int("version")},"action":{"type":"move","move":"$move"}}""",
        token,
    ).jsonObject()

    /** A story battle lost in one turn */
    private suspend fun ApplicationTestBuilder.lose(token: String, database: DataSource): JsonObject {
        val battle = start(token)
        database.rig { state ->
            val rival = combatant(pokemon(RATTATA, 40, "swift"))
            val player = state.player.current.copy(hp = 1)
            state.copy(
                player = state.player.copy(members = listOf(player)),
                rival = Team(listOf(rival.copy(stats = rival.stats.copy(speed = 999)))),
            )
        }
        val move = (((battle["player"] as JsonObject)["members"] as JsonArray).first() as JsonObject)["moves"] as JsonArray
        return turn(token, battle, (move.first() as JsonObject).string("id"))
    }

    private fun streakOf(turn: JsonObject) = (turn["battle"] as JsonObject).int("streak")

    private fun DataSource.streak(wins: Int) =
        execute("INSERT INTO reputation (user_id, battle_streak) SELECT id, $wins FROM users")

    private fun DataSource.rig(change: (BattleState) -> BattleState) {
        connection.use { connection ->
            val state = connection.createStatement().use { statement ->
                statement.executeQuery("SELECT state FROM battles").use {
                    it.next()
                    Json.decodeFromString<BattleState>(it.getString(1))
                }
            }
            connection.prepareStatement("UPDATE battles SET state = ?").use {
                it.setString(1, Json.encodeToString(change(state)))
                it.executeUpdate()
            }
        }
    }

    private companion object {
        const val CHARMANDER = 4
        const val RATTATA = 19
    }
}
