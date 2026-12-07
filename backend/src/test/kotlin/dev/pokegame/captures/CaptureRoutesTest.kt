package dev.pokegame.captures

import dev.pokegame.support.assertMatchesSnapshot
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

        assertMatchesSnapshot("captures-save-and-list", describe(exchanges))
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

        assertMatchesSnapshot("captures-several-copies", describe(exchanges))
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

        assertMatchesSnapshot("captures-legendaries-unique", describe(exchanges))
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

        assertMatchesSnapshot("captures-per-user", describe(exchanges))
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

        assertMatchesSnapshot("captures-release", describe(exchanges))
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

        assertMatchesSnapshot("captures-release-rejected", describe(exchanges))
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

        assertMatchesSnapshot("captures-boxes-fill-up", describe(exchanges))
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

        assertMatchesSnapshot("captures-release-copy", describe(exchanges))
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

        assertMatchesSnapshot("captures-copies-rejected", describe(exchanges))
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

        assertMatchesSnapshot("captures-move-copy", describe(exchanges))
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

        assertMatchesSnapshot("captures-move-copy-rejected", describe(exchanges))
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

        assertMatchesSnapshot("captures-sort-copies", describe(exchanges))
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

        assertMatchesSnapshot("captures-sort-copies-rejected", describe(exchanges))
    }

    @Test
    fun `captures need a valid session`() = withApi {
        val exchanges = listOf(
            "list without token" to client.get("/api/captures"),
            "capture without token" to client.put("/api/captures/25"),
            "list with unknown token" to list("not-a-token"),
            "capture with unknown token" to capture("not-a-token", "25"),
        )

        assertMatchesSnapshot("captures-without-session", describe(exchanges))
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

        assertMatchesSnapshot("captures-invalid-id", describe(exchanges))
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

        assertMatchesSnapshot("captures-import", describe(exchanges))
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
            "list" to list(ash),
        )

        assertMatchesSnapshot("captures-import-invalid", describe(exchanges))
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

        assertMatchesSnapshot("captures-protect-copy", describe(exchanges))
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

        assertMatchesSnapshot("captures-release-many", describe(exchanges))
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

        assertMatchesSnapshot("captures-move-many", describe(exchanges))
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
