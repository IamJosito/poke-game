package dev.pokegame.admin

import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.TestClock
import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.statement.bodyAsText
import io.ktor.server.testing.ApplicationTestBuilder
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

class AdminPokemonDetailsTest {
    private val clock = TestClock()

    private val details = """"experience":50,"gender":"female","nickname":"Sparky","nature":"adamant",""" +
        """"ability":"static","moves":["nuzzle","charm",null,null],"points":[32,0,0,0,0,32]"""

    @Test
    fun `an admin gives copies with all their data and the history keeps it`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        val brock = registerAndGetToken("brock")

        assertEquals("201", give(ash, """{"pokemonId":25,"shiny":true,"level":10,"quantity":2,$details}"""))

        val copies = copies(brock)
        assertEquals(2, copies.size)
        for (copy in copies) {
            assertEquals(10, copy["level"]!!.jsonPrimitive.int)
            assertEquals(50, copy["experience"]!!.jsonPrimitive.int)
            assertEquals("female", copy["gender"]!!.jsonPrimitive.content)
            assertEquals("Sparky", copy["nickname"]!!.jsonPrimitive.content)
            assertEquals("adamant", copy["nature"]!!.jsonPrimitive.content)
            assertEquals("static", copy["ability"]!!.jsonPrimitive.content)
            assertEquals(listOf("nuzzle", "charm"), copy["moves"]!!.jsonArray.map { it.jsonObject["id"]!!.jsonPrimitive.content })
            assertEquals(2, copy["freeStatPoints"]!!.jsonPrimitive.int)
            assertEquals(32, copy["statPoints"]!!.jsonObject["speed"]!!.jsonPrimitive.int)
            assertEquals("true", copy["fromAdmin"]!!.jsonPrimitive.content)
            assertEquals("null", copy["originalTrainer"]!!.toString())
        }
        val entry = history(ash)
        assertEquals("POKEMON_ADDED", entry["action"]!!.jsonPrimitive.content)
        assertEquals(2, entry["quantity"]!!.jsonPrimitive.int)
        assertEquals("Sparky", entry["nickname"]!!.jsonPrimitive.content)
        assertEquals(10, entry["level"]!!.jsonPrimitive.int)
    }

    @Test
    fun `an admin gives moves of TM, tutor and egg at any level`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        val brock = registerAndGetToken("brock")

        assertEquals(
            "201",
            give(ash, """{"pokemonId":1,"level":5,"moves":["tackle","sludge-bomb","synthesis","petal-dance"]}"""),
        )

        assertEquals(
            listOf("tackle", "sludge-bomb", "synthesis", "petal-dance"),
            copies(brock).single()["moves"]!!.jsonArray.map { it.jsonObject["id"]!!.jsonPrimitive.content },
        )
    }

    @Test
    fun `data the species does not admit is a 400 with a code`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        registerAndGetToken("brock")

        suspend fun error(code: String, fields: String, species: Int = 25, level: Int = 10) = assertEquals(
            400,
            postJson("/api/admin/users/2/pokemon", """{"pokemonId":$species,"level":$level,$fields}""", ash).also {
                assertEquals(code, Json.parseToJsonElement(it.bodyAsText()).jsonObject["code"]!!.jsonPrimitive.content)
            }.status.value,
        )

        error("INVALID_EXPERIENCE", """"experience":5000""")
        error("INVALID_EXPERIENCE", """"experience":-1""")
        error("INVALID_EXPERIENCE", """"experience":1""", level = 100)
        error("INVALID_GENDER", """"gender":"other"""")
        error("INVALID_GENDER", """"gender":"male"""", species = 100)
        error("INVALID_NICKNAME", """"nickname":"${"a".repeat(21)}"""")
        error("INVALID_NATURE", """"nature":"grumpy"""")
        error("INVALID_ABILITY", """"ability":"blaze"""")
        error("INVALID_MOVE", """"moves":["nuzzle"]""")
        error("INVALID_MOVE", """"moves":[null,null,null,null]""")
        // One of a higher level, one its species never learns and one that is disabled
        error("INVALID_MOVE", """"moves":["discharge",null,null,null]""")
        error("INVALID_MOVE", """"moves":["vine-whip",null,null,null]""")
        error("INVALID_MOVE", """"moves":["surf","after-you",null,null]""")
        error("INVALID_MOVE", """"moves":["nuzzle","nuzzle",null,null]""")
        error("INVALID_POINTS", """"points":[33,0,0,0,0,0]""")
        error("INVALID_POINTS", """"points":[32,32,3,0,0,0]""")
        error("INVALID_POINTS", """"points":[1,2,3]""")
        assertEquals(
            """400 {"error":"quantity must be between 1 and 999"}""",
            postJson("/api/admin/users/2/pokemon", """{"pokemonId":25,"level":10,"quantity":0}""", ash).describe(),
        )
    }

    @Test
    fun `quantity needs that many free slots and a unique one is refused when owned`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        registerAndGetToken("brock")
        dataSource.connection.use {
            it.createStatement().executeUpdate(
                "INSERT INTO pokemon_copies (user_id, pokemon_id, box_number, box_slot, level, nature, ability, moves) " +
                    "SELECT 2, 25, 1 + g / 30, g % 30, 5, 'hardy', 'static', 'nuzzle' FROM generate_series(0, 1198) g",
            )
        }

        assertEquals("""409 {"error":"there is no room left in the Boxes","code":"BOXES_FULL"}""", give(ash, """{"pokemonId":25,"level":5,"quantity":2}""", describe = true))
        assertEquals("201", give(ash, """{"pokemonId":25,"level":5,"quantity":1}"""))
        assertEquals("""409 {"error":"there is no room left in the Boxes","code":"BOXES_FULL"}""", give(ash, """{"pokemonId":25,"level":5}""", describe = true))
    }

    @Test
    fun `a tester applying a set gets the Pokemon with all its data, and old lines still work`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        val misty = registerAndGetToken("misty")
        dataSource.connection.use { it.createStatement().executeUpdate("UPDATE users SET role = 'TESTER' WHERE username = 'misty'") }
        val line = """{"pokemonId":25,"shiny":false,"level":10,"quantity":1,$details}"""
        val old = """{"pokemonId":4,"shiny":false,"level":8,"quantity":1}"""

        assertEquals(
            201,
            postJson("/api/admin/sets", """{"name":"Mons","icon":"game:assets/a.png","resources":[$line,$old]}""", ash).status.value,
        )
        val applied = postJson("/api/tester/sets/1/apply", "", misty).bodyAsText()

        assertEquals(2, Json.parseToJsonElement(applied).jsonObject["resources"]!!.jsonArray.size)
        val copies = copies(misty)
        assertEquals(listOf(25, 4), copies.map { it["pokemonId"]!!.jsonPrimitive.int })
        assertEquals("Sparky", copies[0]["nickname"]!!.jsonPrimitive.content)
        assertEquals("adamant", copies[0]["nature"]!!.jsonPrimitive.content)
        assertEquals(50, copies[0]["experience"]!!.jsonPrimitive.int)
        assertEquals(0, copies[1]["experience"]!!.jsonPrimitive.int)
        assertEquals("null", copies[1]["nickname"]!!.toString())
        assertEquals(
            400,
            postJson(
                "/api/admin/sets",
                """{"name":"Bad","icon":"game:assets/a.png","resources":[{"pokemonId":25,"level":10,"quantity":1,"nature":"nope"}]}""",
                ash,
            ).status.value,
        )
    }

    private suspend fun ApplicationTestBuilder.give(token: String, body: String, describe: Boolean = false) =
        postJson("/api/admin/users/2/pokemon", body, token).let { if (describe) it.describe() else it.status.value.toString() }

    private suspend fun ApplicationTestBuilder.copies(token: String) = Json.parseToJsonElement(
        client.get("/api/captures/copies") { bearerAuth(token) }.bodyAsText(),
    ).jsonObject["copies"]!!.jsonArray.map { it.jsonObject }

    private suspend fun ApplicationTestBuilder.history(token: String) = Json.parseToJsonElement(
        client.get("/api/admin/history?limit=1") { bearerAuth(token) }.bodyAsText(),
    ).jsonObject["entries"]!!.jsonArray.single().jsonObject

    private suspend fun ApplicationTestBuilder.adminToken(dataSource: DataSource): String {
        val token = registerAndGetToken("ash")
        promoteLocalAdmins(dataSource, "ash")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", token)
        return token
    }
}
