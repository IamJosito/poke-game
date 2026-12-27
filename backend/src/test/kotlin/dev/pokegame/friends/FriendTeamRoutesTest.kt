package dev.pokegame.friends

import dev.pokegame.battle.AWAITING_THEIR_POKEMON
import dev.pokegame.battle.REWARD_ITEMS
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.pokedex.Pokedex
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
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals

private const val TEAMS = "/api/friends/teams"

class FriendTeamRoutesTest {
    // Charizard learns Flare Blitz at level 62: here no level holds a move back
    private val charizard = pokemon(
        6,
        "blaze",
        nature = "modest",
        points = "2,0,0,32,0,32",
        moves = """"flare-blitz","air-slash",null,null""",
        shiny = true,
    )
    private val mewtwo = pokemon(150, "pressure", moves = """"confusion",null,null,null""")
    private val pikachu = pokemon(25, "static", moves = """"thunder-shock",null,null,null""")
    private val snorlax = pokemon(143, "immunity", moves = """"tackle",null,null,null""")

    @Test
    fun `every team route needs a session`() = withApi {
        assertEquals(HttpStatusCode.Unauthorized, client.get(TEAMS).status)
        assertEquals(HttpStatusCode.Unauthorized, postJson(TEAMS, team(charizard, mewtwo, pikachu)).status)
        assertEquals(HttpStatusCode.Unauthorized, client.put("$TEAMS/1").status)
        assertEquals(HttpStatusCode.Unauthorized, client.delete("$TEAMS/1").status)
    }

    @Test
    fun `a team is saved, changed and deleted without touching the Boxes`() = withApi {
        val ash = registerAndGetToken("ash")
        assertEquals("""{"teams":[],"limit":8}""", list(ash).bodyAsText())
        val copies = client.get("/api/captures/copies") { bearerAuth(ash) }.bodyAsText()

        val created = postJson(TEAMS, team(charizard, mewtwo, pikachu), ash)
        assertEquals(HttpStatusCode.Created, created.status)
        val saved = created.jsonObject()
        assertEquals("[$charizard,$mewtwo,$pikachu]", saved.getValue("pokemon").toString())
        assertEquals(listOf(saved), teams(ash))

        val id = saved.long("id")
        val changed = change(ash, id, team(snorlax, charizard, mewtwo))
        assertEquals(HttpStatusCode.OK, changed.status)
        assertEquals(id, changed.jsonObject().long("id"))
        assertEquals("[$snorlax,$charizard,$mewtwo]", teams(ash).single().getValue("pokemon").toString())

        assertEquals(copies, client.get("/api/captures/copies") { bearerAuth(ash) }.bodyAsText())

        assertEquals(HttpStatusCode.NoContent, remove(ash, id).status)
        assertEquals(emptyList(), teams(ash))
        assertEquals(HttpStatusCode.NotFound, remove(ash, id).status)
        assertEquals(HttpStatusCode.NotFound, change(ash, id, team(charizard, mewtwo, pikachu)).status)
    }

    @Test
    fun `the empty places of the moves go last`() = withApi {
        val ash = registerAndGetToken("ash")
        val gaps = pokemon(143, "immunity", moves = """null,"tackle",null,null""")
        val saved = postJson(TEAMS, team(charizard, mewtwo, gaps), ash).jsonObject()
        assertEquals(snorlax, saved.getValue("pokemon").jsonArray[2].toString())
    }

    @Test
    fun `nobody sees, changes or deletes the teams of another`() = withApi {
        val ash = registerAndGetToken("ash")
        val gary = registerAndGetToken("gary")
        val id = postJson(TEAMS, team(charizard, mewtwo, pikachu), ash).jsonObject().long("id")

        assertEquals(emptyList(), teams(gary))
        assertEquals(HttpStatusCode.NotFound, change(gary, id, team(snorlax, mewtwo, pikachu)).status)
        assertEquals(HttpStatusCode.NotFound, remove(gary, id).status)
        assertEquals("[$charizard,$mewtwo,$pikachu]", teams(ash).single().getValue("pokemon").toString())
    }

    @Test
    fun `there is room for eight teams, even asking for more at once`() = withApi {
        val ash = registerAndGetToken("ash")
        val answers = coroutineScope {
            List(10) { async { postJson(TEAMS, team(charizard, mewtwo, pikachu), ash) } }.awaitAll()
        }
        assertEquals(8, answers.count { it.status == HttpStatusCode.Created })
        val refused = answers.filter { it.status == HttpStatusCode.Conflict }
        assertEquals(listOf("TEAM_LIMIT", "TEAM_LIMIT"), refused.map { it.jsonObject().string("code") })

        val saved = teams(ash)
        assertEquals(8, saved.size)
        assertEquals(saved.map { it.long("id") }.sorted(), saved.map { it.long("id") })
        // The limit is per user, and a full one can still change what they have
        val gary = registerAndGetToken("gary")
        assertEquals(HttpStatusCode.Created, postJson(TEAMS, team(charizard, mewtwo, pikachu), gary).status)
        assertEquals(
            HttpStatusCode.OK,
            change(ash, saved.first().long("id"), team(snorlax, mewtwo, pikachu)).status,
        )
        assertEquals(HttpStatusCode.NoContent, remove(ash, saved.last().long("id")).status)
        assertEquals(HttpStatusCode.Created, postJson(TEAMS, team(charizard, mewtwo, pikachu), ash).status)
    }

