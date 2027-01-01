package dev.pokegame.admin

import dev.pokegame.pokedex.Pokedex
import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.catchWild
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.TestClock
import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import java.time.Duration
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

class AdminResourcesTest {
    private val clock = TestClock()

    @Test
    fun `the new admin routes need a confirmed admin`() = withApi(clock) { dataSource ->
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("brock")
        promoteLocalAdmins(dataSource, "ash")
        val routes = listOf<suspend (String?) -> String>(
            { items(it, 2, "poke-ball", 1, "give") },
            { objects(it, 2) },
            { money(it, 2, "pokedollars", 1, "give") },
            { pokemon(it, 2, 25, false) },
            { post(it, "/api/admin/users/2/reset") },
            { alwaysShiny(it, true) },
            { post(it, "/api/admin/me/unlock-all") },
            { post(it, "/api/admin/me/lock-all") },
            { history(it, "") },
        )

        for (route in routes) {
            assertEquals("""401 {"error":"login required"}""", route(null))
            assertEquals("""403 {"error":"admin role required"}""", route(brock))
            assertEquals("""428 {"error":"confirm your password first"}""", route(ash))
        }
    }

    @Test
    fun `giving items adds only what fits and writes the real amount in the history`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        registerAndGetToken("brock")
        setItem(dataSource, 2, "poke-ball", 996)

        assertEquals("""200 {"applied":3,"total":999,"max":999}""", items(ash, 2, "poke-ball", 200, "give"))
        // Nothing fits any more: no history line for it
        assertEquals("""200 {"applied":0,"total":999,"max":999}""", items(ash, 2, "poke-ball", 5, "give"))
        assertEquals("""200 {"applied":1,"total":1,"max":999}""", items(ash, 2, "master-ball", 1, "give"))
        assertEquals("""200 {"applied":2,"total":2,"max":999}""", items(ash, 2, "pecha-berry", 2, "give"))
        // Taking more than there is leaves 0
        assertEquals("""200 {"applied":2,"total":0,"max":999}""", items(ash, 2, "pecha-berry", 50, "remove"))
        assertEquals("""200 {"applied":0,"total":0,"max":999}""", items(ash, 2, "pecha-berry", 50, "remove"))
        assertEquals("""200 {"applied":3,"total":3,"max":999}""", items(ash, 1, "great-ball", 3, "give"))

