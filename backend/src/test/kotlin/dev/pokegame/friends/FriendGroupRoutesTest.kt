package dev.pokegame.friends

import dev.pokegame.support.TestClock
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.string
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.prepareGet
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsChannel
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.utils.io.readUTF8Line
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.time.Duration.Companion.seconds

class FriendGroupRoutesTest {
    private val clock = TestClock()

    @Test
    fun `every group route needs a session`() = withApi(clock) {
        assertEquals(HttpStatusCode.Unauthorized, postJson("/api/friends/groups", """{"name":"Rivals"}""").status)
        assertEquals(HttpStatusCode.Unauthorized, client.patch("/api/friends/groups/1").status)
        assertEquals(HttpStatusCode.Unauthorized, client.delete("/api/friends/groups/1").status)
        assertEquals(HttpStatusCode.Unauthorized, client.put("/api/friends/2/group").status)
    }

    @Test
    fun `groups are made, renamed and listed in the order they were made`() = withApi(clock) {
        val ash = registerAndGetToken("ash")
        assertEquals(emptyList(), groups(ash))

        val made = create(ash, "  Rivals ")
        assertEquals(HttpStatusCode.Created, made.status)
        val rivals = made.jsonObject()
        assertEquals("Rivals", rivals.string("name"))
        create(ash, "Favourites")
        assertEquals(listOf("Rivals", "Favourites"), groups(ash))

        val renamed = rename(ash, rivals.long("id"), " Zubat fans ")
        assertEquals(HttpStatusCode.OK, renamed.status)
        assertEquals("""{"id":${rivals.long("id")},"name":"Zubat fans"}""", renamed.bodyAsText())
        assertEquals(listOf("Zubat fans", "Favourites"), groups(ash))
        // Only the case of its own name
        assertEquals(HttpStatusCode.OK, rename(ash, rivals.long("id"), "ZUBAT FANS").status)
    }

    @Test
    fun `a name cannot be empty, too long nor taken`() = withApi(clock) {
        val ash = registerAndGetToken("ash")
        val id = create(ash, "Rivals").jsonObject().long("id")
        create(ash, "Favourites")
        val twenty = "ñ".repeat(20)

        val wrong = mapOf(
            "   " to (HttpStatusCode.BadRequest to "GROUP_NAME_EMPTY"),
            twenty + "o" to (HttpStatusCode.BadRequest to "GROUP_NAME_TOO_LONG"),
            "a\\u0000b" to (HttpStatusCode.BadRequest to "GROUP_NAME_INVALID"),
            "favourites" to (HttpStatusCode.Conflict to "GROUP_NAME_TAKEN"),
            " GENERAL " to (HttpStatusCode.Conflict to "GROUP_NAME_TAKEN"),
        )
        for ((name, expected) in wrong) {
            for (answer in listOf(create(ash, name), rename(ash, id, name))) {
                assertEquals(expected, answer.status to answer.jsonObject().string("code"), name)
            }
        }
        assertEquals(HttpStatusCode.BadRequest, postJson("/api/friends/groups", "{}", ash).status)
        assertEquals(listOf("Rivals", "Favourites"), groups(ash))

        assertEquals(HttpStatusCode.Created, create(ash, twenty).status)
    }

    @Test
    fun `there is room for ten groups, also when they are made at once`() = withApi(clock) {
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("brock")

        val statuses = coroutineScope {
            (1..12).map { async { create(ash, "Group $it").status } }.awaitAll()
        }

        assertEquals(10, statuses.count { it == HttpStatusCode.Created })
        assertEquals(2, statuses.count { it == HttpStatusCode.Conflict })
        assertEquals("GROUP_LIMIT", create(ash, "Another").jsonObject().string("code"))
        assertEquals(10, groups(ash).size)
        // The groups of someone else do not count
        assertEquals(HttpStatusCode.Created, create(brock, "Group 1").status)
    }

    @Test
    fun `a friend is in one group, which only its owner sees`() = withApi(clock) {
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("brock")
        befriend(ash, brock, "brock")
        val rivals = create(ash, "Rivals").jsonObject().long("id")
        val favourites = create(ash, "Favourites").jsonObject().long("id")
        assertEquals(mapOf("brock" to null), groupOfFriends(ash))

        assertEquals(HttpStatusCode.NoContent, move(ash, 2, rivals).status)
        assertEquals(mapOf<String, Long?>("brock" to rivals), groupOfFriends(ash))
        assertEquals(HttpStatusCode.NoContent, move(ash, 2, favourites).status)
        assertEquals(mapOf<String, Long?>("brock" to favourites), groupOfFriends(ash))

        assertEquals(mapOf("ash" to null), groupOfFriends(brock))
        assertEquals(emptyList(), groups(brock))

        assertEquals(HttpStatusCode.NoContent, move(ash, 2, null).status)
        assertEquals(mapOf("brock" to null), groupOfFriends(ash))
    }

