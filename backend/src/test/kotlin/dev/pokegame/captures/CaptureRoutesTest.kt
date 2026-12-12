package dev.pokegame.captures

import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import kotlin.test.assertEquals
import kotlin.test.Test

class CaptureRoutesTest {
    @Test
    fun `captures are saved once and listed in pokedex order`() = withApi {
        val ash = registerAndGetToken("ash")
        val exchanges = listOf(
            "list" to list(ash),
            "capture 25" to capture(ash, "25"),
            "capture 1" to capture(ash, "1"),
            "capture 25 again" to capture(ash, "25"),
            "list" to list(ash),
        )

        assertEquals("""
            list -> 200 {"captures":[]}
            capture 25 -> 201 {"pokemonId":25,"quantity":1,"earned":{"pokedollars":800,"shinyTokens":0,"firstCaptureBonus":500,"rarity":"common","arcade":false,"berryBonus":0},"wallet":{"pokedollars":800,"shinyTokens":0}}
            capture 1 -> 201 {"pokemonId":1,"quantity":1,"earned":{"pokedollars":2300,"shinyTokens":0,"firstCaptureBonus":500,"rarity":"rare","arcade":false,"berryBonus":0},"wallet":{"pokedollars":3100,"shinyTokens":0}}
            capture 25 again -> 201 {"pokemonId":25,"quantity":2,"earned":{"pokedollars":300,"shinyTokens":0,"firstCaptureBonus":0,"rarity":"common","arcade":false,"berryBonus":0},"wallet":{"pokedollars":3400,"shinyTokens":0}}
            list -> 200 {"captures":[{"pokemonId":1,"quantity":1},{"pokemonId":25,"quantity":2}]}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `a pokemon can be captured several times and released one copy at a time`() = withApi {
        val ash = registerAndGetToken("ash")
        val exchanges = listOf(
            "capture 25" to capture(ash, "25"),
            "capture 25 again" to capture(ash, "25"),
            "capture 25 a third time" to capture(ash, "25"),
            "list" to list(ash),
            "release 25" to release(ash, "25"),
            "list" to list(ash),
            "release 25" to release(ash, "25"),
            "release 25 last copy" to release(ash, "25"),
            "release 25 with none left" to release(ash, "25"),
            "list" to list(ash),
        )

        assertEquals("""
            capture 25 -> 201 {"pokemonId":25,"quantity":1,"earned":{"pokedollars":800,"shinyTokens":0,"firstCaptureBonus":500,"rarity":"common","arcade":false,"berryBonus":0},"wallet":{"pokedollars":800,"shinyTokens":0}}
            capture 25 again -> 201 {"pokemonId":25,"quantity":2,"earned":{"pokedollars":300,"shinyTokens":0,"firstCaptureBonus":0,"rarity":"common","arcade":false,"berryBonus":0},"wallet":{"pokedollars":1100,"shinyTokens":0}}
            capture 25 a third time -> 201 {"pokemonId":25,"quantity":3,"earned":{"pokedollars":300,"shinyTokens":0,"firstCaptureBonus":0,"rarity":"common","arcade":false,"berryBonus":0},"wallet":{"pokedollars":1400,"shinyTokens":0}}
            list -> 200 {"captures":[{"pokemonId":25,"quantity":3}]}
            release 25 -> 200 {"pokemonId":25,"quantity":2}
            list -> 200 {"captures":[{"pokemonId":25,"quantity":2}]}
            release 25 -> 200 {"pokemonId":25,"quantity":1}
            release 25 last copy -> 200 {"pokemonId":25,"quantity":0}
            release 25 with none left -> 200 {"pokemonId":25,"quantity":0}
            list -> 200 {"captures":[]}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `legendary pokemon stay unique`() = withApi {
        val ash = registerAndGetToken("ash")
        val exchanges = listOf(
            "capture mewtwo" to capture(ash, "150"),
            "capture mewtwo again" to capture(ash, "150"),
            "capture mew" to capture(ash, "151"),
            "capture mew again" to capture(ash, "151"),
            "list" to list(ash),
            "release mewtwo" to release(ash, "150"),
            "capture mewtwo after releasing it" to capture(ash, "150"),
        )

        assertEquals("""
            capture mewtwo -> 201 {"pokemonId":150,"quantity":1,"earned":{"pokedollars":3500,"shinyTokens":0,"firstCaptureBonus":500,"rarity":"legendary","arcade":false,"berryBonus":0},"wallet":{"pokedollars":3500,"shinyTokens":0}}
            capture mewtwo again -> 200 {"pokemonId":150,"quantity":1,"earned":{"pokedollars":0,"shinyTokens":0,"firstCaptureBonus":0,"rarity":null,"arcade":false,"berryBonus":0},"wallet":{"pokedollars":3500,"shinyTokens":0}}
            capture mew -> 201 {"pokemonId":151,"quantity":1,"earned":{"pokedollars":3500,"shinyTokens":0,"firstCaptureBonus":500,"rarity":"legendary","arcade":false,"berryBonus":0},"wallet":{"pokedollars":7000,"shinyTokens":0}}
            capture mew again -> 200 {"pokemonId":151,"quantity":1,"earned":{"pokedollars":0,"shinyTokens":0,"firstCaptureBonus":0,"rarity":null,"arcade":false,"berryBonus":0},"wallet":{"pokedollars":7000,"shinyTokens":0}}
            list -> 200 {"captures":[{"pokemonId":150,"quantity":1},{"pokemonId":151,"quantity":1}]}
            release mewtwo -> 200 {"pokemonId":150,"quantity":0}
            capture mewtwo after releasing it -> 201 {"pokemonId":150,"quantity":1,"earned":{"pokedollars":3000,"shinyTokens":0,"firstCaptureBonus":0,"rarity":"legendary","arcade":false,"berryBonus":0},"wallet":{"pokedollars":10000,"shinyTokens":0}}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `every user has their own captures`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        val exchanges = listOf(
            "ash captures 25" to capture(ash, "25"),
            "misty captures 25" to capture(misty, "25"),
            "misty captures 120" to capture(misty, "120"),
            "ash list" to list(ash),
            "misty list" to list(misty),
        )

        assertEquals("""
            ash captures 25 -> 201 {"pokemonId":25,"quantity":1,"earned":{"pokedollars":800,"shinyTokens":0,"firstCaptureBonus":500,"rarity":"common","arcade":false,"berryBonus":0},"wallet":{"pokedollars":800,"shinyTokens":0}}
            misty captures 25 -> 201 {"pokemonId":25,"quantity":1,"earned":{"pokedollars":800,"shinyTokens":0,"firstCaptureBonus":500,"rarity":"common","arcade":false,"berryBonus":0},"wallet":{"pokedollars":800,"shinyTokens":0}}
            misty captures 120 -> 201 {"pokemonId":120,"quantity":1,"earned":{"pokedollars":800,"shinyTokens":0,"firstCaptureBonus":500,"rarity":"common","arcade":false,"berryBonus":0},"wallet":{"pokedollars":1600,"shinyTokens":0}}
            ash list -> 200 {"captures":[{"pokemonId":25,"quantity":1}]}
            misty list -> 200 {"captures":[{"pokemonId":25,"quantity":1},{"pokemonId":120,"quantity":1}]}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `releasing a pokemon only removes it from its owner`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        val exchanges = listOf(
            "ash captures 25" to capture(ash, "25"),
            "ash captures 1" to capture(ash, "1"),
            "misty captures 25" to capture(misty, "25"),
            "ash releases 25" to release(ash, "25"),
            "ash releases 25 again" to release(ash, "25"),
            "ash list" to list(ash),
            "misty list" to list(misty),
            "ash captures 25 again" to capture(ash, "25"),
        )

        assertEquals("""
            ash captures 25 -> 201 {"pokemonId":25,"quantity":1,"earned":{"pokedollars":800,"shinyTokens":0,"firstCaptureBonus":500,"rarity":"common","arcade":false,"berryBonus":0},"wallet":{"pokedollars":800,"shinyTokens":0}}
            ash captures 1 -> 201 {"pokemonId":1,"quantity":1,"earned":{"pokedollars":2300,"shinyTokens":0,"firstCaptureBonus":500,"rarity":"rare","arcade":false,"berryBonus":0},"wallet":{"pokedollars":3100,"shinyTokens":0}}
            misty captures 25 -> 201 {"pokemonId":25,"quantity":1,"earned":{"pokedollars":800,"shinyTokens":0,"firstCaptureBonus":500,"rarity":"common","arcade":false,"berryBonus":0},"wallet":{"pokedollars":800,"shinyTokens":0}}
            ash releases 25 -> 200 {"pokemonId":25,"quantity":0}
            ash releases 25 again -> 200 {"pokemonId":25,"quantity":0}
            ash list -> 200 {"captures":[{"pokemonId":1,"quantity":1}]}
            misty list -> 200 {"captures":[{"pokemonId":25,"quantity":1}]}
            ash captures 25 again -> 201 {"pokemonId":25,"quantity":1,"earned":{"pokedollars":300,"shinyTokens":0,"firstCaptureBonus":0,"rarity":"common","arcade":false,"berryBonus":0},"wallet":{"pokedollars":3400,"shinyTokens":0}}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `releasing needs a valid session and a valid id`() = withApi {
        val ash = registerAndGetToken("ash")
        val exchanges = listOf(
            "release without token" to client.delete("/api/captures/25"),
            "release with unknown token" to release("not-a-token", "25"),
            "release without id" to release(ash, ""),
            "release 0" to release(ash, "0"),
            "release pikachu" to release(ash, "pikachu"),
        )

        assertEquals("""
            release without token -> 401 {"error":"login required"}
            release with unknown token -> 401 {"error":"login required"}
            release without id -> 400 {"error":"pokemonId is required and must be a positive integer"}
            release 0 -> 400 {"error":"pokemonId is required and must be a positive integer"}
            release pikachu -> 400 {"error":"pokemonId is required and must be a positive integer"}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `every copy is placed in the first free slot and a full Box starts the next one`() = withApi {
        val ash = registerAndGetToken("ash")
        repeat(BOX_SIZE - 1) { capture(ash, "25") }
        val exchanges = listOf(
            "capture 30th" to capture(ash, "1"),
            "capture 31st" to capture(ash, "4"),
            "copies" to copies(ash),
        )

        assertEquals("""
            capture 30th -> 201 {"pokemonId":1,"quantity":1,"earned":{"pokedollars":2300,"shinyTokens":0,"firstCaptureBonus":500,"rarity":"rare","arcade":false,"berryBonus":0},"wallet":{"pokedollars":11500,"shinyTokens":0}}
            capture 31st -> 201 {"pokemonId":4,"quantity":1,"earned":{"pokedollars":2300,"shinyTokens":0,"firstCaptureBonus":500,"rarity":"rare","arcade":false,"berryBonus":0},"wallet":{"pokedollars":13800,"shinyTokens":0}}
            copies -> 200 {"copies":[{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":2,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":1,"protected":false,"shiny":false,"working":false},{"id":3,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":2,"protected":false,"shiny":false,"working":false},{"id":4,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":3,"protected":false,"shiny":false,"working":false},{"id":5,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":4,"protected":false,"shiny":false,"working":false},{"id":6,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":5,"protected":false,"shiny":false,"working":false},{"id":7,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":6,"protected":false,"shiny":false,"working":false},{"id":8,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":7,"protected":false,"shiny":false,"working":false},{"id":9,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":8,"protected":false,"shiny":false,"working":false},{"id":10,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":9,"protected":false,"shiny":false,"working":false},{"id":11,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":10,"protected":false,"shiny":false,"working":false},{"id":12,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":11,"protected":false,"shiny":false,"working":false},{"id":13,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":12,"protected":false,"shiny":false,"working":false},{"id":14,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":13,"protected":false,"shiny":false,"working":false},{"id":15,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":14,"protected":false,"shiny":false,"working":false},{"id":16,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":15,"protected":false,"shiny":false,"working":false},{"id":17,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":16,"protected":false,"shiny":false,"working":false},{"id":18,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":17,"protected":false,"shiny":false,"working":false},{"id":19,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":18,"protected":false,"shiny":false,"working":false},{"id":20,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":19,"protected":false,"shiny":false,"working":false},{"id":21,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":20,"protected":false,"shiny":false,"working":false},{"id":22,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":21,"protected":false,"shiny":false,"working":false},{"id":23,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":22,"protected":false,"shiny":false,"working":false},{"id":24,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":23,"protected":false,"shiny":false,"working":false},{"id":25,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":24,"protected":false,"shiny":false,"working":false},{"id":26,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":25,"protected":false,"shiny":false,"working":false},{"id":27,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":26,"protected":false,"shiny":false,"working":false},{"id":28,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":27,"protected":false,"shiny":false,"working":false},{"id":29,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":28,"protected":false,"shiny":false,"working":false},{"id":30,"pokemonId":1,"capturedAt":"<date>","box":1,"slot":29,"protected":false,"shiny":false,"working":false},{"id":31,"pokemonId":4,"capturedAt":"<date>","box":2,"slot":0,"protected":false,"shiny":false,"working":false}],"boxSize":30}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `releasing a copy leaves its slot free for the next capture`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        val exchanges = listOf(
            "capture 25" to capture(ash, "25"),
            "capture 1" to capture(ash, "1"),
            "capture 25 again" to capture(ash, "25"),
            "misty captures 4" to capture(misty, "4"),
            "release the copy 2" to releaseCopy(ash, "2"),
            "release it again" to releaseCopy(ash, "2"),
            "release a copy of misty" to releaseCopy(ash, "4"),
            "copies" to copies(ash),
            "capture 7 takes the free slot" to capture(ash, "7"),
            "copies" to copies(ash),
            "release a species releases its last copy" to release(ash, "25"),
            "copies" to copies(ash),
            "misty copies" to copies(misty),
        )

        assertEquals("""
            capture 25 -> 201 {"pokemonId":25,"quantity":1,"earned":{"pokedollars":800,"shinyTokens":0,"firstCaptureBonus":500,"rarity":"common","arcade":false,"berryBonus":0},"wallet":{"pokedollars":800,"shinyTokens":0}}
            capture 1 -> 201 {"pokemonId":1,"quantity":1,"earned":{"pokedollars":2300,"shinyTokens":0,"firstCaptureBonus":500,"rarity":"rare","arcade":false,"berryBonus":0},"wallet":{"pokedollars":3100,"shinyTokens":0}}
            capture 25 again -> 201 {"pokemonId":25,"quantity":2,"earned":{"pokedollars":300,"shinyTokens":0,"firstCaptureBonus":0,"rarity":"common","arcade":false,"berryBonus":0},"wallet":{"pokedollars":3400,"shinyTokens":0}}
            misty captures 4 -> 201 {"pokemonId":4,"quantity":1,"earned":{"pokedollars":2300,"shinyTokens":0,"firstCaptureBonus":500,"rarity":"rare","arcade":false,"berryBonus":0},"wallet":{"pokedollars":2300,"shinyTokens":0}}
            release the copy 2 -> 200 {"pokemonId":1,"quantity":0}
            release it again -> 404 {"error":"That copy does not exist"}
            release a copy of misty -> 404 {"error":"That copy does not exist"}
            copies -> 200 {"copies":[{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":3,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":2,"protected":false,"shiny":false,"working":false}],"boxSize":30}
            capture 7 takes the free slot -> 201 {"pokemonId":7,"quantity":1,"earned":{"pokedollars":2300,"shinyTokens":0,"firstCaptureBonus":500,"rarity":"rare","arcade":false,"berryBonus":0},"wallet":{"pokedollars":5700,"shinyTokens":0}}
            copies -> 200 {"copies":[{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":5,"pokemonId":7,"capturedAt":"<date>","box":1,"slot":1,"protected":false,"shiny":false,"working":false},{"id":3,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":2,"protected":false,"shiny":false,"working":false}],"boxSize":30}
            release a species releases its last copy -> 200 {"pokemonId":25,"quantity":1}
            copies -> 200 {"copies":[{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":5,"pokemonId":7,"capturedAt":"<date>","box":1,"slot":1,"protected":false,"shiny":false,"working":false}],"boxSize":30}
            misty copies -> 200 {"copies":[{"id":4,"pokemonId":4,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false}],"boxSize":30}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `releasing a copy needs a valid session and id`() = withApi {
        val ash = registerAndGetToken("ash")
        val exchanges = listOf(
            "list without token" to client.get("/api/captures/copies"),
            "release without token" to client.delete("/api/captures/copies/1"),
            "list with unknown token" to copies("not-a-token"),
            "release with unknown token" to releaseCopy("not-a-token", "1"),
            "release 0" to releaseCopy(ash, "0"),
            "release pikachu" to releaseCopy(ash, "pikachu"),
            "release one that does not exist" to releaseCopy(ash, "999"),
            "list" to copies(ash),
        )

        assertEquals("""
            list without token -> 401 {"error":"login required"}
            release without token -> 401 {"error":"login required"}
            list with unknown token -> 401 {"error":"login required"}
            release with unknown token -> 401 {"error":"login required"}
            release 0 -> 400 {"error":"copyId must be a positive integer"}
            release pikachu -> 400 {"error":"copyId must be a positive integer"}
            release one that does not exist -> 404 {"error":"That copy does not exist"}
            list -> 200 {"copies":[],"boxSize":30}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `a copy moves to a free slot, swaps with the one in its place or goes to another Box`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        repeat(BOX_SIZE) { capture(ash, "25") }
        val exchanges = listOf(
            "capture 7 in the second Box" to capture(ash, "7"),
            "capture 1 in the second Box" to capture(ash, "1"),
            "move copy 31 to a free slot" to moveCopy(ash, "31", """{"box":2,"slot":10}"""),
            "move copy 1 onto copy 2, which swap" to moveCopy(ash, "1", """{"box":1,"slot":1}"""),
            "move copy 2 to the second Box onto copy 32" to moveCopy(ash, "2", """{"box":2,"slot":1}"""),
            "move copy 3 where it already is" to moveCopy(ash, "3", """{"box":1,"slot":2}"""),
            "move copy 31 to the first Box onto copy 5" to moveCopy(ash, "31", """{"box":1,"slot":4}"""),
            "copies" to copies(ash),
            "misty copies" to copies(misty),
        )

        assertEquals("""
            capture 7 in the second Box -> 201 {"pokemonId":7,"quantity":1,"earned":{"pokedollars":2300,"shinyTokens":0,"firstCaptureBonus":500,"rarity":"rare","arcade":false,"berryBonus":0},"wallet":{"pokedollars":11800,"shinyTokens":0}}
            capture 1 in the second Box -> 201 {"pokemonId":1,"quantity":1,"earned":{"pokedollars":2300,"shinyTokens":0,"firstCaptureBonus":500,"rarity":"rare","arcade":false,"berryBonus":0},"wallet":{"pokedollars":14100,"shinyTokens":0}}
            move copy 31 to a free slot -> 200 {"copies":[{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":2,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":1,"protected":false,"shiny":false,"working":false},{"id":3,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":2,"protected":false,"shiny":false,"working":false},{"id":4,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":3,"protected":false,"shiny":false,"working":false},{"id":5,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":4,"protected":false,"shiny":false,"working":false},{"id":6,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":5,"protected":false,"shiny":false,"working":false},{"id":7,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":6,"protected":false,"shiny":false,"working":false},{"id":8,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":7,"protected":false,"shiny":false,"working":false},{"id":9,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":8,"protected":false,"shiny":false,"working":false},{"id":10,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":9,"protected":false,"shiny":false,"working":false},{"id":11,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":10,"protected":false,"shiny":false,"working":false},{"id":12,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":11,"protected":false,"shiny":false,"working":false},{"id":13,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":12,"protected":false,"shiny":false,"working":false},{"id":14,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":13,"protected":false,"shiny":false,"working":false},{"id":15,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":14,"protected":false,"shiny":false,"working":false},{"id":16,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":15,"protected":false,"shiny":false,"working":false},{"id":17,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":16,"protected":false,"shiny":false,"working":false},{"id":18,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":17,"protected":false,"shiny":false,"working":false},{"id":19,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":18,"protected":false,"shiny":false,"working":false},{"id":20,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":19,"protected":false,"shiny":false,"working":false},{"id":21,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":20,"protected":false,"shiny":false,"working":false},{"id":22,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":21,"protected":false,"shiny":false,"working":false},{"id":23,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":22,"protected":false,"shiny":false,"working":false},{"id":24,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":23,"protected":false,"shiny":false,"working":false},{"id":25,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":24,"protected":false,"shiny":false,"working":false},{"id":26,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":25,"protected":false,"shiny":false,"working":false},{"id":27,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":26,"protected":false,"shiny":false,"working":false},{"id":28,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":27,"protected":false,"shiny":false,"working":false},{"id":29,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":28,"protected":false,"shiny":false,"working":false},{"id":30,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":29,"protected":false,"shiny":false,"working":false},{"id":32,"pokemonId":1,"capturedAt":"<date>","box":2,"slot":1,"protected":false,"shiny":false,"working":false},{"id":31,"pokemonId":7,"capturedAt":"<date>","box":2,"slot":10,"protected":false,"shiny":false,"working":false}],"boxSize":30}
            move copy 1 onto copy 2, which swap -> 200 {"copies":[{"id":2,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":1,"protected":false,"shiny":false,"working":false},{"id":3,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":2,"protected":false,"shiny":false,"working":false},{"id":4,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":3,"protected":false,"shiny":false,"working":false},{"id":5,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":4,"protected":false,"shiny":false,"working":false},{"id":6,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":5,"protected":false,"shiny":false,"working":false},{"id":7,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":6,"protected":false,"shiny":false,"working":false},{"id":8,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":7,"protected":false,"shiny":false,"working":false},{"id":9,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":8,"protected":false,"shiny":false,"working":false},{"id":10,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":9,"protected":false,"shiny":false,"working":false},{"id":11,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":10,"protected":false,"shiny":false,"working":false},{"id":12,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":11,"protected":false,"shiny":false,"working":false},{"id":13,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":12,"protected":false,"shiny":false,"working":false},{"id":14,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":13,"protected":false,"shiny":false,"working":false},{"id":15,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":14,"protected":false,"shiny":false,"working":false},{"id":16,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":15,"protected":false,"shiny":false,"working":false},{"id":17,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":16,"protected":false,"shiny":false,"working":false},{"id":18,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":17,"protected":false,"shiny":false,"working":false},{"id":19,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":18,"protected":false,"shiny":false,"working":false},{"id":20,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":19,"protected":false,"shiny":false,"working":false},{"id":21,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":20,"protected":false,"shiny":false,"working":false},{"id":22,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":21,"protected":false,"shiny":false,"working":false},{"id":23,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":22,"protected":false,"shiny":false,"working":false},{"id":24,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":23,"protected":false,"shiny":false,"working":false},{"id":25,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":24,"protected":false,"shiny":false,"working":false},{"id":26,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":25,"protected":false,"shiny":false,"working":false},{"id":27,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":26,"protected":false,"shiny":false,"working":false},{"id":28,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":27,"protected":false,"shiny":false,"working":false},{"id":29,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":28,"protected":false,"shiny":false,"working":false},{"id":30,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":29,"protected":false,"shiny":false,"working":false},{"id":32,"pokemonId":1,"capturedAt":"<date>","box":2,"slot":1,"protected":false,"shiny":false,"working":false},{"id":31,"pokemonId":7,"capturedAt":"<date>","box":2,"slot":10,"protected":false,"shiny":false,"working":false}],"boxSize":30}
            move copy 2 to the second Box onto copy 32 -> 200 {"copies":[{"id":32,"pokemonId":1,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":1,"protected":false,"shiny":false,"working":false},{"id":3,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":2,"protected":false,"shiny":false,"working":false},{"id":4,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":3,"protected":false,"shiny":false,"working":false},{"id":5,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":4,"protected":false,"shiny":false,"working":false},{"id":6,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":5,"protected":false,"shiny":false,"working":false},{"id":7,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":6,"protected":false,"shiny":false,"working":false},{"id":8,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":7,"protected":false,"shiny":false,"working":false},{"id":9,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":8,"protected":false,"shiny":false,"working":false},{"id":10,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":9,"protected":false,"shiny":false,"working":false},{"id":11,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":10,"protected":false,"shiny":false,"working":false},{"id":12,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":11,"protected":false,"shiny":false,"working":false},{"id":13,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":12,"protected":false,"shiny":false,"working":false},{"id":14,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":13,"protected":false,"shiny":false,"working":false},{"id":15,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":14,"protected":false,"shiny":false,"working":false},{"id":16,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":15,"protected":false,"shiny":false,"working":false},{"id":17,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":16,"protected":false,"shiny":false,"working":false},{"id":18,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":17,"protected":false,"shiny":false,"working":false},{"id":19,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":18,"protected":false,"shiny":false,"working":false},{"id":20,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":19,"protected":false,"shiny":false,"working":false},{"id":21,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":20,"protected":false,"shiny":false,"working":false},{"id":22,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":21,"protected":false,"shiny":false,"working":false},{"id":23,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":22,"protected":false,"shiny":false,"working":false},{"id":24,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":23,"protected":false,"shiny":false,"working":false},{"id":25,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":24,"protected":false,"shiny":false,"working":false},{"id":26,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":25,"protected":false,"shiny":false,"working":false},{"id":27,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":26,"protected":false,"shiny":false,"working":false},{"id":28,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":27,"protected":false,"shiny":false,"working":false},{"id":29,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":28,"protected":false,"shiny":false,"working":false},{"id":30,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":29,"protected":false,"shiny":false,"working":false},{"id":2,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":1,"protected":false,"shiny":false,"working":false},{"id":31,"pokemonId":7,"capturedAt":"<date>","box":2,"slot":10,"protected":false,"shiny":false,"working":false}],"boxSize":30}
            move copy 3 where it already is -> 200 {"copies":[{"id":32,"pokemonId":1,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":1,"protected":false,"shiny":false,"working":false},{"id":3,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":2,"protected":false,"shiny":false,"working":false},{"id":4,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":3,"protected":false,"shiny":false,"working":false},{"id":5,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":4,"protected":false,"shiny":false,"working":false},{"id":6,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":5,"protected":false,"shiny":false,"working":false},{"id":7,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":6,"protected":false,"shiny":false,"working":false},{"id":8,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":7,"protected":false,"shiny":false,"working":false},{"id":9,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":8,"protected":false,"shiny":false,"working":false},{"id":10,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":9,"protected":false,"shiny":false,"working":false},{"id":11,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":10,"protected":false,"shiny":false,"working":false},{"id":12,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":11,"protected":false,"shiny":false,"working":false},{"id":13,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":12,"protected":false,"shiny":false,"working":false},{"id":14,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":13,"protected":false,"shiny":false,"working":false},{"id":15,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":14,"protected":false,"shiny":false,"working":false},{"id":16,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":15,"protected":false,"shiny":false,"working":false},{"id":17,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":16,"protected":false,"shiny":false,"working":false},{"id":18,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":17,"protected":false,"shiny":false,"working":false},{"id":19,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":18,"protected":false,"shiny":false,"working":false},{"id":20,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":19,"protected":false,"shiny":false,"working":false},{"id":21,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":20,"protected":false,"shiny":false,"working":false},{"id":22,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":21,"protected":false,"shiny":false,"working":false},{"id":23,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":22,"protected":false,"shiny":false,"working":false},{"id":24,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":23,"protected":false,"shiny":false,"working":false},{"id":25,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":24,"protected":false,"shiny":false,"working":false},{"id":26,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":25,"protected":false,"shiny":false,"working":false},{"id":27,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":26,"protected":false,"shiny":false,"working":false},{"id":28,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":27,"protected":false,"shiny":false,"working":false},{"id":29,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":28,"protected":false,"shiny":false,"working":false},{"id":30,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":29,"protected":false,"shiny":false,"working":false},{"id":2,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":1,"protected":false,"shiny":false,"working":false},{"id":31,"pokemonId":7,"capturedAt":"<date>","box":2,"slot":10,"protected":false,"shiny":false,"working":false}],"boxSize":30}
            move copy 31 to the first Box onto copy 5 -> 200 {"copies":[{"id":32,"pokemonId":1,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":1,"protected":false,"shiny":false,"working":false},{"id":3,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":2,"protected":false,"shiny":false,"working":false},{"id":4,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":3,"protected":false,"shiny":false,"working":false},{"id":31,"pokemonId":7,"capturedAt":"<date>","box":1,"slot":4,"protected":false,"shiny":false,"working":false},{"id":6,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":5,"protected":false,"shiny":false,"working":false},{"id":7,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":6,"protected":false,"shiny":false,"working":false},{"id":8,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":7,"protected":false,"shiny":false,"working":false},{"id":9,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":8,"protected":false,"shiny":false,"working":false},{"id":10,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":9,"protected":false,"shiny":false,"working":false},{"id":11,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":10,"protected":false,"shiny":false,"working":false},{"id":12,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":11,"protected":false,"shiny":false,"working":false},{"id":13,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":12,"protected":false,"shiny":false,"working":false},{"id":14,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":13,"protected":false,"shiny":false,"working":false},{"id":15,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":14,"protected":false,"shiny":false,"working":false},{"id":16,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":15,"protected":false,"shiny":false,"working":false},{"id":17,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":16,"protected":false,"shiny":false,"working":false},{"id":18,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":17,"protected":false,"shiny":false,"working":false},{"id":19,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":18,"protected":false,"shiny":false,"working":false},{"id":20,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":19,"protected":false,"shiny":false,"working":false},{"id":21,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":20,"protected":false,"shiny":false,"working":false},{"id":22,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":21,"protected":false,"shiny":false,"working":false},{"id":23,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":22,"protected":false,"shiny":false,"working":false},{"id":24,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":23,"protected":false,"shiny":false,"working":false},{"id":25,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":24,"protected":false,"shiny":false,"working":false},{"id":26,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":25,"protected":false,"shiny":false,"working":false},{"id":27,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":26,"protected":false,"shiny":false,"working":false},{"id":28,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":27,"protected":false,"shiny":false,"working":false},{"id":29,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":28,"protected":false,"shiny":false,"working":false},{"id":30,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":29,"protected":false,"shiny":false,"working":false},{"id":2,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":1,"protected":false,"shiny":false,"working":false},{"id":5,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":10,"protected":false,"shiny":false,"working":false}],"boxSize":30}
            copies -> 200 {"copies":[{"id":32,"pokemonId":1,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":1,"protected":false,"shiny":false,"working":false},{"id":3,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":2,"protected":false,"shiny":false,"working":false},{"id":4,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":3,"protected":false,"shiny":false,"working":false},{"id":31,"pokemonId":7,"capturedAt":"<date>","box":1,"slot":4,"protected":false,"shiny":false,"working":false},{"id":6,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":5,"protected":false,"shiny":false,"working":false},{"id":7,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":6,"protected":false,"shiny":false,"working":false},{"id":8,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":7,"protected":false,"shiny":false,"working":false},{"id":9,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":8,"protected":false,"shiny":false,"working":false},{"id":10,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":9,"protected":false,"shiny":false,"working":false},{"id":11,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":10,"protected":false,"shiny":false,"working":false},{"id":12,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":11,"protected":false,"shiny":false,"working":false},{"id":13,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":12,"protected":false,"shiny":false,"working":false},{"id":14,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":13,"protected":false,"shiny":false,"working":false},{"id":15,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":14,"protected":false,"shiny":false,"working":false},{"id":16,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":15,"protected":false,"shiny":false,"working":false},{"id":17,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":16,"protected":false,"shiny":false,"working":false},{"id":18,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":17,"protected":false,"shiny":false,"working":false},{"id":19,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":18,"protected":false,"shiny":false,"working":false},{"id":20,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":19,"protected":false,"shiny":false,"working":false},{"id":21,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":20,"protected":false,"shiny":false,"working":false},{"id":22,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":21,"protected":false,"shiny":false,"working":false},{"id":23,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":22,"protected":false,"shiny":false,"working":false},{"id":24,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":23,"protected":false,"shiny":false,"working":false},{"id":25,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":24,"protected":false,"shiny":false,"working":false},{"id":26,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":25,"protected":false,"shiny":false,"working":false},{"id":27,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":26,"protected":false,"shiny":false,"working":false},{"id":28,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":27,"protected":false,"shiny":false,"working":false},{"id":29,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":28,"protected":false,"shiny":false,"working":false},{"id":30,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":29,"protected":false,"shiny":false,"working":false},{"id":2,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":1,"protected":false,"shiny":false,"working":false},{"id":5,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":10,"protected":false,"shiny":false,"working":false}],"boxSize":30}
            misty copies -> 200 {"copies":[],"boxSize":30}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `moving a copy needs a valid session, copy and place`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        capture(ash, "25")
        capture(misty, "4")
        val exchanges = listOf(
            "move without token" to client.put("/api/captures/copies/1/position"),
            "move with unknown token" to moveCopy("not-a-token", "1", """{"box":1,"slot":3}"""),
            "move copy 0" to moveCopy(ash, "0", """{"box":1,"slot":3}"""),
            "move copy pikachu" to moveCopy(ash, "pikachu", """{"box":1,"slot":3}"""),
            "move a copy that does not exist" to moveCopy(ash, "999", """{"box":1,"slot":3}"""),
            "move a copy of misty" to moveCopy(ash, "2", """{"box":1,"slot":3}"""),
            "move to Box 0" to moveCopy(ash, "1", """{"box":0,"slot":3}"""),
            "move to slot -1" to moveCopy(ash, "1", """{"box":1,"slot":-1}"""),
            "move to slot 30" to moveCopy(ash, "1", """{"box":1,"slot":30}"""),
            "move to a Box that does not exist yet" to moveCopy(ash, "1", """{"box":2,"slot":0}"""),
            "copies" to copies(ash),
        )

        assertEquals("""
            move without token -> 401 {"error":"login required"}
            move with unknown token -> 401 {"error":"login required"}
            move copy 0 -> 400 {"error":"copyId must be a positive integer"}
            move copy pikachu -> 400 {"error":"copyId must be a positive integer"}
            move a copy that does not exist -> 404 {"error":"That copy does not exist"}
            move a copy of misty -> 404 {"error":"That copy does not exist"}
            move to Box 0 -> 400 {"error":"box must be at least 1 and slot between 0 and 29"}
            move to slot -1 -> 400 {"error":"box must be at least 1 and slot between 0 and 29"}
            move to slot 30 -> 400 {"error":"box must be at least 1 and slot between 0 and 29"}
            move to a Box that does not exist yet -> 400 {"error":"That Box does not exist yet"}
            copies -> 200 {"copies":[{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false}],"boxSize":30}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `sorting packs the copies by Pokédex number, one Box or all of them`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        listOf("25", "7", "25", "1", "4").forEach { capture(ash, it) }
        capture(misty, "150")
        repeat(BOX_SIZE - 2) { capture(ash, "25") }
        listOf("133", "1", "52").forEach { capture(ash, it) }
        val exchanges = listOf(
            "release copy 2 to leave a gap" to releaseCopy(ash, "2"),
            "sort the second box" to sortCopies(ash, """{"box":2}"""),
            "copies" to copies(ash),
            "sort the first box" to sortCopies(ash, """{"box":1}"""),
            "copies" to copies(ash),
            "sort everything" to sortCopies(ash, "{}"),
            "copies" to copies(ash),
            "misty copies" to copies(misty),
        )

        assertEquals("""
            release copy 2 to leave a gap -> 200 {"pokemonId":7,"quantity":0}
            sort the second box -> 200 {"copies":[{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":3,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":2,"protected":false,"shiny":false,"working":false},{"id":4,"pokemonId":1,"capturedAt":"<date>","box":1,"slot":3,"protected":false,"shiny":false,"working":false},{"id":5,"pokemonId":4,"capturedAt":"<date>","box":1,"slot":4,"protected":false,"shiny":false,"working":false},{"id":7,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":5,"protected":false,"shiny":false,"working":false},{"id":8,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":6,"protected":false,"shiny":false,"working":false},{"id":9,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":7,"protected":false,"shiny":false,"working":false},{"id":10,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":8,"protected":false,"shiny":false,"working":false},{"id":11,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":9,"protected":false,"shiny":false,"working":false},{"id":12,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":10,"protected":false,"shiny":false,"working":false},{"id":13,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":11,"protected":false,"shiny":false,"working":false},{"id":14,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":12,"protected":false,"shiny":false,"working":false},{"id":15,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":13,"protected":false,"shiny":false,"working":false},{"id":16,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":14,"protected":false,"shiny":false,"working":false},{"id":17,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":15,"protected":false,"shiny":false,"working":false},{"id":18,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":16,"protected":false,"shiny":false,"working":false},{"id":19,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":17,"protected":false,"shiny":false,"working":false},{"id":20,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":18,"protected":false,"shiny":false,"working":false},{"id":21,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":19,"protected":false,"shiny":false,"working":false},{"id":22,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":20,"protected":false,"shiny":false,"working":false},{"id":23,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":21,"protected":false,"shiny":false,"working":false},{"id":24,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":22,"protected":false,"shiny":false,"working":false},{"id":25,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":23,"protected":false,"shiny":false,"working":false},{"id":26,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":24,"protected":false,"shiny":false,"working":false},{"id":27,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":25,"protected":false,"shiny":false,"working":false},{"id":28,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":26,"protected":false,"shiny":false,"working":false},{"id":29,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":27,"protected":false,"shiny":false,"working":false},{"id":30,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":28,"protected":false,"shiny":false,"working":false},{"id":31,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":29,"protected":false,"shiny":false,"working":false},{"id":36,"pokemonId":1,"capturedAt":"<date>","box":2,"slot":0,"protected":false,"shiny":false,"working":false},{"id":32,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":1,"protected":false,"shiny":false,"working":false},{"id":33,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":2,"protected":false,"shiny":false,"working":false},{"id":34,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":3,"protected":false,"shiny":false,"working":false},{"id":37,"pokemonId":52,"capturedAt":"<date>","box":2,"slot":4,"protected":false,"shiny":false,"working":false},{"id":35,"pokemonId":133,"capturedAt":"<date>","box":2,"slot":5,"protected":false,"shiny":false,"working":false}],"boxSize":30}
            copies -> 200 {"copies":[{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":3,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":2,"protected":false,"shiny":false,"working":false},{"id":4,"pokemonId":1,"capturedAt":"<date>","box":1,"slot":3,"protected":false,"shiny":false,"working":false},{"id":5,"pokemonId":4,"capturedAt":"<date>","box":1,"slot":4,"protected":false,"shiny":false,"working":false},{"id":7,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":5,"protected":false,"shiny":false,"working":false},{"id":8,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":6,"protected":false,"shiny":false,"working":false},{"id":9,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":7,"protected":false,"shiny":false,"working":false},{"id":10,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":8,"protected":false,"shiny":false,"working":false},{"id":11,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":9,"protected":false,"shiny":false,"working":false},{"id":12,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":10,"protected":false,"shiny":false,"working":false},{"id":13,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":11,"protected":false,"shiny":false,"working":false},{"id":14,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":12,"protected":false,"shiny":false,"working":false},{"id":15,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":13,"protected":false,"shiny":false,"working":false},{"id":16,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":14,"protected":false,"shiny":false,"working":false},{"id":17,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":15,"protected":false,"shiny":false,"working":false},{"id":18,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":16,"protected":false,"shiny":false,"working":false},{"id":19,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":17,"protected":false,"shiny":false,"working":false},{"id":20,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":18,"protected":false,"shiny":false,"working":false},{"id":21,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":19,"protected":false,"shiny":false,"working":false},{"id":22,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":20,"protected":false,"shiny":false,"working":false},{"id":23,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":21,"protected":false,"shiny":false,"working":false},{"id":24,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":22,"protected":false,"shiny":false,"working":false},{"id":25,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":23,"protected":false,"shiny":false,"working":false},{"id":26,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":24,"protected":false,"shiny":false,"working":false},{"id":27,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":25,"protected":false,"shiny":false,"working":false},{"id":28,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":26,"protected":false,"shiny":false,"working":false},{"id":29,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":27,"protected":false,"shiny":false,"working":false},{"id":30,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":28,"protected":false,"shiny":false,"working":false},{"id":31,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":29,"protected":false,"shiny":false,"working":false},{"id":36,"pokemonId":1,"capturedAt":"<date>","box":2,"slot":0,"protected":false,"shiny":false,"working":false},{"id":32,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":1,"protected":false,"shiny":false,"working":false},{"id":33,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":2,"protected":false,"shiny":false,"working":false},{"id":34,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":3,"protected":false,"shiny":false,"working":false},{"id":37,"pokemonId":52,"capturedAt":"<date>","box":2,"slot":4,"protected":false,"shiny":false,"working":false},{"id":35,"pokemonId":133,"capturedAt":"<date>","box":2,"slot":5,"protected":false,"shiny":false,"working":false}],"boxSize":30}
            sort the first box -> 200 {"copies":[{"id":4,"pokemonId":1,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":5,"pokemonId":4,"capturedAt":"<date>","box":1,"slot":1,"protected":false,"shiny":false,"working":false},{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":2,"protected":false,"shiny":false,"working":false},{"id":3,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":3,"protected":false,"shiny":false,"working":false},{"id":7,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":4,"protected":false,"shiny":false,"working":false},{"id":8,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":5,"protected":false,"shiny":false,"working":false},{"id":9,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":6,"protected":false,"shiny":false,"working":false},{"id":10,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":7,"protected":false,"shiny":false,"working":false},{"id":11,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":8,"protected":false,"shiny":false,"working":false},{"id":12,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":9,"protected":false,"shiny":false,"working":false},{"id":13,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":10,"protected":false,"shiny":false,"working":false},{"id":14,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":11,"protected":false,"shiny":false,"working":false},{"id":15,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":12,"protected":false,"shiny":false,"working":false},{"id":16,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":13,"protected":false,"shiny":false,"working":false},{"id":17,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":14,"protected":false,"shiny":false,"working":false},{"id":18,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":15,"protected":false,"shiny":false,"working":false},{"id":19,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":16,"protected":false,"shiny":false,"working":false},{"id":20,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":17,"protected":false,"shiny":false,"working":false},{"id":21,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":18,"protected":false,"shiny":false,"working":false},{"id":22,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":19,"protected":false,"shiny":false,"working":false},{"id":23,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":20,"protected":false,"shiny":false,"working":false},{"id":24,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":21,"protected":false,"shiny":false,"working":false},{"id":25,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":22,"protected":false,"shiny":false,"working":false},{"id":26,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":23,"protected":false,"shiny":false,"working":false},{"id":27,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":24,"protected":false,"shiny":false,"working":false},{"id":28,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":25,"protected":false,"shiny":false,"working":false},{"id":29,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":26,"protected":false,"shiny":false,"working":false},{"id":30,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":27,"protected":false,"shiny":false,"working":false},{"id":31,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":28,"protected":false,"shiny":false,"working":false},{"id":36,"pokemonId":1,"capturedAt":"<date>","box":2,"slot":0,"protected":false,"shiny":false,"working":false},{"id":32,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":1,"protected":false,"shiny":false,"working":false},{"id":33,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":2,"protected":false,"shiny":false,"working":false},{"id":34,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":3,"protected":false,"shiny":false,"working":false},{"id":37,"pokemonId":52,"capturedAt":"<date>","box":2,"slot":4,"protected":false,"shiny":false,"working":false},{"id":35,"pokemonId":133,"capturedAt":"<date>","box":2,"slot":5,"protected":false,"shiny":false,"working":false}],"boxSize":30}
            copies -> 200 {"copies":[{"id":4,"pokemonId":1,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":5,"pokemonId":4,"capturedAt":"<date>","box":1,"slot":1,"protected":false,"shiny":false,"working":false},{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":2,"protected":false,"shiny":false,"working":false},{"id":3,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":3,"protected":false,"shiny":false,"working":false},{"id":7,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":4,"protected":false,"shiny":false,"working":false},{"id":8,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":5,"protected":false,"shiny":false,"working":false},{"id":9,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":6,"protected":false,"shiny":false,"working":false},{"id":10,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":7,"protected":false,"shiny":false,"working":false},{"id":11,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":8,"protected":false,"shiny":false,"working":false},{"id":12,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":9,"protected":false,"shiny":false,"working":false},{"id":13,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":10,"protected":false,"shiny":false,"working":false},{"id":14,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":11,"protected":false,"shiny":false,"working":false},{"id":15,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":12,"protected":false,"shiny":false,"working":false},{"id":16,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":13,"protected":false,"shiny":false,"working":false},{"id":17,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":14,"protected":false,"shiny":false,"working":false},{"id":18,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":15,"protected":false,"shiny":false,"working":false},{"id":19,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":16,"protected":false,"shiny":false,"working":false},{"id":20,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":17,"protected":false,"shiny":false,"working":false},{"id":21,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":18,"protected":false,"shiny":false,"working":false},{"id":22,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":19,"protected":false,"shiny":false,"working":false},{"id":23,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":20,"protected":false,"shiny":false,"working":false},{"id":24,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":21,"protected":false,"shiny":false,"working":false},{"id":25,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":22,"protected":false,"shiny":false,"working":false},{"id":26,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":23,"protected":false,"shiny":false,"working":false},{"id":27,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":24,"protected":false,"shiny":false,"working":false},{"id":28,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":25,"protected":false,"shiny":false,"working":false},{"id":29,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":26,"protected":false,"shiny":false,"working":false},{"id":30,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":27,"protected":false,"shiny":false,"working":false},{"id":31,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":28,"protected":false,"shiny":false,"working":false},{"id":36,"pokemonId":1,"capturedAt":"<date>","box":2,"slot":0,"protected":false,"shiny":false,"working":false},{"id":32,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":1,"protected":false,"shiny":false,"working":false},{"id":33,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":2,"protected":false,"shiny":false,"working":false},{"id":34,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":3,"protected":false,"shiny":false,"working":false},{"id":37,"pokemonId":52,"capturedAt":"<date>","box":2,"slot":4,"protected":false,"shiny":false,"working":false},{"id":35,"pokemonId":133,"capturedAt":"<date>","box":2,"slot":5,"protected":false,"shiny":false,"working":false}],"boxSize":30}
            sort everything -> 200 {"copies":[{"id":4,"pokemonId":1,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":36,"pokemonId":1,"capturedAt":"<date>","box":1,"slot":1,"protected":false,"shiny":false,"working":false},{"id":5,"pokemonId":4,"capturedAt":"<date>","box":1,"slot":2,"protected":false,"shiny":false,"working":false},{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":3,"protected":false,"shiny":false,"working":false},{"id":3,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":4,"protected":false,"shiny":false,"working":false},{"id":7,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":5,"protected":false,"shiny":false,"working":false},{"id":8,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":6,"protected":false,"shiny":false,"working":false},{"id":9,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":7,"protected":false,"shiny":false,"working":false},{"id":10,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":8,"protected":false,"shiny":false,"working":false},{"id":11,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":9,"protected":false,"shiny":false,"working":false},{"id":12,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":10,"protected":false,"shiny":false,"working":false},{"id":13,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":11,"protected":false,"shiny":false,"working":false},{"id":14,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":12,"protected":false,"shiny":false,"working":false},{"id":15,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":13,"protected":false,"shiny":false,"working":false},{"id":16,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":14,"protected":false,"shiny":false,"working":false},{"id":17,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":15,"protected":false,"shiny":false,"working":false},{"id":18,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":16,"protected":false,"shiny":false,"working":false},{"id":19,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":17,"protected":false,"shiny":false,"working":false},{"id":20,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":18,"protected":false,"shiny":false,"working":false},{"id":21,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":19,"protected":false,"shiny":false,"working":false},{"id":22,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":20,"protected":false,"shiny":false,"working":false},{"id":23,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":21,"protected":false,"shiny":false,"working":false},{"id":24,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":22,"protected":false,"shiny":false,"working":false},{"id":25,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":23,"protected":false,"shiny":false,"working":false},{"id":26,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":24,"protected":false,"shiny":false,"working":false},{"id":27,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":25,"protected":false,"shiny":false,"working":false},{"id":28,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":26,"protected":false,"shiny":false,"working":false},{"id":29,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":27,"protected":false,"shiny":false,"working":false},{"id":30,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":28,"protected":false,"shiny":false,"working":false},{"id":31,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":29,"protected":false,"shiny":false,"working":false},{"id":32,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":0,"protected":false,"shiny":false,"working":false},{"id":33,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":1,"protected":false,"shiny":false,"working":false},{"id":34,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":2,"protected":false,"shiny":false,"working":false},{"id":37,"pokemonId":52,"capturedAt":"<date>","box":2,"slot":3,"protected":false,"shiny":false,"working":false},{"id":35,"pokemonId":133,"capturedAt":"<date>","box":2,"slot":4,"protected":false,"shiny":false,"working":false}],"boxSize":30}
            copies -> 200 {"copies":[{"id":4,"pokemonId":1,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":36,"pokemonId":1,"capturedAt":"<date>","box":1,"slot":1,"protected":false,"shiny":false,"working":false},{"id":5,"pokemonId":4,"capturedAt":"<date>","box":1,"slot":2,"protected":false,"shiny":false,"working":false},{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":3,"protected":false,"shiny":false,"working":false},{"id":3,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":4,"protected":false,"shiny":false,"working":false},{"id":7,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":5,"protected":false,"shiny":false,"working":false},{"id":8,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":6,"protected":false,"shiny":false,"working":false},{"id":9,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":7,"protected":false,"shiny":false,"working":false},{"id":10,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":8,"protected":false,"shiny":false,"working":false},{"id":11,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":9,"protected":false,"shiny":false,"working":false},{"id":12,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":10,"protected":false,"shiny":false,"working":false},{"id":13,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":11,"protected":false,"shiny":false,"working":false},{"id":14,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":12,"protected":false,"shiny":false,"working":false},{"id":15,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":13,"protected":false,"shiny":false,"working":false},{"id":16,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":14,"protected":false,"shiny":false,"working":false},{"id":17,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":15,"protected":false,"shiny":false,"working":false},{"id":18,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":16,"protected":false,"shiny":false,"working":false},{"id":19,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":17,"protected":false,"shiny":false,"working":false},{"id":20,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":18,"protected":false,"shiny":false,"working":false},{"id":21,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":19,"protected":false,"shiny":false,"working":false},{"id":22,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":20,"protected":false,"shiny":false,"working":false},{"id":23,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":21,"protected":false,"shiny":false,"working":false},{"id":24,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":22,"protected":false,"shiny":false,"working":false},{"id":25,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":23,"protected":false,"shiny":false,"working":false},{"id":26,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":24,"protected":false,"shiny":false,"working":false},{"id":27,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":25,"protected":false,"shiny":false,"working":false},{"id":28,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":26,"protected":false,"shiny":false,"working":false},{"id":29,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":27,"protected":false,"shiny":false,"working":false},{"id":30,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":28,"protected":false,"shiny":false,"working":false},{"id":31,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":29,"protected":false,"shiny":false,"working":false},{"id":32,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":0,"protected":false,"shiny":false,"working":false},{"id":33,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":1,"protected":false,"shiny":false,"working":false},{"id":34,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":2,"protected":false,"shiny":false,"working":false},{"id":37,"pokemonId":52,"capturedAt":"<date>","box":2,"slot":3,"protected":false,"shiny":false,"working":false},{"id":35,"pokemonId":133,"capturedAt":"<date>","box":2,"slot":4,"protected":false,"shiny":false,"working":false}],"boxSize":30}
            misty copies -> 200 {"copies":[{"id":6,"pokemonId":150,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false}],"boxSize":30}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `sorting needs a valid session and an existing Box`() = withApi {
        val ash = registerAndGetToken("ash")
        capture(ash, "25")
        capture(ash, "1")
        val exchanges = listOf(
            "sort without token" to client.post("/api/captures/copies/sort"),
            "sort with unknown token" to sortCopies("not-a-token", "{}"),
            "sort box 0" to sortCopies(ash, """{"box":0}"""),
            "sort a box that does not exist yet" to sortCopies(ash, """{"box":2}"""),
            "sort the empty first box of nobody" to sortCopies(registerAndGetToken("misty"), """{"box":1}"""),
            "copies" to copies(ash),
        )

        assertEquals("""
            sort without token -> 401 {"error":"login required"}
            sort with unknown token -> 401 {"error":"login required"}
            sort box 0 -> 400 {"error":"box must be at least 1"}
            sort a box that does not exist yet -> 400 {"error":"That Box does not exist yet"}
            sort the empty first box of nobody -> 200 {"copies":[],"boxSize":30}
            copies -> 200 {"copies":[{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":2,"pokemonId":1,"capturedAt":"<date>","box":1,"slot":1,"protected":false,"shiny":false,"working":false}],"boxSize":30}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `captures need a valid session`() = withApi {
        val exchanges = listOf(
            "list without token" to client.get("/api/captures"),
            "capture without token" to client.put("/api/captures/25"),
            "list with unknown token" to list("not-a-token"),
            "capture with unknown token" to capture("not-a-token", "25"),
        )

        assertEquals("""
            list without token -> 401 {"error":"login required"}
            capture without token -> 401 {"error":"login required"}
            list with unknown token -> 401 {"error":"login required"}
            capture with unknown token -> 401 {"error":"login required"}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `missing or invalid pokemon ids are rejected`() = withApi {
        val ash = registerAndGetToken("ash")
        val exchanges = listOf(
            "capture without id" to capture(ash, ""),
            "capture with empty id" to capture(ash, "/"),
            "capture 0" to capture(ash, "0"),
            "capture -3" to capture(ash, "-3"),
            "capture pikachu" to capture(ash, "pikachu"),
            "list" to list(ash),
        )

        assertEquals("""
            capture without id -> 400 {"error":"pokemonId is required and must be a positive integer"}
            capture with empty id -> 400 {"error":"pokemonId is required and must be a positive integer"}
            capture 0 -> 400 {"error":"pokemonId is required and must be a positive integer"}
            capture -3 -> 400 {"error":"pokemonId is required and must be a positive integer"}
            capture pikachu -> 400 {"error":"pokemonId is required and must be a positive integer"}
            list -> 200 {"captures":[]}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `what a visitor caught is imported in order, keeping legendaries unique`() = withApi {
        val ash = registerAndGetToken("ash")
        val exchanges = listOf(
            "capture 25" to capture(ash, "25"),
            "capture mewtwo" to capture(ash, "150"),
            "import" to importCopies(ash, """{"pokemonIds":[4,25,150,150,151]}"""),
            "list" to list(ash),
            "import keeping the protection of the second and the last" to
                importCopies(ash, """{"pokemonIds":[7,1,52],"protectedIndexes":[1,2]}"""),
            "copies" to copies(ash),
        )

        assertEquals("""
            capture 25 -> 201 {"pokemonId":25,"quantity":1,"earned":{"pokedollars":800,"shinyTokens":0,"firstCaptureBonus":500,"rarity":"common","arcade":false,"berryBonus":0},"wallet":{"pokedollars":800,"shinyTokens":0}}
            capture mewtwo -> 201 {"pokemonId":150,"quantity":1,"earned":{"pokedollars":3500,"shinyTokens":0,"firstCaptureBonus":500,"rarity":"legendary","arcade":false,"berryBonus":0},"wallet":{"pokedollars":4300,"shinyTokens":0}}
            import -> 200 {"copies":[{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":2,"pokemonId":150,"capturedAt":"<date>","box":1,"slot":1,"protected":false,"shiny":false,"working":false},{"id":3,"pokemonId":4,"capturedAt":"<date>","box":1,"slot":2,"protected":false,"shiny":false,"working":false},{"id":4,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":3,"protected":false,"shiny":false,"working":false},{"id":5,"pokemonId":151,"capturedAt":"<date>","box":1,"slot":4,"protected":false,"shiny":false,"working":false}],"boxSize":30}
            list -> 200 {"captures":[{"pokemonId":4,"quantity":1},{"pokemonId":25,"quantity":2},{"pokemonId":150,"quantity":1},{"pokemonId":151,"quantity":1}]}
            import keeping the protection of the second and the last -> 200 {"copies":[{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":2,"pokemonId":150,"capturedAt":"<date>","box":1,"slot":1,"protected":false,"shiny":false,"working":false},{"id":3,"pokemonId":4,"capturedAt":"<date>","box":1,"slot":2,"protected":false,"shiny":false,"working":false},{"id":4,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":3,"protected":false,"shiny":false,"working":false},{"id":5,"pokemonId":151,"capturedAt":"<date>","box":1,"slot":4,"protected":false,"shiny":false,"working":false},{"id":6,"pokemonId":7,"capturedAt":"<date>","box":1,"slot":5,"protected":false,"shiny":false,"working":false},{"id":7,"pokemonId":1,"capturedAt":"<date>","box":1,"slot":6,"protected":true,"shiny":false,"working":false},{"id":8,"pokemonId":52,"capturedAt":"<date>","box":1,"slot":7,"protected":true,"shiny":false,"working":false}],"boxSize":30}
            copies -> 200 {"copies":[{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":2,"pokemonId":150,"capturedAt":"<date>","box":1,"slot":1,"protected":false,"shiny":false,"working":false},{"id":3,"pokemonId":4,"capturedAt":"<date>","box":1,"slot":2,"protected":false,"shiny":false,"working":false},{"id":4,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":3,"protected":false,"shiny":false,"working":false},{"id":5,"pokemonId":151,"capturedAt":"<date>","box":1,"slot":4,"protected":false,"shiny":false,"working":false},{"id":6,"pokemonId":7,"capturedAt":"<date>","box":1,"slot":5,"protected":false,"shiny":false,"working":false},{"id":7,"pokemonId":1,"capturedAt":"<date>","box":1,"slot":6,"protected":true,"shiny":false,"working":false},{"id":8,"pokemonId":52,"capturedAt":"<date>","box":1,"slot":7,"protected":true,"shiny":false,"working":false}],"boxSize":30}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `an import needs a valid session and valid ids`() = withApi {
        val ash = registerAndGetToken("ash")
        val tooMany = (1..3001).joinToString(",", "[", "]") { "1" }
        val exchanges = listOf(
            "without a session" to postJson("/api/captures/import", """{"pokemonIds":[1]}"""),
            "id 0" to importCopies(ash, """{"pokemonIds":[0]}"""),
            "id too high" to importCopies(ash, """{"pokemonIds":[1026]}"""),
            "too many" to importCopies(ash, """{"pokemonIds":$tooMany}"""),
            "nothing to import" to importCopies(ash, """{"pokemonIds":[]}"""),
            "protected index outside the list" to importCopies(ash, """{"pokemonIds":[1],"protectedIndexes":[1]}"""),
            "negative protected index" to importCopies(ash, """{"pokemonIds":[1],"protectedIndexes":[-1]}"""),
            "shiny index outside the list" to importCopies(ash, """{"pokemonIds":[1],"shinyIndexes":[1]}"""),
            "shiny imported" to importCopies(ash, """{"pokemonIds":[4,7],"shinyIndexes":[1]}"""),
            "list" to list(ash),
        )

        assertEquals("""
            without a session -> 401 {"error":"login required"}
            id 0 -> 400 {"error":"pokemonIds must be at most 3000 numbers between 1 and 1025"}
            id too high -> 400 {"error":"pokemonIds must be at most 3000 numbers between 1 and 1025"}
            too many -> 400 {"error":"pokemonIds must be at most 3000 numbers between 1 and 1025"}
            nothing to import -> 200 {"copies":[],"boxSize":30}
            protected index outside the list -> 400 {"error":"protectedIndexes must be positions of pokemonIds"}
            negative protected index -> 400 {"error":"protectedIndexes must be positions of pokemonIds"}
            shiny index outside the list -> 400 {"error":"shinyIndexes must be positions of pokemonIds"}
            shiny imported -> 200 {"copies":[{"id":1,"pokemonId":4,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":2,"pokemonId":7,"capturedAt":"<date>","box":1,"slot":1,"protected":false,"shiny":true,"working":false}],"boxSize":30}
            list -> 200 {"captures":[{"pokemonId":4,"quantity":1},{"pokemonId":7,"quantity":1}]}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `a protected copy cannot be released until the protection is taken off`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        listOf("25", "25", "1").forEach { capture(ash, it) }
        capture(misty, "4")
        val exchanges = listOf(
            "protect copy 2" to protect(ash, "2", true),
            "protect copy 3" to protect(ash, "3", true),
            "release the protected copy 2" to releaseCopy(ash, "2"),
            "release 25 releases the unprotected copy 1" to release(ash, "25"),
            "release 25 with only a protected copy left" to release(ash, "25"),
            "release copies 2 and 3 together" to releaseMany(ash, """{"copyIds":[2,3]}"""),
            "unprotect copy 2" to protect(ash, "2", false),
            "release the unprotected copy 2" to releaseCopy(ash, "2"),
            "protect a copy of misty" to protect(ash, "4", true),
            "protect without token" to client.put("/api/captures/copies/3/protected"),
            "protect copy 0" to protect(ash, "0", true),
            "copies" to copies(ash),
            "misty copies" to copies(misty),
        )

        assertEquals("""
            protect copy 2 -> 200 {"copies":[{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":2,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":1,"protected":true,"shiny":false,"working":false},{"id":3,"pokemonId":1,"capturedAt":"<date>","box":1,"slot":2,"protected":false,"shiny":false,"working":false}],"boxSize":30}
            protect copy 3 -> 200 {"copies":[{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":2,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":1,"protected":true,"shiny":false,"working":false},{"id":3,"pokemonId":1,"capturedAt":"<date>","box":1,"slot":2,"protected":true,"shiny":false,"working":false}],"boxSize":30}
            release the protected copy 2 -> 409 {"error":"A protected copy cannot be released"}
            release 25 releases the unprotected copy 1 -> 200 {"pokemonId":25,"quantity":1}
            release 25 with only a protected copy left -> 409 {"error":"A protected copy cannot be released"}
            release copies 2 and 3 together -> 409 {"error":"A protected copy cannot be released"}
            unprotect copy 2 -> 200 {"copies":[{"id":2,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":1,"protected":false,"shiny":false,"working":false},{"id":3,"pokemonId":1,"capturedAt":"<date>","box":1,"slot":2,"protected":true,"shiny":false,"working":false}],"boxSize":30}
            release the unprotected copy 2 -> 200 {"pokemonId":25,"quantity":0}
            protect a copy of misty -> 404 {"error":"That copy does not exist"}
            protect without token -> 401 {"error":"login required"}
            protect copy 0 -> 400 {"error":"copyId must be a positive integer"}
            copies -> 200 {"copies":[{"id":3,"pokemonId":1,"capturedAt":"<date>","box":1,"slot":2,"protected":true,"shiny":false,"working":false}],"boxSize":30}
            misty copies -> 200 {"copies":[{"id":4,"pokemonId":4,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false}],"boxSize":30}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `several copies are released together, or none of them`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        listOf("25", "7", "1", "4").forEach { capture(ash, it) }
        capture(misty, "150")
        val exchanges = listOf(
            "release without token" to client.post("/api/captures/copies/release"),
            "release no copies" to releaseMany(ash, """{"copyIds":[]}"""),
            "release copy 0" to releaseMany(ash, """{"copyIds":[1,0]}"""),
            "release a copy of misty with one of ash" to releaseMany(ash, """{"copyIds":[1,5]}"""),
            "release copies 1 and 3, one of them twice" to releaseMany(ash, """{"copyIds":[1,3,3]}"""),
            "list" to list(ash),
            "misty copies" to copies(misty),
        )

        assertEquals("""
            release without token -> 401 {"error":"login required"}
            release no copies -> 400 {"error":"copyIds must be from 1 to 3000 positive integers"}
            release copy 0 -> 400 {"error":"copyIds must be from 1 to 3000 positive integers"}
            release a copy of misty with one of ash -> 404 {"error":"That copy does not exist"}
            release copies 1 and 3, one of them twice -> 200 {"copies":[{"id":2,"pokemonId":7,"capturedAt":"<date>","box":1,"slot":1,"protected":false,"shiny":false,"working":false},{"id":4,"pokemonId":4,"capturedAt":"<date>","box":1,"slot":3,"protected":false,"shiny":false,"working":false}],"boxSize":30}
            list -> 200 {"captures":[{"pokemonId":4,"quantity":1},{"pokemonId":7,"quantity":1}]}
            misty copies -> 200 {"copies":[{"id":5,"pokemonId":150,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false}],"boxSize":30}
        """.trimIndent(), describe(exchanges))
    }

    @Test
    fun `several copies move together to the free slots of a Box`() = withApi {
        val ash = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        repeat(BOX_SIZE) { capture(ash, "25") }
        listOf("7", "1", "4").forEach { capture(ash, it) }
        capture(misty, "150")
        val exchanges = listOf(
            "move without token" to client.post("/api/captures/copies/move"),
            "move no copies" to moveMany(ash, """{"copyIds":[],"box":2,"slot":0}"""),
            "move to Box 0" to moveMany(ash, """{"copyIds":[1],"box":0,"slot":0}"""),
            "move to slot 30" to moveMany(ash, """{"copyIds":[1],"box":2,"slot":30}"""),
            "move a copy of misty" to moveMany(ash, """{"copyIds":[1,34],"box":2,"slot":0}"""),
            "move to a Box that does not exist yet" to moveMany(ash, """{"copyIds":[1],"box":3,"slot":0}"""),
            "move two copies of the second Box to the full first one" to
                moveMany(ash, """{"copyIds":[31,32],"box":1,"slot":0}"""),
            "move copies 1, 2 and 3 from slot 28 of the second Box" to
                moveMany(ash, """{"copyIds":[1,2,3],"box":2,"slot":28}"""),
            "copies" to copies(ash),
            "move copies 31 and 1 to the first Box from slot 0" to
                moveMany(ash, """{"copyIds":[31,1],"box":1,"slot":0}"""),
            "copies" to copies(ash),
        )

        assertEquals("""
            move without token -> 401 {"error":"login required"}
            move no copies -> 400 {"error":"copyIds must be from 1 to 3000 positive integers"}
            move to Box 0 -> 400 {"error":"box must be at least 1 and slot between 0 and 29"}
            move to slot 30 -> 400 {"error":"box must be at least 1 and slot between 0 and 29"}
            move a copy of misty -> 404 {"error":"That copy does not exist"}
            move to a Box that does not exist yet -> 400 {"error":"That Box does not exist yet"}
            move two copies of the second Box to the full first one -> 409 {"error":"Those copies do not fit in that Box"}
            move copies 1, 2 and 3 from slot 28 of the second Box -> 200 {"copies":[{"id":4,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":3,"protected":false,"shiny":false,"working":false},{"id":5,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":4,"protected":false,"shiny":false,"working":false},{"id":6,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":5,"protected":false,"shiny":false,"working":false},{"id":7,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":6,"protected":false,"shiny":false,"working":false},{"id":8,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":7,"protected":false,"shiny":false,"working":false},{"id":9,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":8,"protected":false,"shiny":false,"working":false},{"id":10,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":9,"protected":false,"shiny":false,"working":false},{"id":11,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":10,"protected":false,"shiny":false,"working":false},{"id":12,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":11,"protected":false,"shiny":false,"working":false},{"id":13,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":12,"protected":false,"shiny":false,"working":false},{"id":14,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":13,"protected":false,"shiny":false,"working":false},{"id":15,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":14,"protected":false,"shiny":false,"working":false},{"id":16,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":15,"protected":false,"shiny":false,"working":false},{"id":17,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":16,"protected":false,"shiny":false,"working":false},{"id":18,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":17,"protected":false,"shiny":false,"working":false},{"id":19,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":18,"protected":false,"shiny":false,"working":false},{"id":20,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":19,"protected":false,"shiny":false,"working":false},{"id":21,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":20,"protected":false,"shiny":false,"working":false},{"id":22,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":21,"protected":false,"shiny":false,"working":false},{"id":23,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":22,"protected":false,"shiny":false,"working":false},{"id":24,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":23,"protected":false,"shiny":false,"working":false},{"id":25,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":24,"protected":false,"shiny":false,"working":false},{"id":26,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":25,"protected":false,"shiny":false,"working":false},{"id":27,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":26,"protected":false,"shiny":false,"working":false},{"id":28,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":27,"protected":false,"shiny":false,"working":false},{"id":29,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":28,"protected":false,"shiny":false,"working":false},{"id":30,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":29,"protected":false,"shiny":false,"working":false},{"id":31,"pokemonId":7,"capturedAt":"<date>","box":2,"slot":0,"protected":false,"shiny":false,"working":false},{"id":32,"pokemonId":1,"capturedAt":"<date>","box":2,"slot":1,"protected":false,"shiny":false,"working":false},{"id":33,"pokemonId":4,"capturedAt":"<date>","box":2,"slot":2,"protected":false,"shiny":false,"working":false},{"id":3,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":3,"protected":false,"shiny":false,"working":false},{"id":1,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":28,"protected":false,"shiny":false,"working":false},{"id":2,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":29,"protected":false,"shiny":false,"working":false}],"boxSize":30}
            copies -> 200 {"copies":[{"id":4,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":3,"protected":false,"shiny":false,"working":false},{"id":5,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":4,"protected":false,"shiny":false,"working":false},{"id":6,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":5,"protected":false,"shiny":false,"working":false},{"id":7,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":6,"protected":false,"shiny":false,"working":false},{"id":8,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":7,"protected":false,"shiny":false,"working":false},{"id":9,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":8,"protected":false,"shiny":false,"working":false},{"id":10,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":9,"protected":false,"shiny":false,"working":false},{"id":11,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":10,"protected":false,"shiny":false,"working":false},{"id":12,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":11,"protected":false,"shiny":false,"working":false},{"id":13,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":12,"protected":false,"shiny":false,"working":false},{"id":14,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":13,"protected":false,"shiny":false,"working":false},{"id":15,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":14,"protected":false,"shiny":false,"working":false},{"id":16,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":15,"protected":false,"shiny":false,"working":false},{"id":17,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":16,"protected":false,"shiny":false,"working":false},{"id":18,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":17,"protected":false,"shiny":false,"working":false},{"id":19,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":18,"protected":false,"shiny":false,"working":false},{"id":20,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":19,"protected":false,"shiny":false,"working":false},{"id":21,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":20,"protected":false,"shiny":false,"working":false},{"id":22,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":21,"protected":false,"shiny":false,"working":false},{"id":23,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":22,"protected":false,"shiny":false,"working":false},{"id":24,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":23,"protected":false,"shiny":false,"working":false},{"id":25,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":24,"protected":false,"shiny":false,"working":false},{"id":26,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":25,"protected":false,"shiny":false,"working":false},{"id":27,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":26,"protected":false,"shiny":false,"working":false},{"id":28,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":27,"protected":false,"shiny":false,"working":false},{"id":29,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":28,"protected":false,"shiny":false,"working":false},{"id":30,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":29,"protected":false,"shiny":false,"working":false},{"id":31,"pokemonId":7,"capturedAt":"<date>","box":2,"slot":0,"protected":false,"shiny":false,"working":false},{"id":32,"pokemonId":1,"capturedAt":"<date>","box":2,"slot":1,"protected":false,"shiny":false,"working":false},{"id":33,"pokemonId":4,"capturedAt":"<date>","box":2,"slot":2,"protected":false,"shiny":false,"working":false},{"id":3,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":3,"protected":false,"shiny":false,"working":false},{"id":1,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":28,"protected":false,"shiny":false,"working":false},{"id":2,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":29,"protected":false,"shiny":false,"working":false}],"boxSize":30}
            move copies 31 and 1 to the first Box from slot 0 -> 200 {"copies":[{"id":31,"pokemonId":7,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":1,"protected":false,"shiny":false,"working":false},{"id":4,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":3,"protected":false,"shiny":false,"working":false},{"id":5,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":4,"protected":false,"shiny":false,"working":false},{"id":6,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":5,"protected":false,"shiny":false,"working":false},{"id":7,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":6,"protected":false,"shiny":false,"working":false},{"id":8,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":7,"protected":false,"shiny":false,"working":false},{"id":9,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":8,"protected":false,"shiny":false,"working":false},{"id":10,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":9,"protected":false,"shiny":false,"working":false},{"id":11,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":10,"protected":false,"shiny":false,"working":false},{"id":12,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":11,"protected":false,"shiny":false,"working":false},{"id":13,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":12,"protected":false,"shiny":false,"working":false},{"id":14,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":13,"protected":false,"shiny":false,"working":false},{"id":15,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":14,"protected":false,"shiny":false,"working":false},{"id":16,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":15,"protected":false,"shiny":false,"working":false},{"id":17,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":16,"protected":false,"shiny":false,"working":false},{"id":18,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":17,"protected":false,"shiny":false,"working":false},{"id":19,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":18,"protected":false,"shiny":false,"working":false},{"id":20,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":19,"protected":false,"shiny":false,"working":false},{"id":21,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":20,"protected":false,"shiny":false,"working":false},{"id":22,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":21,"protected":false,"shiny":false,"working":false},{"id":23,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":22,"protected":false,"shiny":false,"working":false},{"id":24,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":23,"protected":false,"shiny":false,"working":false},{"id":25,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":24,"protected":false,"shiny":false,"working":false},{"id":26,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":25,"protected":false,"shiny":false,"working":false},{"id":27,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":26,"protected":false,"shiny":false,"working":false},{"id":28,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":27,"protected":false,"shiny":false,"working":false},{"id":29,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":28,"protected":false,"shiny":false,"working":false},{"id":30,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":29,"protected":false,"shiny":false,"working":false},{"id":32,"pokemonId":1,"capturedAt":"<date>","box":2,"slot":1,"protected":false,"shiny":false,"working":false},{"id":33,"pokemonId":4,"capturedAt":"<date>","box":2,"slot":2,"protected":false,"shiny":false,"working":false},{"id":3,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":3,"protected":false,"shiny":false,"working":false},{"id":2,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":29,"protected":false,"shiny":false,"working":false}],"boxSize":30}
            copies -> 200 {"copies":[{"id":31,"pokemonId":7,"capturedAt":"<date>","box":1,"slot":0,"protected":false,"shiny":false,"working":false},{"id":1,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":1,"protected":false,"shiny":false,"working":false},{"id":4,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":3,"protected":false,"shiny":false,"working":false},{"id":5,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":4,"protected":false,"shiny":false,"working":false},{"id":6,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":5,"protected":false,"shiny":false,"working":false},{"id":7,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":6,"protected":false,"shiny":false,"working":false},{"id":8,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":7,"protected":false,"shiny":false,"working":false},{"id":9,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":8,"protected":false,"shiny":false,"working":false},{"id":10,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":9,"protected":false,"shiny":false,"working":false},{"id":11,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":10,"protected":false,"shiny":false,"working":false},{"id":12,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":11,"protected":false,"shiny":false,"working":false},{"id":13,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":12,"protected":false,"shiny":false,"working":false},{"id":14,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":13,"protected":false,"shiny":false,"working":false},{"id":15,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":14,"protected":false,"shiny":false,"working":false},{"id":16,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":15,"protected":false,"shiny":false,"working":false},{"id":17,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":16,"protected":false,"shiny":false,"working":false},{"id":18,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":17,"protected":false,"shiny":false,"working":false},{"id":19,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":18,"protected":false,"shiny":false,"working":false},{"id":20,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":19,"protected":false,"shiny":false,"working":false},{"id":21,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":20,"protected":false,"shiny":false,"working":false},{"id":22,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":21,"protected":false,"shiny":false,"working":false},{"id":23,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":22,"protected":false,"shiny":false,"working":false},{"id":24,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":23,"protected":false,"shiny":false,"working":false},{"id":25,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":24,"protected":false,"shiny":false,"working":false},{"id":26,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":25,"protected":false,"shiny":false,"working":false},{"id":27,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":26,"protected":false,"shiny":false,"working":false},{"id":28,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":27,"protected":false,"shiny":false,"working":false},{"id":29,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":28,"protected":false,"shiny":false,"working":false},{"id":30,"pokemonId":25,"capturedAt":"<date>","box":1,"slot":29,"protected":false,"shiny":false,"working":false},{"id":32,"pokemonId":1,"capturedAt":"<date>","box":2,"slot":1,"protected":false,"shiny":false,"working":false},{"id":33,"pokemonId":4,"capturedAt":"<date>","box":2,"slot":2,"protected":false,"shiny":false,"working":false},{"id":3,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":3,"protected":false,"shiny":false,"working":false},{"id":2,"pokemonId":25,"capturedAt":"<date>","box":2,"slot":29,"protected":false,"shiny":false,"working":false}],"boxSize":30}
        """.trimIndent(), describe(exchanges))
    }

    private suspend fun ApplicationTestBuilder.protect(token: String, id: String, protect: Boolean) =
        client.put("/api/captures/copies/$id/protected") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"protected":$protect}""")
        }

    private suspend fun ApplicationTestBuilder.releaseMany(token: String, body: String) =
        postJson("/api/captures/copies/release", body, token)

    private suspend fun ApplicationTestBuilder.moveMany(token: String, body: String) =
        postJson("/api/captures/copies/move", body, token)

    private suspend fun ApplicationTestBuilder.importCopies(token: String, body: String) =
        postJson("/api/captures/import", body, token)

    private suspend fun ApplicationTestBuilder.list(token: String) =
        client.get("/api/captures") { bearerAuth(token) }

    /** [id] is appended as is, so "" and "/" test a missing id. */
    private suspend fun ApplicationTestBuilder.capture(token: String, id: String) =
        client.put("/api/captures" + (if (id.isEmpty() || id == "/") id else "/$id")) { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.release(token: String, id: String) =
        client.delete("/api/captures" + (if (id.isEmpty()) id else "/$id")) { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.copies(token: String) =
        client.get("/api/captures/copies") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.releaseCopy(token: String, id: String) =
        client.delete("/api/captures/copies/$id") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.moveCopy(token: String, id: String, body: String) =
        client.put("/api/captures/copies/$id/position") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(body)
        }

    private suspend fun ApplicationTestBuilder.sortCopies(token: String, body: String) =
        client.post("/api/captures/copies/sort") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(body)
        }

    private suspend fun describe(exchanges: List<Pair<String, HttpResponse>>) =
        exchanges.map { (name, response) -> "$name -> ${response.describe()}" }.joinToString("\n")
}