    @Test
    fun `what the species cannot have is refused, when saving and when changing`() = withApi {
        val ash = registerAndGetToken("ash")
        val id = postJson(TEAMS, team(charizard, mewtwo, pikachu), ash).jsonObject().long("id")
        val tackle = """"tackle",null,null,null"""

        val refused = listOf(
            team(charizard, mewtwo) to "INVALID_TEAM",
            team(charizard, mewtwo, pikachu, snorlax) to "INVALID_TEAM",
            team(charizard, mewtwo, charizard) to "REPEATED_POKEMON",
            with(pokemon(0, "blaze")) to "INVALID_TEAM",
            with(pokemon(Pokedex.species.size + 1, "overgrow")) to "INVALID_TEAM",
            // Points: over the most of a stat, over the total, below zero and not six
            with(pokemon(143, "immunity", points = "33,0,0,0,0,0")) to "INVALID_TEAM",
            with(pokemon(143, "immunity", points = "32,32,3,0,0,0")) to "INVALID_TEAM",
            with(pokemon(143, "immunity", points = "-1,0,0,0,0,0")) to "INVALID_TEAM",
            with(pokemon(143, "immunity", points = "0,0,0,0,0")) to "INVALID_TEAM",
            with(pokemon(143, "immunity", nature = "sleepy")) to "INVALID_TEAM",
            with(pokemon(143, "immunity", moves = "null,null,null,null")) to "INVALID_TEAM",
            with(pokemon(143, "immunity", moves = """"tackle","tackle",null,null""")) to "INVALID_TEAM",
            with(pokemon(143, "immunity", moves = """"tackle"""")) to "INVALID_TEAM",
            // Nothing Snorlax learns, one that does not exist, and one it would learn but is disabled
            with(pokemon(143, "immunity", moves = """"vine-whip",null,null,null""")) to "INVALID_MOVE",
            with(pokemon(143, "immunity", moves = """"splish",null,null,null""")) to "INVALID_MOVE",
            with(pokemon(143, "immunity", moves = """"after-you",null,null,null""")) to "INVALID_MOVE",
            with(pokemon(143, "blaze", moves = tackle)) to "INVALID_ABILITY",
        )
        for ((body, code) in refused) {
            for (answer in listOf(postJson(TEAMS, body, ash), change(ash, id, body))) {
                assertEquals(HttpStatusCode.BadRequest, answer.status, body)
                assertEquals(code, answer.jsonObject().string("code"), body)
            }
        }
        assertEquals(HttpStatusCode.BadRequest, postJson(TEAMS, "{}", ash).status)
        assertEquals("[$charizard,$mewtwo,$pikachu]", teams(ash).single().getValue("pokemon").toString())
    }

    @Test
    fun `a team takes moves of level, TM, tutor and egg`() = withApi {
        val ash = registerAndGetToken("ash")
        val bulbasaur = pokemon(1, "overgrow", moves = """"growth","sludge-bomb","synthesis","petal-dance"""")
        val answer = postJson(TEAMS, team(charizard, mewtwo, bulbasaur), ash)

        assertEquals(HttpStatusCode.Created, answer.status)
        assertEquals("[$charizard,$mewtwo,$bulbasaur]", teams(ash).single().getValue("pokemon").toString())
    }

    @Test
    fun `each Pokemon holds any item, had or not, that can be changed and taken off`() = withApi {
        val ash = registerAndGetToken("ash")
        // A rare one, a berry and one that only does something for another species
        val orb = pokemon(6, "blaze", moves = """"scratch",null,null,null""", item = "life-orb")
        val berry = pokemon(143, "immunity", item = "sitrus-berry")
        val club = pokemon(25, "static", moves = """"thunder-shock",null,null,null""", item = "thick-club")

        val created = postJson(TEAMS, team(orb, berry, club), ash)

        assertEquals(HttpStatusCode.Created, created.status)
        assertEquals("[$orb,$berry,$club]", teams(ash).single().getValue("pokemon").toString())
        val id = created.jsonObject().long("id")
        val changed = change(ash, id, team(pokemon(6, "blaze", moves = """"scratch",null,null,null""", item = "sitrus-berry"), snorlax, club))
        assertEquals(HttpStatusCode.OK, changed.status)
        val held = teams(ash).single().getValue("pokemon").jsonArray.map { it.jsonObject.getValue("heldItem").toString() }
        assertEquals(listOf("\"sitrus-berry\"", "null", "\"thick-club\""), held)
        // Nothing is taken from the bag nor put into it
        assertEquals("""{"items":[]}""", client.get("/api/held-items") { bearerAuth(ash) }.bodyAsText())
    }

    @Test
    fun `an item that does not exist, does nothing there or is repeated is refused`() = withApi {
        val ash = registerAndGetToken("ash")
        val id = postJson(TEAMS, team(charizard, mewtwo, pikachu), ash).jsonObject().long("id")
        val refused = listOf("", "master-ball", "LEFTOVERS", "fire-memory", "booster-energy", "lucky-egg", "amulet-coin", "everstone")
            .map { with(pokemon(143, "immunity", item = it)) to "INVALID_ITEM" } +
            listOf("leftovers", "sitrus-berry").map {
                team(pokemon(6, "blaze", moves = """"scratch",null,null,null""", item = it), mewtwo, pokemon(143, "immunity", item = it)) to "REPEATED_ITEM"
            }
        for ((body, code) in refused) {
            for (answer in listOf(postJson(TEAMS, body, ash), change(ash, id, body))) {
                assertEquals(HttpStatusCode.BadRequest, answer.status, body)
                assertEquals(code, answer.jsonObject().string("code"), body)
            }
        }
        assertEquals("[$charizard,$mewtwo,$pikachu]", teams(ash).single().getValue("pokemon").toString())
    }

    @Test
    fun `a team without items is as good as ever, and an item no longer allowed is gone`() = withApi { source ->
        val ash = registerAndGetToken("ash")
        // As the app sent it before, and as it was saved
        val old = listOf(charizard, mewtwo, pikachu).map { it.replace(",\"heldItem\":null", "") }
        val created = postJson(TEAMS, team(*old.toTypedArray()), ash)
        assertEquals(HttpStatusCode.Created, created.status)
        assertEquals("[$charizard,$mewtwo,$pikachu]", teams(ash).single().getValue("pokemon").toString())

        transaction(Database.connect(source)) {
            exec("UPDATE friend_team_pokemon SET held_item = 'everstone' WHERE position = 0")
            exec("UPDATE friend_team_pokemon SET held_item = 'leftovers' WHERE position = 1")
        }
        val held = teams(ash).single().getValue("pokemon").jsonArray.map { it.jsonObject.getValue("heldItem").toString() }
        assertEquals(listOf("null", "\"leftovers\"", "null"), held)
        val saved = teams(ash).single().getValue("pokemon").toString()
        assertEquals(HttpStatusCode.OK, change(ash, created.jsonObject().long("id"), """{"pokemon":$saved}""").status)
    }

    @Test
    fun `the app leaves out the same items`() {
        val file = File("../frontend/src/app/FriendTeams/left-out-items.json").readText()
        val leftOut = Json.parseToJsonElement(file).jsonArray.map { it.jsonPrimitive.content }

        assertEquals(HeldItemCatalog.ITEMS.map { it.id }.filterNot(::isEvenItem), leftOut)
        assertEquals(AWAITING_THEIR_POKEMON + REWARD_ITEMS.keys, leftOut.toSet())
    }

    @Test
    fun `a team that is no number does not exist`() = withApi {
        val ash = registerAndGetToken("ash")
        assertEquals(HttpStatusCode.NotFound, client.delete("$TEAMS/mine") { bearerAuth(ash) }.status)
    }

    private fun pokemon(
        id: Int,
        ability: String,
        nature: String = "hardy",
        points: String = "0,0,0,0,0,0",
        moves: String = """"tackle",null,null,null""",
        shiny: Boolean = false,
        item: String? = null,
    ) = """{"pokemonId":$id,"nature":"$nature","ability":"$ability","points":[$points],"moves":[$moves],"shiny":$shiny,""" +
        """"heldItem":${item?.let { "\"$it\"" }}}"""

    private fun team(vararg pokemon: String) = """{"pokemon":[${pokemon.joinToString(",")}]}"""

    /** A team that is right but for [pokemon] */
    private fun with(pokemon: String) = team(charizard, mewtwo, pokemon)

    private suspend fun ApplicationTestBuilder.list(token: String): HttpResponse =
        client.get(TEAMS) { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.teams(token: String): List<JsonObject> {
        val answer = list(token).jsonObject()
        assertEquals(8, answer.int("limit"))
        return answer.getValue("teams").jsonArray.map { it.jsonObject }
    }

    private suspend fun ApplicationTestBuilder.change(token: String, id: Long, body: String): HttpResponse =
        client.put("$TEAMS/$id") {
            contentType(ContentType.Application.Json)
            bearerAuth(token)
            setBody(body)
        }

    private suspend fun ApplicationTestBuilder.remove(token: String, id: Long): HttpResponse =
        client.delete("$TEAMS/$id") { bearerAuth(token) }
}
