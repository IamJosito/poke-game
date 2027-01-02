package dev.pokegame.captures

import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.copies
import dev.pokegame.support.describe
import dev.pokegame.support.execute
import dev.pokegame.support.giveCopies
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.unlock
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope

/** The saved teams of the shiny token shop. Ash is user 1 and their copies start at 1. */
class SavedTeamRoutesTest {
    private val empty = """200 {"slots":5,"teams":[]}"""
    private val notFound = """404 {"error":"That team does not exist"}"""

    @Test
    fun `without the upgrade or a session there is nothing`() = withApi {
        val ash = players("ash").first()
        giveCopies(ash, listOf(25))
        team(ash, "1")
        val locked = """403 {"error":"saved teams are not unlocked","code":"NOT_OWNED"}"""

        assertEquals(locked, list(ash))
        assertEquals(locked, save(ash, 0, "Main"))
        assertEquals(locked, rename(ash, 0, "Main"))
        assertEquals(locked, remove(ash, 0))
        assertEquals(locked, use(ash, 0))
        assertEquals("""401 {"error":"login required"}""", list("not-a-token"))
    }

    @Test
    fun `the current team is saved with a name in one of the five slots`() = withApi { db ->
        val ash = owner(db, listOf(25, 1, 4))
        assertEquals(empty, list(ash))
        team(ash, "2,1")

        assertEquals(
            """200 {"slots":5,"teams":[{"slot":4,"name":"League","inUse":true,"members":[""" +
                """{"copyId":2,"pokemonId":1,"shiny":false,"nickname":null,"state":"available"},""" +
                """{"copyId":1,"pokemonId":25,"shiny":false,"nickname":null,"state":"available"}]}]}""",
            save(ash, 4, "  League "),
        )
        assertEquals(notFound, save(ash, 5, "Sixth"))
        assertEquals(notFound, save(ash, -1, "None"))
    }

    @Test
    fun `a name is needed for a new team, of 1 to 20 characters`() = withApi { db ->
        val ash = owner(db, listOf(25))
        val bad = """400 {"error":"name must be 1 to 20 characters, none of them control ones"}"""

        assertEquals(bad, save(ash, 0, null))
        assertEquals(bad, save(ash, 0, "   "))
        assertEquals(bad, save(ash, 0, "a".repeat(21)))
        assertTrue(save(ash, 0, "😀".repeat(20)).startsWith("200 "))
        assertEquals(bad, rename(ash, 0, " "))
        assertEquals(bad, rename(ash, 0, null))
    }

    @Test
    fun `there is nothing to save with an empty team`() = withApi { db ->
        val ash = owner(db, listOf(25))
        team(ash, "")

        assertEquals("""409 {"error":"there is no team to save","code":"NO_TEAM"}""", save(ash, 0, "Main"))
    }

    @Test
    fun `saving over a team keeps its name`() = withApi { db ->
        val ash = owner(db, listOf(25, 1))
        save(ash, 1, "League")
        team(ash, "2")

        val over = save(ash, 1, null)

        assertContains(over, """"name":"League","inUse":true,"members":[{"copyId":2,""")
    }

