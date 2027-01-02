package dev.pokegame.camp

import dev.pokegame.battle.BattleState
import dev.pokegame.battle.ExperienceMultipliers
import dev.pokegame.battle.Team
import dev.pokegame.battle.combatant
import dev.pokegame.battle.experienceFor
import dev.pokegame.battle.pokemon
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.promoteLocalAdmins
import dev.pokegame.shinyshop.execute
import dev.pokegame.shinyshop.own
import dev.pokegame.support.TEST_PASSWORD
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
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val CHARMANDER = 4
private const val CHARMELEON = 5
private const val SQUIRTLE = 7
private const val RATTATA = 19
private const val PIKACHU = 25
private const val EEVEE = 133
private const val DITTO = 132

/** The Camp: who may be in it and what they get. The team of ash, user 1, is a Charmander. */
class CampRoutesTest {
    private val empty = """200 {"slots":3,"members":[]}"""

    private fun conflict(message: String, code: String) = """409 {"error":"$message","code":"$code"}"""

    @Test
    fun `without the upgrade there is no camp`() = withApi {
        val ash = ash()
        val box = boxed(ash, SQUIRTLE)

        assertEquals("""200 {"slots":0,"members":[]}""", camp(ash))
        assertEquals(conflict("the camp is not yours", "CAMP_CLOSED"), put(ash, 1, box))
        assertEquals("""401 {"error":"login required"}""", client.get("/api/camp").describe())
    }

    @Test
    fun `those of the Boxes go in and out of its places`() = withApi { db ->
        val ash = ash()
        db.own("camp")
        val first = boxed(ash, SQUIRTLE)
        val second = boxed(ash, PIKACHU)
        val team = copies(ash).single { it.int("pokemonId") == CHARMANDER }.long("id")

        assertEquals(empty, camp(ash))
        assertEquals("""200 {"slots":3,"members":[{"place":2,"copyId":$first}]}""", put(ash, 2, first))
        assertEquals(conflict("it is in the camp already", "ALREADY_IN_CAMP"), put(ash, 1, first))
        assertEquals(conflict("the place is taken", "PLACE_TAKEN"), put(ash, 2, second))
        assertEquals(conflict("it is in the team", "IN_TEAM"), put(ash, 1, team))
        assertEquals("""404 {"error":"no such place"}""", put(ash, 4, second))
        assertEquals("""404 {"error":"copy not found"}""", put(ash, 1, 9999))
        assertEquals("""404 {"error":"copy not found"}""", put(registerAndGetToken("gary").also { db.own("camp", userId = 2) }, 1, second))

        assertEquals(empty, client.delete("/api/camp/2") { bearerAuth(ash) }.describe())
        assertEquals(empty, client.delete("/api/camp/2") { bearerAuth(ash) }.describe())
    }

    @Test
    fun `joining the team or being released takes it out`() = withApi { db ->
        val ash = ash()
        db.own("camp")
        val first = boxed(ash, SQUIRTLE)
        val second = boxed(ash, PIKACHU)
        put(ash, 1, first)
        put(ash, 2, second)
        val team = copies(ash).single { it.int("pokemonId") == CHARMANDER }.long("id")

        team(ash, team, first)
        // Back in the Boxes, it does not go back to the Camp
        team(ash, team)
        assertEquals("""200 {"slots":3,"members":[{"place":2,"copyId":$second}]}""", camp(ash))

        client.delete("/api/captures/copies/$second") { bearerAuth(ash) }
        assertEquals(empty, camp(ash))
    }

    @Test
    fun `a reserved one cannot go in`() = withApi { db ->
        val ash = ash()
        registerAndGetToken("gary")
        db.own("camp")
        val copy = boxed(ash, SQUIRTLE)
        db.offer(copy)

        assertEquals(conflict("it is reserved for a friend", "COPY_RESERVED"), put(ash, 1, copy))
    }

    @Test
    fun `two requests at once do not share a place nor take two`() = withApi { db ->
        val ash = ash()
        db.own("camp")
        val first = boxed(ash, SQUIRTLE)
        val second = boxed(ash, PIKACHU)

        val samePlace = coroutineScope { listOf(first, second).map { async { put(ash, 1, it) } }.awaitAll() }
        assertEquals(1, samePlace.count { it.startsWith("200 ") })
        client.delete("/api/camp/1") { bearerAuth(ash) }

        val sameCopy = coroutineScope { listOf(1, 2).map { async { put(ash, it, first) } }.awaitAll() }
        assertEquals(1, sameCopy.count { it.startsWith("200 ") })
        assertEquals(1, sameCopy.count { it == conflict("it is in the camp already", "ALREADY_IN_CAMP") })
    }

