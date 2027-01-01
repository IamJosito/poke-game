package dev.pokegame.shop

import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import dev.pokegame.wallet.Earnings
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.WalletRepository
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import org.jetbrains.exposed.v1.jdbc.Database
import java.time.LocalDate
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals

class ShopRoutesTest {
    @Test
    fun `a new trainer gets the starter pack once and spends a ball on each throw`() = withApi {
        val ash = registerAndGetToken("ash")
        val exchanges = listOf(
            "inventory the first time" to inventory(ash),
            "inventory again" to inventory(ash),
            "throw a poke ball" to throwBall(ash, "poke-ball"),
            "throw a ball not owned" to throwBall(ash, "ultra-ball"),
            "throw something that is not a ball" to throwBall(ash, "oran-berry"),
        )

        assertEquals("""
            inventory the first time -> 200 {"pokeballs":[{"id":"poke-ball","quantity":10}],"berries":[],"cosmetics":[],"starterPack":10,"starterBatch":[{"itemId":"poke-ball","quantity":10}],"activeBerry":null}
            inventory again -> 200 {"pokeballs":[{"id":"poke-ball","quantity":10}],"berries":[],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":null}
            throw a poke ball -> 200 {"pokeballs":[{"id":"poke-ball","quantity":9}],"berries":[],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":null}
            throw a ball not owned -> 409 {"error":"There is none of that ball left"}
            throw something that is not a ball -> 400 {"error":"ball is not valid"}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `a trainer without balls gets a basic one, five times a day`() = withApi {
        val ash = registerAndGetToken("ash")
        inventory(ash)
        val exchanges = buildList {
            add("rescue while there are balls" to rescue(ash))
            repeat(10) { throwBall(ash, "poke-ball") }
            repeat(5) {
                add("rescue ${it + 1}" to rescue(ash))
                throwBall(ash, "poke-ball")
            }
            add("rescue 6, which sends to the arcade" to rescue(ash))
        }

        assertEquals("""
            rescue while there are balls -> 409 {"error":"There are balls left"}
            rescue 1 -> 200 {"granted":true,"rescuesLeft":4,"inventory":{"pokeballs":[{"id":"poke-ball","quantity":1}],"berries":[],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":null}}
            rescue 2 -> 200 {"granted":true,"rescuesLeft":3,"inventory":{"pokeballs":[{"id":"poke-ball","quantity":1}],"berries":[],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":null}}
            rescue 3 -> 200 {"granted":true,"rescuesLeft":2,"inventory":{"pokeballs":[{"id":"poke-ball","quantity":1}],"berries":[],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":null}}
            rescue 4 -> 200 {"granted":true,"rescuesLeft":1,"inventory":{"pokeballs":[{"id":"poke-ball","quantity":1}],"berries":[],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":null}}
            rescue 5 -> 200 {"granted":true,"rescuesLeft":0,"inventory":{"pokeballs":[{"id":"poke-ball","quantity":1}],"berries":[],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":null}}
            rescue 6, which sends to the arcade -> 200 {"granted":false,"rescuesLeft":0,"inventory":{"pokeballs":[],"berries":[],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":null}}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `the daily rescue balls are counted on the server and start again the next day`() = withApi { dataSource ->
        val inventories = InventoryRepository(Database.connect(dataSource))
        val today = LocalDate.of(2026, 12, 7)
        val ash = registerAndGetToken("ash")
        inventory(ash)
        dataSource.connection.use { connection ->
            connection.createStatement().use { it.executeUpdate("DELETE FROM inventory_items") }
        }
        suspend fun rescue(day: LocalDate) =
            checkNotNull(inventories.rescue(1, day)).also { if (it.granted) inventories.throwBall(1, "poke-ball") }

        val given = (1..6).map { rescue(today) }
        val tomorrow = rescue(today.plusDays(1))

        assertEquals(listOf(4, 3, 2, 1, 0, 0), given.map { it.left })
        assertEquals(listOf(true, true, true, true, true, false), given.map { it.granted })
        assertEquals(4, tomorrow.left)
    }

    @Test
    fun `a cart is bought with the exact money, or nothing changes`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        inventory(ash)
        pay(dataSource, 2_000 + 600)
        val exchanges = listOf(
            "ten poke balls and a great ball, with a premier ball as a gift" to
                checkout(ash, """[{"kind":"ball","id":"poke-ball","quantity":10},{"kind":"ball","id":"great-ball","quantity":1}]"""),
            "one more poke ball, without money" to checkout(ash, """[{"kind":"ball","id":"poke-ball","quantity":1}]"""),
            "wallet" to client.get("/api/wallet") { bearerAuth(ash) },
            "inventory" to inventory(ash),
        )

        assertEquals("""
            ten poke balls and a great ball, with a premier ball as a gift -> 200 {"charged":2600,"gifts":[{"id":"premier-ball","quantity":1}],"wallet":{"pokedollars":0,"shinyTokens":0},"inventory":{"pokeballs":[{"id":"great-ball","quantity":1},{"id":"poke-ball","quantity":20},{"id":"premier-ball","quantity":1}],"berries":[],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":null}}
            one more poke ball, without money -> 402 {"error":"The cart costs 200 pokédollars, more than there is"}
            wallet -> 200 {"pokedollars":0,"shinyTokens":0}
            inventory -> 200 {"pokeballs":[{"id":"great-ball","quantity":1},{"id":"poke-ball","quantity":20},{"id":"premier-ball","quantity":1}],"berries":[],"cosmetics":[],"starterPack":0,"starterBatch":[],"activeBerry":null}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `carts that make no sense are refused`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        pay(dataSource, 100_000)
        val carts = listOf(
            "empty" to "[]",
            "no units" to """[{"kind":"ball","id":"poke-ball","quantity":0}]""",
            "negative units" to """[{"kind":"ball","id":"poke-ball","quantity":-5}]""",
            "too many units" to """[{"kind":"ball","id":"poke-ball","quantity":1000}]""",
            "a ball not sold" to """[{"kind":"ball","id":"master-ball","quantity":1}]""",
            "the gift ball" to """[{"kind":"ball","id":"premier-ball","quantity":1}]""",
            "the same ball twice" to
                """[{"kind":"ball","id":"poke-ball","quantity":1},{"kind":"ball","id":"poke-ball","quantity":1}]""",
            "a free style" to """[{"kind":"card-style","id":"classic","quantity":1}]""",
            "two of a style" to """[{"kind":"card-style","id":"journal","quantity":2}]""",
            "an unknown sprite" to """[{"kind":"trainer-sprite","id":"nobody","quantity":1}]""",
        )
        val exchanges = carts.map { (name, cart) -> name to checkout(ash, cart) } +
            ("wallet after all of them" to client.get("/api/wallet") { bearerAuth(ash) })

        assertEquals("""
            empty -> 400 {"error":"items must have from 1 to 300 lines"}
            no units -> 400 {"error":"quantity must be between 1 and 999"}
            negative units -> 400 {"error":"quantity must be between 1 and 999"}
            too many units -> 400 {"error":"quantity must be between 1 and 999"}
            a ball not sold -> 400 {"error":"master-ball is not sold"}
            the gift ball -> 400 {"error":"premier-ball is not sold"}
            the same ball twice -> 400 {"error":"each item can only be once in the cart"}
            a free style -> 400 {"error":"classic is not sold"}
            two of a style -> 400 {"error":"a cosmetic is bought once"}
            an unknown sprite -> 400 {"error":"nobody is not sold"}
            wallet after all of them -> 200 {"pokedollars":100000,"shinyTokens":0}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `a cosmetic is bought once and only then can be worn`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        pay(dataSource, 3_000)
        val exchanges = listOf(
            "wear a style not bought" to wear(ash, """{"cardStyle":"journal"}"""),
            "buy the style and a sprite" to checkout(
                ash,
                """[{"kind":"card-style","id":"journal","quantity":1},{"kind":"trainer-sprite","id":"brock","quantity":1}]""",
            ),
            "buy the style again" to checkout(ash, """[{"kind":"card-style","id":"journal","quantity":1}]"""),
            "wear them" to wear(ash, """{"cardStyle":"journal","trainerSprite":"brock"}"""),
            "wear a free one" to wear(ash, """{"trainerSprite":"red"}"""),
            "wear a sprite not bought" to wear(ash, """{"trainerSprite":"misty"}"""),
        )

        assertEquals("""
            wear a style not bought -> 403 {"error":"Buy it in the shop first"}
            buy the style and a sprite -> 200 {"charged":2500,"gifts":[],"wallet":{"pokedollars":500,"shinyTokens":0},"inventory":{"pokeballs":[],"berries":[],"cosmetics":["card-style:journal","trainer-sprite:brock"],"starterPack":0,"starterBatch":[],"activeBerry":null}}
            buy the style again -> 409 {"error":"Something in the cart is already yours"}
            wear them -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":"brock","cardStyle":"journal","language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}
            wear a free one -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":"red","cardStyle":"journal","language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}
            wear a sprite not bought -> 403 {"error":"Buy it in the shop first"}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `a theme is bought once and only then can be worn`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        pay(dataSource, 12_000)
        val exchanges = listOf(
            "wear a theme not bought" to wear(ash, """{"theme":"league"}"""),
            "wear a theme that does not exist" to wear(ash, """{"theme":"johto"}"""),
            "wear the free kanto" to wear(ash, """{"theme":"kanto"}"""),
            "buy the free kanto" to checkout(ash, """[{"kind":"theme","id":"kanto","quantity":1}]"""),
            "buy a theme that does not exist" to checkout(ash, """[{"kind":"theme","id":"johto","quantity":1}]"""),
            "buy league and a design, without enough money" to checkout(
                ash,
                """[{"kind":"theme","id":"league","quantity":1},{"kind":"card-style","id":"pixel","quantity":1}]""",
            ),
            "buy league and a design" to checkout(
                ash,
                """[{"kind":"theme","id":"league","quantity":1},{"kind":"card-style","id":"journal","quantity":1}]""",
            ),
            "buy league again" to checkout(ash, """[{"kind":"theme","id":"league","quantity":1}]"""),
            "wear league and the design" to wear(ash, """{"theme":"league","cardStyle":"journal"}"""),
            "wear a design not bought" to wear(ash, """{"cardStyle":"pixel"}"""),
            "stored" to client.get("/api/auth/me") { bearerAuth(ash) },
        )

        assertEquals("""
            wear a theme not bought -> 403 {"error":"Buy it in the shop first"}
            wear a theme that does not exist -> 400 {"error":"theme must be one of kanto, lavender, forest, cerulean, cinnabar, league, fuchsia, saffron, safari, rocket, iridescent"}
            wear the free kanto -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":"kanto","soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}
            buy the free kanto -> 400 {"error":"kanto is not sold"}
            buy a theme that does not exist -> 400 {"error":"johto is not sold"}
            buy league and a design, without enough money -> 402 {"error":"The cart costs 14000 pokédollars, more than there is"}
            buy league and a design -> 200 {"charged":12000,"gifts":[],"wallet":{"pokedollars":0,"shinyTokens":0},"inventory":{"pokeballs":[],"berries":[],"cosmetics":["card-style:journal","theme:league"],"starterPack":0,"starterBatch":[],"activeBerry":null}}
            buy league again -> 409 {"error":"Something in the cart is already yours"}
            wear league and the design -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":"journal","language":null,"theme":"league","soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}
            wear a design not bought -> 403 {"error":"Buy it in the shop first"}
            stored -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":"journal","language":null,"theme":"league","soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `the four themes of the new style are bought and worn like the others`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        pay(dataSource, 21_000)
        val exchanges = listOf(
            "wear fuchsia not bought" to wear(ash, """{"theme":"fuchsia"}"""),
            "buy the four" to checkout(
                ash,
                """[{"kind":"theme","id":"fuchsia","quantity":1},{"kind":"theme","id":"saffron","quantity":1},{"kind":"theme","id":"safari","quantity":1},{"kind":"theme","id":"rocket","quantity":1}]""",
            ),
            "buy rocket again" to checkout(ash, """[{"kind":"theme","id":"rocket","quantity":1}]"""),
            "wear safari" to wear(ash, """{"theme":"safari"}"""),
        )

        assertEquals("""
            wear fuchsia not bought -> 403 {"error":"Buy it in the shop first"}
            buy the four -> 200 {"charged":21000,"gifts":[],"wallet":{"pokedollars":0,"shinyTokens":0},"inventory":{"pokeballs":[],"berries":[],"cosmetics":["theme:fuchsia","theme:rocket","theme:safari","theme:saffron"],"starterPack":0,"starterBatch":[],"activeBerry":null}}
            buy rocket again -> 409 {"error":"Something in the cart is already yours"}
            wear safari -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":"safari","soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `a sound style is bought once and only then can be worn`() = withApi { dataSource ->
        val ash = registerAndGetToken("ash")
        pay(dataSource, 5_000)
        val calma = """[{"kind":"soundStyle","id":"calma","quantity":1}]"""
        val exchanges = listOf(
            "buy the free aventura" to checkout(ash, """[{"kind":"soundStyle","id":"aventura","quantity":1}]"""),
            "buy calma" to checkout(ash, calma),
            "not worn yet" to client.get("/api/auth/me") { bearerAuth(ash) },
            "buy calma again" to checkout(ash, calma),
            "wear calma" to wear(ash, """{"soundStyle":"calma"}"""),
        )

        assertEquals("""
            buy the free aventura -> 400 {"error":"aventura is not sold"}
            buy calma -> 200 {"charged":5000,"gifts":[],"wallet":{"pokedollars":0,"shinyTokens":0},"inventory":{"pokeballs":[],"berries":[],"cosmetics":["soundStyle:calma"],"starterPack":0,"starterBatch":[],"activeBerry":null}}
            not worn yet -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}
            buy calma again -> 409 {"error":"Something in the cart is already yours"}
            wear calma -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":"calma","role":"USER","alwaysShiny":false,"showLastSeen":true}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `the inventory and the shop need a valid session`() = withApi {
        val exchanges = listOf(
            "inventory" to client.get("/api/inventory"),
            "throw" to postJson("/api/inventory/throws", """{"ball":"poke-ball"}"""),
            "rescue" to client.post("/api/inventory/rescue"),
            "checkout" to postJson("/api/shop/checkout", """{"items":[]}"""),
        )

        assertEquals("""
            inventory -> 401 {"error":"login required"}
            throw -> 401 {"error":"login required"}
            rescue -> 401 {"error":"login required"}
            checkout -> 401 {"error":"login required"}
        """.trimIndent(), describe(exchanges))
    }

    /** Ash is the first user of each test database */
    private suspend fun pay(dataSource: DataSource, pokedollars: Long) {
        WalletRepository(Database.connect(dataSource)).credit(1, Earnings(Money(pokedollars)))
    }

    private suspend fun ApplicationTestBuilder.inventory(token: String) =
        client.get("/api/inventory") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.throwBall(token: String, ball: String) =
        postJson("/api/inventory/throws", """{"ball":"$ball"}""", token)

    private suspend fun ApplicationTestBuilder.rescue(token: String) =
        client.post("/api/inventory/rescue") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.checkout(token: String, items: String) =
        postJson("/api/shop/checkout", """{"items":$items}""", token)

    private suspend fun ApplicationTestBuilder.wear(token: String, body: String) =
        client.patch("/api/trainer") {
            contentType(ContentType.Application.Json)
            bearerAuth(token)
            setBody(body)
        }

    private suspend fun describe(exchanges: List<Pair<String, HttpResponse>>) =
        exchanges.map { (name, response) -> "$name -> ${response.describe()}" }.joinToString("\n")
}
