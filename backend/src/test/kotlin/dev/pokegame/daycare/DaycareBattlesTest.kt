package dev.pokegame.daycare

import dev.pokegame.battle.BattleState
import dev.pokegame.battle.Team
import dev.pokegame.battle.combatant
import dev.pokegame.battle.pokemon
import dev.pokegame.support.describe
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.int
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.serialization.json.Json
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

private const val CHARMANDER = 4
private const val DITTO = 132
private const val RATTATA = 19

private val MEDALS = listOf("brock", "misty", "whitney", "morty", "norman", "winona", "pryce", "clair")

class DaycareBattlesTest {
    @Test
    fun `three wins leave an egg, the next ones hatch it and a ready one waits`() = withApi { database ->
        val ash = breeder(database)

        val seen = List(9) {
            win(ash, database, "story")
            database.progress().single()
        }

        assertEquals(
            listOf(
                "breeding 1/3", "breeding 2/3", "incubating 0/4", "incubating 1/4", "incubating 2/4",
                "incubating 3/4", "ready 4/4", "ready 4/4", "ready 4/4",
            ),
            seen,
        )
        assertTrue(hatch(ash, database.strings("SELECT id FROM daycare_pairs").single()).startsWith("200 "))
        win(ash, database, "story")
        assertEquals(listOf("breeding 1/3"), database.progress())
    }

    @Test
    fun `a battle counts for every couple at once`() = withApi { database ->
        val ash = breeder(database)
        database.grant("daycare-slots")
        val ids = give(ash, CHARMANDER, DITTO, CHARMANDER, DITTO)
        win(ash, database, "story")
        leave(ash, ids[0], ids[1])
        win(ash, database, "story")
        leave(ash, ids[2], ids[3])

        win(ash, database, "story")
        win(ash, database, "story")

        assertEquals(listOf("incubating 1/4", "incubating 0/4", "breeding 2/3"), database.progress())
    }