    @Test
    fun `it gets half of each win, whatever the global items, and levels up and evolves`() = withApi { db ->
        val ash = ash()
        db.own("camp")
        val camper = boxed(ash, CHARMANDER)
        val almost = Pokedex.experienceToNext(CHARMANDER, 15, 0) - 1
        db.execute("UPDATE pokemon_copies SET level = 15, experience = $almost WHERE id = $camper")
        put(ash, 1, camper)

        val result = win(ash, db, rivalLevel = 40)

        val told = result.camp().single()
        // 40 rival, 15 own: what one that fought would get, halved
        val gained = told.int("gained")
        assertEquals(expected(15, 40, 0.5), gained)
        assertEquals(15, told.int("fromLevel"))
        assertEquals(CHARMELEON, told.int("evolvedTo"))
        val saved = copies(ash).single { it.long("id") == camper }
        assertEquals(CHARMELEON, saved.int("pokemonId"))
        assertEquals(told.int("level"), saved.int("level"))
    }

    @Test
    fun `with the Lucky Egg and Early growth it counts them, and Everstone keeps it as it is`() = withApi { db ->
        val ash = ash()
        db.own("camp", "early-growth")
        db.execute("INSERT INTO held_items (user_id, item_id) VALUES (1, 'lucky-egg')")
        val camper = boxed(ash, CHARMANDER)
        db.execute("UPDATE pokemon_copies SET level = 15, held_item = 'everstone' WHERE id = $camper")
        put(ash, 1, camper)

        val told = win(ash, db, rivalLevel = 5).camp().single()

        assertEquals(expected(15, 5, 0.5 * 1.5 * 2), told.int("gained"))
        assertNull(told["evolvedTo"])
    }

    @Test
    fun `nothing for one of level 100, a reserved one, nor without the upgrade`() = withApi { db ->
        val ash = ash()
        registerAndGetToken("gary")
        val maxed = boxed(ash, SQUIRTLE)
        val offered = boxed(ash, PIKACHU)
        val other = boxed(ash, EEVEE)
        db.own("camp")
        put(ash, 1, maxed)
        put(ash, 2, offered)
        put(ash, 3, other)
        db.execute("UPDATE pokemon_copies SET level = 100 WHERE id = $maxed")
        db.offer(offered)

        assertEquals(listOf(other), win(ash, db).camp().map { it.long("copyId") })

        db.execute("DELETE FROM shiny_upgrades")
        assertNull(win(ash, db)["camp"])
    }

    @Test
    fun `a parent of the daycare trains and evolves in the camp, and the egg there is does not change`() = withApi { db ->
        val ash = ash()
        db.own("camp")
        val parent = boxed(ash, CHARMANDER)
        val ditto = boxed(ash, DITTO)
        val left = postJson("/api/daycare/pairs", """{"copyIds":[$parent,$ditto]}""", ash)
        assertEquals(200, left.status.value, left.describe())
        db.execute(
            """INSERT INTO daycare_eggs (pair_id, hatchling, wins, battles_needed)
            SELECT id, '{"pokemon":{"pokemonId":4,"shiny":false,"level":1,"nature":"bold","ability":"blaze","gender":"male","moves":["scratch"]},"natureFrom":null,"abilityFrom":null,"moves":[]}', 0, 4
            FROM daycare_pairs""",
        )
        val almost = Pokedex.experienceToNext(CHARMANDER, 15, 0) - 1
        db.execute("UPDATE pokemon_copies SET level = 15, experience = $almost WHERE id = $parent")
        put(ash, 1, parent)
        val egg = db.hatchling()

        val told = win(ash, db, rivalLevel = 40).camp().single()

        assertEquals(CHARMELEON, told.int("evolvedTo"))
        assertEquals(egg, db.hatchling())
    }

    private fun DataSource.hatchling(): String = connection.use { connection ->
        connection.createStatement().use { statement ->
            statement.executeQuery("SELECT hatchling FROM daycare_eggs").use {
                it.next()
                it.getString(1)
            }
        }
    }