        assertEquals(
            """{"id":5,"createdAt":"<date>","adminName":"ash","targetName":"ash","action":"ITEM_GIVEN","itemId":"great-ball","quantity":3}""" +
                """|{"id":4,"createdAt":"<date>","adminName":"ash","targetName":"brock","action":"ITEM_REMOVED","itemId":"pecha-berry","quantity":2}""" +
                """|{"id":3,"createdAt":"<date>","adminName":"ash","targetName":"brock","action":"ITEM_GIVEN","itemId":"pecha-berry","quantity":2}""" +
                """|{"id":2,"createdAt":"<date>","adminName":"ash","targetName":"brock","action":"ITEM_GIVEN","itemId":"master-ball","quantity":1}""",
            entries(history(ash, "?limit=4")),
        )
        assertEquals(5, count(dataSource, "SELECT count(*) FROM admin_audit_log"))
        assertEquals(
            "master-ball 1, pecha-berry 0, poke-ball 999",
            query(dataSource, "SELECT item_id || ' ' || quantity FROM inventory_items WHERE user_id = 2 ORDER BY item_id"),
        )
    }

    @Test
    fun `admins give materials and recipe items with the same limit and history`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        registerAndGetToken("brock")
        setItem(dataSource, 2, "iron", 998)

        assertEquals("""200 {"applied":1,"total":999,"max":999}""", items(ash, 2, "iron", 5, "give"))
        assertEquals("""200 {"applied":2,"total":2,"max":999}""", items(ash, 2, "recipe-great-ball", 2, "give"))
        assertEquals("""200 {"applied":1,"total":1,"max":999}""", items(ash, 2, "recipe-great-ball", 1, "remove"))

        assertEquals(
            """{"id":3,"createdAt":"<date>","adminName":"ash","targetName":"brock","action":"ITEM_REMOVED","itemId":"recipe-great-ball","quantity":1}""" +
                """|{"id":2,"createdAt":"<date>","adminName":"ash","targetName":"brock","action":"ITEM_GIVEN","itemId":"recipe-great-ball","quantity":2}""" +
                """|{"id":1,"createdAt":"<date>","adminName":"ash","targetName":"brock","action":"ITEM_GIVEN","itemId":"iron","quantity":1}""",
            entries(history(ash, "")),
        )
        // The two gifts, not the removal
        assertEquals(2, count(dataSource, "SELECT count(*) FROM user_notices WHERE user_id = 2"))
    }

    @Test
    fun `admins give one of each item to hold, and any amount of its berries`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        val brock = registerAndGetToken("brock")
        assertEquals("""404 {"error":"user not found"}""", objects(ash, 99))
        assertEquals("""200 {"objects":[]}""", objects(ash, 2))

        assertEquals("""200 {"applied":1,"total":1,"max":1}""", items(ash, 2, "leftovers", 1, "give"))
        assertEquals("""200 {"applied":0,"total":1,"max":1}""", items(ash, 2, "leftovers", 1, "give"))
        assertEquals("""200 {"applied":1,"total":1,"max":1}""", items(ash, 2, "charcoal", 1, "give"))
        assertEquals("""200 {"applied":5,"total":5,"max":999}""", items(ash, 2, "sitrus-berry", 5, "give"))
        assertEquals("""200 {"objects":["charcoal","leftovers"]}""", objects(ash, 2))
        assertEquals(
            """200 {"items":[{"id":"charcoal","quantity":1,"copyIds":[]},{"id":"leftovers","quantity":1,"copyIds":[]},""" +
                """{"id":"sitrus-berry","quantity":5,"copyIds":[]}]}""",
            client.get("/api/held-items") { bearerAuth(brock) }.describe(),
        )
        // The three that changed something
        assertEquals(3, count(dataSource, "SELECT count(*) FROM user_notices WHERE user_id = 2"))
        assertEquals(3, count(dataSource, "SELECT count(*) FROM admin_audit_log"))

        assertEquals("""200 {"applied":1,"total":0,"max":1}""", items(ash, 2, "charcoal", 1, "remove"))
        assertEquals("""200 {"applied":0,"total":0,"max":1}""", items(ash, 2, "charcoal", 1, "remove"))
        assertEquals("""200 {"objects":["leftovers"]}""", objects(ash, 2))
    }

    @Test
    fun `taking an equipped item also takes it from its holder`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        val brock = registerAndGetToken("brock")
        pokemon(ash, 2, 25, false)
        items(ash, 2, "leftovers", 1, "give")
        client.put("/api/captures/copies/1/held-item") {
            bearerAuth(brock)
            contentType(ContentType.Application.Json)
            setBody("""{"itemId":"leftovers"}""")
        }
        assertEquals("leftovers", query(dataSource, "SELECT held_item FROM pokemon_copies"))

        assertEquals("""200 {"applied":1,"total":0,"max":1}""", items(ash, 2, "leftovers", 1, "remove"))
        assertEquals(1, count(dataSource, "SELECT count(*) FROM pokemon_copies WHERE held_item IS NULL"))
        assertEquals("""200 {"items":[]}""", client.get("/api/held-items") { bearerAuth(brock) }.describe())
    }

    @Test
    fun `unlock-all unlocks every recipe without items, and lock-all and reset lock them again`() =
        withApi(clock) { dataSource ->
            val ash = adminToken(dataSource)
            val brock = registerAndGetToken("brock")

            assertEquals("204", post(ash, "/api/admin/me/unlock-all"))
            // Every recipe but the starting one has a row, and nothing was given
            assertEquals(34, count(dataSource, "SELECT count(*) FROM unlocked_recipes WHERE user_id = 1"))
            assertEquals(0, count(dataSource, "SELECT count(*) FROM inventory_items WHERE user_id = 1"))
            // A second time changes nothing
            assertEquals("204", post(ash, "/api/admin/me/unlock-all"))
            assertEquals(34, count(dataSource, "SELECT count(*) FROM unlocked_recipes"))

            items(ash, 1, "copper", 3, "give")
            assertEquals("204", post(ash, "/api/admin/me/lock-all"))
            assertEquals(
                """200 {"materials":[],"recipeItems":[],"unlockedRecipes":["poke-ball"]}""",
                client.get("/api/workshop") { bearerAuth(ash) }.describe(),
            )

            exec(dataSource, "INSERT INTO unlocked_recipes (user_id, ball_id) VALUES (2, 'great-ball')")
            items(ash, 2, "copper", 3, "give")
            exec(dataSource, "INSERT INTO mines VALUES (2, 50, now(), 2, 1)")
            exec(dataSource, "INSERT INTO mine_discoveries VALUES (2, 'copper')")
            assertEquals("204", post(ash, "/api/admin/users/2/reset"))
            assertEquals(0, count(dataSource, "SELECT count(*) FROM mines"))
            assertEquals(0, count(dataSource, "SELECT count(*) FROM mine_discoveries"))
            assertEquals(
                """200 {"materials":[],"recipeItems":[],"unlockedRecipes":["poke-ball"]}""",
                client.get("/api/workshop") { bearerAuth(brock) }.describe(),
            )
            assertEquals(
                "RESET_ALL brock, ITEM_GIVEN brock, RESET_ALL ash, ITEM_GIVEN ash, UNLOCKED_ALL ash, UNLOCKED_ALL ash",
                query(dataSource, "SELECT action || ' ' || target_name FROM admin_audit_log ORDER BY id DESC"),
            )
        }

    @Test
    fun `items and money are checked before anything changes`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        registerAndGetToken("brock")

        val itemError = """400 {"error":"itemId must be a ball, a berry, a Workshop item or an item to hold """ +
            """and quantity between 1 and 999, or 1 for an item to hold that is not a berry"}"""
        assertEquals(itemError, items(ash, 2, "potion", 1, "give"))
        assertEquals(itemError, items(ash, 2, "leftovers", 2, "give"))
        assertEquals(itemError, items(ash, 2, "recipe-cherish-ball", 1, "give"))
        assertEquals(itemError, items(ash, 2, "copper", 1000, "give"))
        assertEquals(itemError, items(ash, 2, "poke-ball", 0, "give"))
        assertEquals(itemError, items(ash, 2, "poke-ball", 1000, "give"))
        assertEquals("""400 {"error":"operation must be give or remove"}""", items(ash, 2, "poke-ball", 1, "steal"))
        val moneyError = """400 {"error":"currency must be pokedollars (1 to 999999) or shinyTokens (1 to 999)"}"""
        assertEquals(moneyError, money(ash, 2, "pokedollars", 1_000_000, "give"))
        assertEquals(moneyError, money(ash, 2, "shinyTokens", 1000, "give"))
        assertEquals(moneyError, money(ash, 2, "gold", 1, "give"))
        assertEquals("""400 {"error":"operation must be give or remove"}""", money(ash, 2, "pokedollars", 1, "x"))
        val last = Pokedex.species.size
        listOf(0, last + 1).forEach {
            assertEquals("""400 {"error":"pokemonId must be between 1 and $last"}""", pokemon(ash, 2, it, false))
        }
        val levelError = """400 {"error":"level must be between 2 and 100"}"""
        assertEquals(levelError, pokemon(ash, 2, 25, false, level = null))
        assertEquals(levelError, pokemon(ash, 2, 25, false, level = 1))
        assertEquals(levelError, pokemon(ash, 2, 25, false, level = 101))
        assertEquals("""404 {"error":"user not found"}""", items(ash, 99, "poke-ball", 1, "give"))
        assertEquals("""404 {"error":"user not found"}""", money(ash, 99, "pokedollars", 1, "give"))
        assertEquals("""404 {"error":"user not found"}""", pokemon(ash, 99, 1, false))
        assertEquals("""404 {"error":"user not found"}""", post(ash, "/api/admin/users/99/reset"))
        assertEquals("""404 {"error":"user not found"}""", post(ash, "/api/admin/users/abc/reset"))
        assertEquals(0, count(dataSource, "SELECT count(*) FROM admin_audit_log"))
    }

    @Test
    fun `money adds up to its limit and is taken down to 0`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        registerAndGetToken("brock")

        assertEquals("""200 {"applied":999999,"total":999999,"max":999999}""", money(ash, 2, "pokedollars", 999_999, "give"))
        assertEquals("""200 {"applied":0,"total":999999,"max":999999}""", money(ash, 2, "pokedollars", 1, "give"))
        assertEquals("""200 {"applied":998,"total":998,"max":999}""", money(ash, 2, "shinyTokens", 998, "give"))
        assertEquals("""200 {"applied":1,"total":999,"max":999}""", money(ash, 2, "shinyTokens", 10, "give"))
        assertEquals("""200 {"applied":999,"total":0,"max":999}""", money(ash, 2, "shinyTokens", 999, "remove"))
        assertEquals("""200 {"applied":9,"total":999990,"max":999999}""", money(ash, 2, "pokedollars", 9, "remove"))

        assertEquals(
            """{"id":5,"createdAt":"<date>","adminName":"ash","targetName":"brock","action":"MONEY_REMOVED","currency":"pokedollars","quantity":9}""" +
                """|{"id":4,"createdAt":"<date>","adminName":"ash","targetName":"brock","action":"MONEY_REMOVED","currency":"shinyTokens","quantity":999}""",
            entries(history(ash, "?limit=2")),
        )
        assertEquals("""200 {"pokedollars":999990,"shinyTokens":0}""", client.get("/api/wallet") { bearerAuth(login("brock")) }.describe())
    }

    @Test
    fun `an admin never acts on another admin`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        registerAndGetToken("oak")
        promoteLocalAdmins(dataSource, "ash, oak")
        val conflict = """409 {"error":"another admin cannot be changed","code":"TARGET_IS_ADMIN"}"""

        assertEquals(conflict, items(ash, 2, "poke-ball", 1, "give"))
        assertEquals(conflict, money(ash, 2, "pokedollars", 1, "give"))
        assertEquals(conflict, pokemon(ash, 2, 25, false))
        assertEquals(conflict, post(ash, "/api/admin/users/2/reset"))
        assertEquals(0, count(dataSource, "SELECT count(*) FROM admin_audit_log"))
        // The own account is fine
        assertEquals("""200 {"applied":1,"total":1,"max":999}""", items(ash, 1, "poke-ball", 1, "give"))
    }

    @Test
    fun `admins add Pokémon in the first free slot, a legendary only once`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        val brock = registerAndGetToken("brock")

        assertEquals("201", pokemon(ash, 2, 25, true))
        assertEquals("201", pokemon(ash, 2, 150, false, level = 70))
        assertEquals(
            """409 {"error":"that Pokémon is unique and already owned","code":"ALREADY_OWNED"}""",
            pokemon(ash, 2, 150, true),
        )
        val copies = Json.parseToJsonElement(
            client.get("/api/captures/copies") { bearerAuth(brock) }.bodyAsText(),
        ).jsonObject
        assertEquals(30, copies["boxSize"]!!.jsonPrimitive.int)
        assertEquals(40, copies["boxes"]!!.jsonPrimitive.int)
        val given = copies["copies"]!!.jsonArray.map { it.jsonObject }
        assertEquals(listOf(1, 2), given.map { it["id"]!!.jsonPrimitive.int })
        assertEquals(listOf(25, 150), given.map { it["pokemonId"]!!.jsonPrimitive.int })
        // What the index that keeps the legendary ones unique looks at
        assertEquals("false, true", query(dataSource, "SELECT legendary::text FROM pokemon_copies ORDER BY pokemon_id"))
        assertEquals(listOf(5, 70), given.map { it["level"]!!.jsonPrimitive.int })
        assertEquals(listOf(true, false), given.map { it["shiny"]!!.jsonPrimitive.boolean })
        assertEquals(listOf(0, 1), given.map { it["slot"]!!.jsonPrimitive.int })
        assertTrue(given.all { it["box"]!!.jsonPrimitive.int == 1 })
        assertTrue(given.all { !it["protected"]!!.jsonPrimitive.boolean })
        assertTrue(given.all { !it["working"]!!.jsonPrimitive.boolean })
        assertTrue(given.all { it["fromAdmin"]!!.jsonPrimitive.boolean })
        assertTrue(given.all { it["freeStatPoints"]!!.jsonPrimitive.int == 66 })
        assertTrue(given.all { it["stats"]!!.jsonObject["total"]!!.jsonPrimitive.int > 0 })
        assertTrue(given.all { it["moves"]!!.jsonArray.isNotEmpty() })
        assertTrue(given.all { it["nature"]!!.jsonPrimitive.content.isNotEmpty() })
        assertTrue(given.all { it["ability"]!!.jsonPrimitive.content.isNotEmpty() })
        // Nothing paid, and they count for the rankings
        assertEquals("""200 {"pokedollars":0,"shinyTokens":0}""", client.get("/api/wallet") { bearerAuth(brock) }.describe())
        assertEquals("true, true", query(dataSource, "SELECT counts_for_ranking::text FROM pokemon_copies ORDER BY id"))
        assertEquals(
            """{"id":2,"createdAt":"<date>","adminName":"ash","targetName":"brock","action":"POKEMON_ADDED","pokemonId":150,"shiny":false,"level":70,"quantity":1}""",
            entries(history(ash, "?limit=1")),
        )
    }

    @Test
    fun `lock-all and reset leave the account empty but keep the arcade and the bonuses`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        val brock = registerAndGetToken("brock")
        catchWild(brock, dataSource)
        client.post("/api/arcade/captures") { bearerAuth(brock) }
        assertEquals("""200 {"applied":5,"total":5,"max":999}""", items(ash, 2, "pecha-berry", 5, "give"))
        postJson("/api/inventory/berries", """{"berry":"pecha-berry"}""", brock)
        exec(dataSource, "UPDATE pokemon_copies SET protected = true")
        exec(dataSource, "INSERT INTO owned_cosmetics (user_id, cosmetic_id) VALUES (2, 'theme:forest'), (2, 'soundStyle:calma')")
        exec(dataSource, "UPDATE users SET theme = 'forest', sound_style = 'calma', card_style = 'classic', language = 'es', starter_pack_given = true WHERE id = 2")

        exec(dataSource, "INSERT INTO league_runs (user_id, difficulty, rivals, copy_ids, started_at) VALUES (2, 'normal', '', '1', now()), (2, 'hard', '', '1', now())")
        exec(
            dataSource,
            "INSERT INTO battles (user_id, mode, difficulty, copy_ids, state) VALUES (2, 'gym', 'normal', '1', '{}'), (2, 'gym', 'hard', '1', '{}')",
        )
        exec(dataSource, "INSERT INTO gym_wins (user_id, difficulty, leader, won_at) VALUES (2, 'normal', 'brock', now()), (2, 'hard', 'brock', now())")

        exec(dataSource, "INSERT INTO tournament_runs (user_id, state, started_at) VALUES (2, '{}', now())")

        assertEquals("204", post(ash, "/api/admin/users/2/reset"))
        assertEquals(0, count(dataSource, "SELECT count(*) FROM league_runs"))
        assertEquals(0, count(dataSource, "SELECT count(*) FROM battles"))
        // The medals are kept, those of the hard mode too
        assertEquals(2, count(dataSource, "SELECT count(*) FROM gym_wins"))
        assertEquals(0, count(dataSource, "SELECT count(*) FROM tournament_runs"))
        // What was paid in tokens is forgotten, so the kept medals pay again into the emptied wallet: 1 and 2
        assertEquals("""200 {"pokedollars":0,"shinyTokens":3}""", client.get("/api/wallet") { bearerAuth(brock) }.describe())
        assertEquals(0, count(dataSource, "SELECT count(*) FROM pokemon_copies WHERE user_id = 2"))
        assertEquals(0, count(dataSource, "SELECT count(*) FROM inventory_items WHERE user_id = 2"))
        assertEquals(0, count(dataSource, "SELECT count(*) FROM owned_cosmetics WHERE user_id = 2"))
        assertEquals(0, count(dataSource, "SELECT count(*) FROM active_berries WHERE user_id = 2"))
        assertEquals("null null classic es true", query(dataSource, "SELECT coalesce(theme, 'null') || ' ' || coalesce(sound_style, 'null') || ' ' || card_style || ' ' || language || ' ' || starter_pack_given FROM users WHERE id = 2"))
        assertEquals(1, count(dataSource, "SELECT captures FROM arcade_scores WHERE user_id = 2"))
        assertEquals(1, count(dataSource, "SELECT count(*) FROM first_capture_bonuses WHERE user_id = 2"))

        // The own account: unlock everything, then lock it all again
        assertEquals("204", post(ash, "/api/admin/me/unlock-all"))
        assertEquals(37, count(dataSource, "SELECT count(*) FROM owned_cosmetics WHERE user_id = 1"))
        assertEquals("204", alwaysShiny(ash, true))
        assertEquals("""200 {"applied":500,"total":500,"max":999999}""", money(ash, 1, "pokedollars", 500, "give"))
        assertEquals("201", pokemon(ash, 1, 151, false))
        exec(dataSource, "UPDATE users SET trainer_sprite = 'brock' WHERE id = 1")

        assertEquals("204", post(ash, "/api/admin/me/lock-all"))
        assertEquals("""200 {"pokedollars":0,"shinyTokens":0}""", client.get("/api/wallet") { bearerAuth(ash) }.describe())
        assertEquals(0, count(dataSource, "SELECT count(*) FROM pokemon_copies WHERE user_id = 1"))
        assertEquals(0, count(dataSource, "SELECT count(*) FROM owned_cosmetics WHERE user_id = 1"))
        assertEquals("false null", query(dataSource, "SELECT always_shiny || ' ' || coalesce(trainer_sprite, 'null') FROM users WHERE id = 1"))
        assertEquals(
            "RESET_ALL ash, POKEMON_ADDED ash, MONEY_GIVEN ash, ALWAYS_SHINY_CHANGED ash, UNLOCKED_ALL ash, RESET_ALL brock",
            query(dataSource, "SELECT action || ' ' || target_name FROM admin_audit_log ORDER BY id DESC LIMIT 6"),
        )
    }

    @Test
    fun `with always shiny an admin catches shiny copies that count for no ranking`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        assertEquals("204", alwaysShiny(ash, true))
        assertEquals("""{"id":1,"createdAt":"<date>","adminName":"ash","targetName":"ash","action":"ALWAYS_SHINY_CHANGED","enabled":true}""", entries(history(ash, "")))

        val capture = catchWild(ash, dataSource)
        postJson("/api/arcade/games", """{"game":"circle"}""", ash)
        val arcade = client.post("/api/arcade/captures") { bearerAuth(ash) }.describe()

        // The story capture pays as usual
        assertEquals(true, capture.startsWith("""201 {"saved":true,"""), capture)
        assertEquals("true false", query(dataSource, "SELECT shiny || ' ' || counts_for_ranking FROM pokemon_copies"))
        // The arcade pays too, but neither the captures nor the streak go up
        assertEquals(true, arcade.startsWith("""201 {"score":{"captures":0,"streak":0,"bestStreak":0},"earned":{"pokedollars":50,"""), arcade)
        assertEquals("""200 {"entries":[],"me":null}""", client.get("/api/arcade/ranking?game=circle") { bearerAuth(ash) }.describe())

        // Only an ADMIN catches always shiny: the flag means nothing for anybody else
        exec(dataSource, "UPDATE users SET role = 'USER' WHERE id = 1")
        catchWild(ash, dataSource)
        assertEquals("false, true", query(dataSource, "SELECT counts_for_ranking::text FROM pokemon_copies ORDER BY id"))
    }

    @Test
    fun `the history is filtered by name and read page by page`() = withApi(clock) { dataSource ->
        val ash = adminToken(dataSource)
        registerAndGetToken("brock")
        registerAndGetToken("misty")
        promoteLocalAdmins(dataSource, "ash, misty")
        val misty = adminToken(dataSource, "misty")
        assertEquals("204", alwaysShiny(misty, false))
        items(ash, 2, "poke-ball", 1, "give")
        clock.advance(Duration.ofMinutes(1))
        items(ash, 2, "poke-ball", 2, "give")
        role(ash, 2, "TESTER")
        role(ash, 2, "TESTER")

        val first = client.get("/api/admin/history?limit=2") { bearerAuth(ash) }.bodyAsText()
        assertEquals(
            """{"id":4,"createdAt":"2026-12-07T10:01:00Z","adminName":"ash","targetName":"brock","action":"ROLE_CHANGED","role":"TESTER"}""" +
                """|{"id":3,"createdAt":"2026-12-07T10:01:00Z","adminName":"ash","targetName":"brock","action":"ITEM_GIVEN","itemId":"poke-ball","quantity":2}""",
            entries(first, mask = false),
        )
        assertEquals(true, first.endsWith(""""nextBefore":3}"""), first)
        val second = history(ash, "?limit=2&before=3")
        assertEquals(true, second.endsWith(""""nextBefore":null}"""), second)
        assertEquals("2, 1", Regex(""""id":(\d+)""").findAll(second).joinToString { it.groupValues[1] })
        assertEquals("1", Regex(""""id":(\d+)""").findAll(history(ash, "?admin=MIS")).joinToString { it.groupValues[1] })
        assertEquals("4, 3, 2", Regex(""""id":(\d+)""").findAll(history(ash, "?target=roc")).joinToString { it.groupValues[1] })
        assertEquals("""200 {"entries":[],"nextBefore":null}""", history(ash, "?admin=%25"))
        assertEquals("""200 {"entries":[],"nextBefore":null}""", history(ash, "?before=999"))
        val invalid = """400 {"error":"admin, target, before or limit is not valid"}"""
        assertEquals(invalid, history(ash, "?limit=51"))
        assertEquals(invalid, history(ash, "?before=abc"))
        assertEquals(invalid, history(ash, "?target=${"a".repeat(31)}"))
    }

    private suspend fun ApplicationTestBuilder.adminToken(dataSource: DataSource, username: String = "ash"): String {
        val token = if (username == "ash") registerAndGetToken("ash") else login(username)
        promoteLocalAdmins(dataSource, username)
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", token)
        return token
    }

    private suspend fun ApplicationTestBuilder.login(username: String) = Regex(""""token":"([^"]+)"""").find(
        postJson("/api/auth/login", """{"username":"$username","password":"$TEST_PASSWORD"}""").bodyAsText(),
    )!!.groupValues[1]

    private suspend fun ApplicationTestBuilder.objects(token: String?, id: Long) =
        client.get("/api/admin/users/$id/items") { token?.let { bearerAuth(it) } }.describe()

    private suspend fun ApplicationTestBuilder.items(token: String?, id: Long, item: String, quantity: Int, operation: String) =
        postJson("/api/admin/users/$id/items", """{"itemId":"$item","quantity":$quantity,"operation":"$operation"}""", token).describe()

    private suspend fun ApplicationTestBuilder.money(token: String?, id: Long, currency: String, quantity: Long, operation: String) =
        postJson("/api/admin/users/$id/money", """{"currency":"$currency","quantity":$quantity,"operation":"$operation"}""", token).describe()

    private suspend fun ApplicationTestBuilder.pokemon(
        token: String?,
        id: Long,
        pokemonId: Int,
        shiny: Boolean,
        level: Int? = 5,
    ) = postJson(
        "/api/admin/users/$id/pokemon",
        """{"pokemonId":$pokemonId,"shiny":$shiny${level?.let { ",\"level\":$it" } ?: ""}}""",
        token,
    ).describe()

    private suspend fun ApplicationTestBuilder.alwaysShiny(token: String?, enabled: Boolean) =
        client.put("/api/admin/me/always-shiny") {
            contentType(ContentType.Application.Json)
            token?.let { bearerAuth(it) }
            setBody("""{"enabled":$enabled}""")
        }.describe()

    private suspend fun ApplicationTestBuilder.role(token: String, id: Long, role: String) =
        client.put("/api/admin/users/$id/role") {
            contentType(ContentType.Application.Json)
            bearerAuth(token)
            setBody("""{"role":"$role"}""")
        }.describe()

    private suspend fun ApplicationTestBuilder.post(token: String?, path: String) =
        client.post(path) { token?.let { bearerAuth(it) } }.describe()

    private suspend fun ApplicationTestBuilder.history(token: String?, query: String) =
        client.get("/api/admin/history$query") { token?.let { bearerAuth(it) } }.describe()

    /** The entries of a history answer, one per `|`, with the dates masked unless [mask] is false. */
    private fun entries(history: String, mask: Boolean = true): String {
        val entries = Regex("""\{"id":\d+,"createdAt":"[^"]+".*?}""").findAll(history).map { it.value }
        return entries.joinToString("|") { if (mask) it.replace(Regex(""""createdAt":"[^"]+""""), "\"createdAt\":\"<date>\"") else it }
    }

    private fun exec(dataSource: DataSource, sql: String) {
        dataSource.connection.use { connection -> connection.createStatement().use { it.executeUpdate(sql) } }
    }

    private fun query(dataSource: DataSource, sql: String): String = dataSource.connection.use { connection ->
        connection.createStatement().executeQuery(sql).use {
            generateSequence { if (it.next()) it.getString(1) else null }.toList()
        }
    }.joinToString()

    private fun count(dataSource: DataSource, sql: String): Int = query(dataSource, sql).toInt()

    private fun setItem(dataSource: DataSource, userId: Long, item: String, quantity: Int) =
        exec(dataSource, "INSERT INTO inventory_items (user_id, item_id, quantity) VALUES ($userId, '$item', $quantity)")
}