    @Test
    fun `only a friend can be moved, and only to a group of one's own`() = withApi(clock) {
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("brock")
        registerAndGetToken("misty")
        befriend(ash, brock, "brock")
        val mine = create(ash, "Rivals").jsonObject().long("id")
        val theirs = create(brock, "Rivals").jsonObject().long("id")

        for (friendId in listOf("1", "3", "99", "nope")) {
            val answer = put(ash, "/api/friends/$friendId/group", """{"groupId":$mine}""")
            assertEquals(HttpStatusCode.NotFound, answer.status, friendId)
            assertEquals("""{"error":"friend not found"}""", answer.bodyAsText())
        }
        for (groupId in listOf(theirs, 999)) {
            val answer = move(ash, 2, groupId)
            assertEquals(HttpStatusCode.NotFound, answer.status)
            assertEquals("GROUP_NOT_FOUND", answer.jsonObject().string("code"))
        }
        assertEquals(HttpStatusCode.BadRequest, put(ash, "/api/friends/2/group", "{}").status)
        assertEquals(mapOf("brock" to null), groupOfFriends(ash))

        assertEquals("GROUP_NOT_FOUND", rename(ash, theirs, "Mine").jsonObject().string("code"))
        assertEquals(HttpStatusCode.NotFound, delete(ash, "/api/friends/groups/$theirs").status)
        assertEquals(HttpStatusCode.NotFound, delete(ash, "/api/friends/groups/nope").status)
        assertEquals(listOf("Rivals"), groups(brock))
    }

    @Test
    fun `deleting a group leaves its friends in General, still friends`() = withApi(clock) {
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("brock")
        befriend(ash, brock, "brock")
        val rivals = create(ash, "Rivals").jsonObject().long("id")
        move(ash, 2, rivals)

        assertEquals(HttpStatusCode.NoContent, delete(ash, "/api/friends/groups/$rivals").status)

        assertEquals(emptyList(), groups(ash))
        assertEquals(mapOf("brock" to null), groupOfFriends(ash))
        assertEquals(HttpStatusCode.NotFound, delete(ash, "/api/friends/groups/$rivals").status)
    }

    @Test
    fun `a friendship that starts again starts in General`() = withApi(clock) {
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("brock")
        befriend(ash, brock, "brock")
        move(ash, 2, create(ash, "Rivals").jsonObject().long("id"))

        delete(ash, "/api/friends/2")
        befriend(ash, brock, "brock")

        assertEquals(mapOf("brock" to null), groupOfFriends(ash))
        assertEquals(listOf("Rivals"), groups(ash))
    }

    @Test
    fun `the other browsers of the same user hear about every change`() = withApi(clock) {
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("brock")
        befriend(ash, brock, "brock")

        client.prepareGet("/api/notices/stream") { bearerAuth(ash) }.execute { response ->
            val body = response.bodyAsChannel()
            suspend fun heard() = List(3) { body.readUTF8Line() }.first()
            withTimeout(20.seconds) {
                repeat(2) { body.readUTF8Line() }

                val id = create(ash, "Rivals").jsonObject().long("id")
                assertEquals("event: friends", heard())
                rename(ash, id, "Favourites")
                assertEquals("event: friends", heard())
                move(ash, 2, id)
                assertEquals("event: friends", heard())
                delete(ash, "/api/friends/groups/$id")
                assertEquals("event: friends", heard())
                client.post("/api/auth/logout") { bearerAuth(ash) }
            }
        }
    }

    private suspend fun ApplicationTestBuilder.create(token: String, name: String) =
        postJson("/api/friends/groups", """{"name":"$name"}""", token)

    private suspend fun ApplicationTestBuilder.rename(token: String, id: Long, name: String): HttpResponse =
        client.patch("/api/friends/groups/$id") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"name":"$name"}""")
        }

    private suspend fun ApplicationTestBuilder.put(token: String, path: String, body: String): HttpResponse =
        client.put(path) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(body)
        }

    private suspend fun ApplicationTestBuilder.move(token: String, friendId: Long, groupId: Long?) =
        put(token, "/api/friends/$friendId/group", """{"groupId":$groupId}""")

    private suspend fun ApplicationTestBuilder.delete(token: String, path: String): HttpResponse =
        client.delete(path) { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.list(token: String): JsonObject =
        client.get("/api/friends") { bearerAuth(token) }.jsonObject()

    private suspend fun ApplicationTestBuilder.groups(token: String): List<String> =
        list(token).getValue("groups").jsonArray.map { it.jsonObject.string("name") }

    private suspend fun ApplicationTestBuilder.groupOfFriends(token: String): Map<String, Long?> =
        list(token).getValue("friends").jsonArray.map { it.jsonObject }
            .associate { it.string("username") to it.getValue("groupId").jsonPrimitive.longOrNull }

    /** [from] asks [username], whose session is [to], and they ask back. */
    private suspend fun ApplicationTestBuilder.befriend(from: String, to: String, username: String) {
        postJson("/api/friends/requests", """{"username":"$username"}""", from)
        assertEquals(HttpStatusCode.Created, postJson("/api/friends/requests", """{"username":"ash"}""", to).status)
    }
}