    @Test
    fun `a new species from an evolution in the camp earns its tokens`() = withApi { db ->
        val ash = ash()
        db.own("camp")
        val camper = boxed(ash, CHARMANDER)
        val almost = Pokedex.experienceToNext(CHARMANDER, 15, 0) - 1
        db.execute("UPDATE pokemon_copies SET level = 15, experience = $almost WHERE id = $camper")
        put(ash, 1, camper)
        // With Charmander they are 99 species, and Charmeleon is the one that makes 100
        db.execute(
            """INSERT INTO pokemon_copies (user_id, pokemon_id, box_number, box_slot, level, nature, ability, moves)
            SELECT 1, id, 2 + (id - 6) / 30, (id - 6) % 30, 5, 'hardy', 'none', 'tackle'
            FROM generate_series(6, 103) AS id""",
        )

        win(ash, db, rivalLevel = 40)

        val wallet = client.get("/api/wallet") { bearerAuth(ash) }.jsonObject()
        assertEquals(3, wallet.int("shinyTokens"))
    }

    @Test
    fun `a lost battle still gives what was won in it, and the reset of the account empties the camp`() = withApi { db ->
        val ash = ash()
        db.own("camp")
        val camper = boxed(ash, CHARMANDER)
        put(ash, 1, camper)

        assertTrue(win(ash, db).camp().single().int("gained") > 0)

        val oak = registerAndGetToken("oak")
        promoteLocalAdmins(db, "oak")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", oak)
        assertEquals("204", client.post("/api/admin/users/1/reset") { bearerAuth(oak) }.describe())
        assertEquals("""200 {"slots":0,"members":[]}""", camp(ash))
    }

    /** What a Rattata of that level gives to one of the Camp, before what multiplies it */
    private fun expected(level: Int, rivalLevel: Int, multiplier: Double): Int = experienceFor(
        Pokedex.species(RATTATA).baseExperience,
        rivalLevel,
        level,
        ExperienceMultipliers(other = multiplier),
    )

    private fun JsonObject.camp() = (this["camp"] as JsonArray).map { it as JsonObject }

    private suspend fun ApplicationTestBuilder.ash(): String {
        val ash = registerAndGetToken("ash")
        giveCopies(ash, listOf(CHARMANDER))
        team(ash, copies(ash).single().long("id"))
        return ash
    }

    private suspend fun ApplicationTestBuilder.boxed(token: String, species: Int): Long {
        val before = copies(token).map { it.long("id") }.toSet()
        giveCopies(token, listOf(species))
        return copies(token).map { it.long("id") }.single { it !in before }
    }

    private suspend fun ApplicationTestBuilder.team(token: String, vararg ids: Long) {
        client.put("/api/captures/team") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"copyIds":${ids.joinToString(",", "[", "]")}}""")
        }
    }

    private suspend fun ApplicationTestBuilder.copies(token: String) =
        client.get("/api/captures/copies") { bearerAuth(token) }.jsonObject().copies()

    private suspend fun ApplicationTestBuilder.camp(token: String) =
        client.get("/api/camp") { bearerAuth(token) }.describe()

    private suspend fun ApplicationTestBuilder.put(token: String, place: Int, copyId: Long) =
        client.put("/api/camp/$place") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"copyId":$copyId}""")
        }.describe()

    /** A story battle of the team against one rival that the first move knocks out */
    private suspend fun ApplicationTestBuilder.win(token: String, database: DataSource, rivalLevel: Int = 12): JsonObject {
        val battle = postJson("/api/battles", """{"mode":"story"}""", token).jsonObject()
        database.rig { state ->
            val player = state.player.current.let { it.copy(stats = it.stats.copy(speed = 999)) }
            val rival = combatant(pokemon(RATTATA, rivalLevel, "splash")).copy(hp = 1)
            state.copy(player = state.player.copy(members = listOf(player)), rival = Team(listOf(rival)))
        }
        val move = ((((battle["player"] as JsonObject)["members"] as JsonArray).first() as JsonObject)["moves"] as JsonArray)
            .map { (it as JsonObject).string("id") }
            .first { Pokedex.move(it).power != null }
        return postJson(
            "/api/battles/${battle.long("id")}/turn",
            """{"version":${battle.int("version")},"action":{"type":"move","move":"$move"}}""",
            token,
        ).jsonObject()
    }

    private fun DataSource.offer(copyId: Long) = execute(
        "INSERT INTO friend_offers (sender_id, receiver_id, copy_id, created_at) VALUES (1, 2, $copyId, now())",
    )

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
}