    @Test
    fun `wins of the arcade, of wild ones and of catches count, and losses do not`() = withApi { database ->
        val ash = breeder(database)

        win(ash, database, "arcade")
        assertEquals(listOf("breeding 1/3"), database.progress())

        win(ash, database, "wild")
        assertEquals(listOf("breeding 2/3"), database.progress())

        database.run("INSERT INTO inventory_items (user_id, item_id, quantity) SELECT id, 'master-ball', 1 FROM users ON CONFLICT (user_id, item_id) DO UPDATE SET quantity = 1")
        val wild = start(ash, """{"mode":"wild"}""")
        database.rig("wild") { state -> state.copy(rival = Team(listOf(combatant(pokemon(RATTATA, 12, "splash"))))) }
        val caught = turn(ash, wild, """{"type":"ball","ball":"master-ball","throw":"normal"}""")
        assertTrue(""""outcome":"CAUGHT"""" in caught, caught)
        assertEquals(listOf("incubating 0/4"), database.progress())

        val lost = start(ash, """{"mode":"story"}""")
        database.rig("story") { state ->
            val mine = state.player.current.let { it.copy(hp = 1, stats = it.stats.copy(speed = 1)) }
            state.copy(player = Team(listOf(mine)), rival = Team(listOf(combatant(pokemon(RATTATA, 40, "swift")))))
        }
        assertTrue(""""outcome":"LOST"""" in turn(ash, lost))
        val given = start(ash, """{"mode":"story"}""")
        client.delete("/api/battles/${given.first}") { bearerAuth(ash) }
        assertEquals(listOf("incubating 0/4"), database.progress())
    }

    @Test
    fun `a battle counts once however often its turn is sent`() = withApi { database ->
        val ash = breeder(database)
        val battle = start(ash, """{"mode":"story"}""")
        database.almostWon("story")

        turn(ash, battle)
        assertTrue(turn(ash, battle).startsWith("409 "))

        assertEquals(listOf("breeding 1/3"), database.progress())
    }

    @Test
    fun `wins against leaders, the league and the tournament count`() = withApi { database ->
        val ash = breeder(database)
        val fighter = database.strings("SELECT id FROM pokemon_copies WHERE team_slot = 0").single()
        database.run("UPDATE pokemon_copies SET level = 55 WHERE id = $fighter")

        win(ash, database, "gym", """{"mode":"gym","leader":"brock","team":[$fighter]}""")
        assertEquals(listOf("breeding 1/3"), database.progress())

        MEDALS.drop(1).forEach {
            database.run("INSERT INTO gym_wins (user_id, difficulty, leader, won_at) SELECT id, 'normal', '$it', now() FROM users")
        }
        val entered = postJson("/api/gyms/league", """{"team":[$fighter]}""", ash).describe()
        assertTrue(entered.startsWith("201 "), entered)
        win(ash, database, "league")
        assertEquals(listOf("breeding 2/3"), database.progress())

        postJson("/api/tournament", "", ash)
        win(ash, database, "tournament")
        assertEquals(listOf("incubating 0/4"), database.progress())
    }

    @Test
    fun `a parent that can no longer breed leaves no egg`() = withApi { database ->
        val ash = breeder(database)
        repeat(2) { win(ash, database, "story") }
        database.run("UPDATE pokemon_copies SET pokemon_id = 30 WHERE pokemon_id = 4 AND team_slot IS NULL")

        win(ash, database, "story")

        assertEquals(listOf("breeding 2/3"), database.progress())
    }

    /** An account with a Charizard in its team and a couple at the daycare */
    private suspend fun ApplicationTestBuilder.breeder(database: DataSource): String {
        val ash = registerAndGetToken("ash")
        val (fighter) = give(ash, 6)
        client.put("/api/captures/team") {
            bearerAuth(ash)
            contentType(ContentType.Application.Json)
            setBody("""{"copyIds":[$fighter]}""")
        }
        val (charmander, ditto) = give(ash, CHARMANDER, DITTO)
        database.run("UPDATE pokemon_copies SET level = 50, moves = 'swift', ability = 'run-away' WHERE id = $fighter")
        assertTrue(leave(ash, charmander, ditto).startsWith("200 "))
        return ash
    }

    /** The id and version of the battle started */
    private suspend fun ApplicationTestBuilder.start(token: String, body: String): Pair<Long, Int> {
        val battle = postJson("/api/battles", body, token).jsonObject()
        return battle.long("id") to battle.int("version")
    }

    private suspend fun ApplicationTestBuilder.turn(
        token: String,
        battle: Pair<Long, Int>,
        action: String = """{"type":"move","move":"swift"}""",
    ) = postJson("/api/battles/${battle.first}/turn", """{"version":${battle.second},"action":$action}""", token).describe()

    private suspend fun ApplicationTestBuilder.win(
        token: String,
        database: DataSource,
        mode: String,
        body: String = """{"mode":"$mode"}""",
    ) {
        val battle = start(token, body)
        database.almostWon(mode)
        val answer = turn(token, battle)
        assertTrue(""""outcome":"WON"""" in answer, answer)
    }

    /** The rival has only a Rattata about to faint left, and the player goes first */
    private fun DataSource.almostWon(mode: String) = rig(mode) { state ->
        val fighter = combatant(pokemon(6, 55, "swift"))
        state.copy(
            player = Team(listOf(fighter.copy(stats = fighter.stats.copy(speed = 999)))),
            rival = Team(listOf(combatant(pokemon(RATTATA, 40, "splash")).copy(hp = 1))),
        )
    }

    private fun DataSource.rig(mode: String, change: (BattleState) -> BattleState) {
        val saved = strings("SELECT state FROM battles WHERE mode = '$mode'").single()
        connection.use { connection ->
            connection.prepareStatement("UPDATE battles SET state = ? WHERE mode = '$mode'").use {
                it.setString(1, Json.encodeToString(change(Json.decodeFromString<BattleState>(saved))))
                it.executeUpdate()
            }
        }
    }
}