    @Test
    fun `a team is renamed and deleted without touching its Pokémon`() = withApi { db ->
        val ash = owner(db, listOf(25, 1))
        save(ash, 0, "Main")
        val before = copies(ash)

        assertContains(rename(ash, 0, "Johto"), """"name":"Johto"""")
        assertEquals(notFound, rename(ash, 1, "Johto"))
        assertEquals(empty, remove(ash, 0))
        assertEquals(notFound, remove(ash, 0))
        assertEquals(notFound, use(ash, 0))
        assertEquals(before, copies(ash))
    }

    @Test
    fun `using a team changes it and the ones leaving go to the Boxes`() = withApi { db ->
        val ash = owner(db, listOf(25, 1, 4, 7))
        team(ash, "1,2")
        save(ash, 0, "First")
        team(ash, "4,3")
        save(ash, 1, "Second")

        val used = use(ash, 0)

        assertContains(used, """"name":"First","inUse":true""")
        assertContains(used, """"name":"Second","inUse":false""")
        assertEquals("1=T0 2=T1 3=1:2 4=1:3", places(ash))
    }

    @Test
    fun `the released, the sent and the busy are left out, and the rest is used`() = withApi { db ->
        val (ash, misty) = players("ash", "misty")
        db.unlock("saved-teams")
        giveCopies(ash, listOf(25, 1, 4, 7, 133))
        giveCopies(misty, listOf(25))
        postJson("/api/friends/requests", """{"username":"misty"}""", ash)
        postJson("/api/friends/requests", """{"username":"ash"}""", misty)
        team(ash, "1,2,3,4")
        save(ash, 0, "Catchers")
        team(ash, "5")
        client.delete("/api/captures/copies/1") { bearerAuth(ash) }
        postJson("/api/idle/farm/workers", """{"copyIds":[2]}""", ash)
        postJson("/api/friends/2/gifts", """{"copyId":3}""", ash)

        val listed = list(ash)
        assertContains(listed, """"copyId":1,"pokemonId":25,"shiny":false,"nickname":null,"state":"gone"""")
        assertContains(listed, """"copyId":2,"pokemonId":1,"shiny":false,"nickname":null,"state":"working"""")
        assertContains(listed, """"copyId":3,"pokemonId":4,"shiny":false,"nickname":null,"state":"reserved"""")

        assertContains(use(ash, 0), """"inUse":true""")
        assertTrue(places(ash).startsWith("4=T0 "), places(ash))
    }

    @Test
    fun `a parent at the daycare is left out, and said to be there`() = withApi { db ->
        val ash = owner(db, listOf(25, 1, 4))
        team(ash, "1,2")
        save(ash, 0, "Parents")
        team(ash, "3")
        db.execute("INSERT INTO daycare_pairs (user_id, slot, first_copy_id, second_copy_id) VALUES (1, 1, 2, 3)")
        // The one in the team now does not come back from the daycare to it
        db.execute("UPDATE pokemon_copies SET team_slot = NULL, box_number = 2, box_slot = 0 WHERE id = 3")

        assertContains(list(ash), """"copyId":2,"pokemonId":1,"shiny":false,"nickname":null,"state":"daycare"""")
        assertContains(use(ash, 0), """"inUse":true""")
        assertTrue(places(ash).startsWith("1=T0 "), places(ash))
    }

    @Test
    fun `with none of them available nothing changes`() = withApi { db ->
        val ash = owner(db, listOf(25, 1))
        team(ash, "1")
        save(ash, 0, "Alone")
        team(ash, "2")
        client.delete("/api/captures/copies/1") { bearerAuth(ash) }

        assertEquals(
            """409 {"error":"none of its Pokémon is available","code":"NONE_AVAILABLE"}""",
            use(ash, 0),
        )
        assertEquals("2=T0", places(ash))
    }

    @Test
    fun `with a battle halfway it changes as the team does anywhere else, and the battle goes on`() = withApi { db ->
        val ash = owner(db, listOf(25, 1))
        team(ash, "1")
        save(ash, 0, "One")
        team(ash, "2")
        val battle = postJson("/api/battles", """{"mode":"story"}""", ash)
        assertEquals(201, battle.status.value)
        val team = battle.bodyAsText().substringAfter(""""player":""").substringBefore(""""moves"""")
        assertContains(team, """"pokemonId":1,""")

        assertTrue(use(ash, 0).startsWith("200 "))

        assertTrue(places(ash).startsWith("1=T0"))
        // The battle started goes on with the copy it began with, Bulbasaur, not with the new team
        assertContains(client.get("/api/battles/current?mode=story") { bearerAuth(ash) }.bodyAsText(), team)
        assertEquals("2", copyIdsOfTheBattle(db))
    }

    @Test
    fun `nothing changes when the ones leaving do not fit in the Boxes`() = withApi { db ->
        val ash = owner(db, List(BOXES * BOX_SIZE) { 25 })
        team(ash, "1")
        save(ash, 0, "One")
        team(ash, "2,3")
        // The two slots that are free again
        giveCopies(ash, listOf(25, 25))

        assertEquals("""409 {"error":"the Boxes are full","code":"BOXES_FULL"}""", use(ash, 0))
        assertTrue(places(ash).startsWith("2=T0 3=T1 1201=1:0 1=1:1"), places(ash).take(40))
    }

    @Test
    fun `a team of another account is never touched`() = withApi { db ->
        val (ash, misty) = players("ash", "misty")
        db.unlock("saved-teams", 1)
        db.unlock("saved-teams", 2)
        giveCopies(ash, listOf(25))
        team(ash, "1")
        save(ash, 0, "Mine")

        assertEquals(empty, list(misty))
        assertEquals(notFound, use(misty, 0))
        assertEquals(notFound, rename(misty, 0, "Yours"))
        assertEquals(notFound, remove(misty, 0))
        assertContains(list(ash), """"name":"Mine"""")
    }

    @Test
    fun `two changes at once leave one whole team`() = withApi { db ->
        val ash = owner(db, listOf(25, 1, 4, 7, 133, 152))
        team(ash, "1,2,3")
        save(ash, 0, "First")
        team(ash, "4,5,6")
        save(ash, 1, "Second")

        val answers = coroutineScope {
            List(8) { async { use(ash, it % 2) } }.awaitAll()
        }

        assertTrue(answers.all { it.startsWith("200 ") }, answers.toString())
        val inTeam = places(ash).split(" ").filter { "=T" in it }.joinToString(" ")
        assertTrue(inTeam == "1=T0 2=T1 3=T2" || inTeam == "4=T0 5=T1 6=T2", inTeam)
    }

    @Test
    fun `two new teams at once in a slot keep one of them`() = withApi { db ->
        val ash = owner(db, listOf(25))

        val answers = coroutineScope { List(6) { async { save(ash, 0, "Team $it") } }.awaitAll() }

        assertTrue(answers.all { it.startsWith("200 ") }, answers.toString())
        assertEquals(1, Regex(""""slot":0""").findAll(list(ash)).count())
    }

    @Test
    fun `resetting an account deletes its saved teams`() = withApi { db ->
        val ash = owner(db, listOf(25))
        save(ash, 0, "Main")
        promoteLocalAdmins(db, "ash")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", ash)

        assertEquals("204", client.post("/api/admin/users/1/reset") { bearerAuth(ash) }.describe())
        db.unlock("saved-teams")

        assertEquals(empty, list(ash))
    }

    private fun copyIdsOfTheBattle(db: DataSource) = db.connection.use {
        it.createStatement().executeQuery("SELECT copy_ids FROM battles").run {
            next()
            getString(1)
        }
    }

    private suspend fun ApplicationTestBuilder.players(vararg names: String) = names.map { registerAndGetToken(it) }

    /** Ash with the upgrade and those Pokémon */
    private suspend fun ApplicationTestBuilder.owner(db: DataSource, pokemonIds: List<Int>): String {
        val ash = registerAndGetToken("ash")
        db.unlock("saved-teams")
        giveCopies(ash, pokemonIds)
        team(ash, "1")
        return ash
    }

    private suspend fun ApplicationTestBuilder.team(token: String, copyIds: String) {
        val answer = client.put("/api/captures/team") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"copyIds":[$copyIds]}""")
        }
        assertEquals(200, answer.status.value)
    }

    private suspend fun ApplicationTestBuilder.list(token: String) =
        client.get(PATH) { bearerAuth(token) }.describe()

    private suspend fun ApplicationTestBuilder.save(token: String, slot: Int, name: String?) =
        client.put("$PATH/$slot") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(named(name))
        }.describe()

    private suspend fun ApplicationTestBuilder.rename(token: String, slot: Int, name: String?) =
        client.patch("$PATH/$slot") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(named(name))
        }.describe()

    private suspend fun ApplicationTestBuilder.remove(token: String, slot: Int) =
        client.delete("$PATH/$slot") { bearerAuth(token) }.describe()

    private suspend fun ApplicationTestBuilder.use(token: String, slot: Int) =
        client.post("$PATH/$slot/use") { bearerAuth(token) }.describe()

    private fun named(name: String?) = if (name == null) "{}" else """{"name":"$name"}"""

    private suspend fun ApplicationTestBuilder.copies(token: String) =
        client.get("/api/captures/copies") { bearerAuth(token) }.bodyAsText()

    /** Every copy as `id=T<place>` in the team or `id=box:slot`. */
    private suspend fun ApplicationTestBuilder.places(token: String): String =
        client.get("/api/captures/copies") { bearerAuth(token) }.jsonObject().copies().joinToString(" ") {
            val place = it["teamSlot"].toString()
            if (place != "null") "${it.long("id")}=T$place" else "${it.long("id")}=${it["box"]}:${it["slot"]}"
        }

    private companion object {
        const val PATH = "/api/captures/saved-teams"
    }
}
