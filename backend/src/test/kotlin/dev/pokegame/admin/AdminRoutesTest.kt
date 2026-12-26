package dev.pokegame.admin

import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.TestClock
import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.valueOf
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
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

class AdminRoutesTest {
    private val clock = TestClock()

    @Test
    fun `only a confirmed admin gets past the admin routes`() = withApi(clock) { dataSource ->
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("brock")
        val misty = registerAndGetToken("misty")
        promoteLocalAdmins(dataSource, "ash")
        val brockId = idOf(brock)
        changeRoleDirectly(dataSource, "misty", "TESTER")

        val callers = listOf("no session" to null, "USER" to brock, "TESTER" to misty, "ADMIN unconfirmed" to ash)
        val lines = callers.flatMap { (who, token) -> everyRoute(token, brockId).map { "$who: $it" } }.toMutableList()

        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", ash)
        lines += everyRoute(ash, brockId).map { "ADMIN confirmed: $it" }
        clock.advance(Duration.ofMinutes(15))
        lines += everyRoute(ash, brockId).map { "ADMIN 15 minutes later: $it" }

        assertEquals("""
            no session: GET /users 401 {"error":"login required"}
            no session: PUT /users/{id}/role 401 {"error":"login required"}
            no session: GET /confirm 401 {"error":"login required"}
            no session: POST /confirm 401 {"error":"login required"}
            USER: GET /users 403 {"error":"admin role required"}
            USER: PUT /users/{id}/role 403 {"error":"admin role required"}
            USER: GET /confirm 403 {"error":"admin role required"}
            USER: POST /confirm 403 {"error":"admin role required"}
            TESTER: GET /users 403 {"error":"admin role required"}
            TESTER: PUT /users/{id}/role 403 {"error":"admin role required"}
            TESTER: GET /confirm 403 {"error":"admin role required"}
            TESTER: POST /confirm 403 {"error":"admin role required"}
            ADMIN unconfirmed: GET /users 428 {"error":"confirm your password first"}
            ADMIN unconfirmed: PUT /users/{id}/role 428 {"error":"confirm your password first"}
            ADMIN unconfirmed: GET /confirm 200 {"expiresAt":null}
            ADMIN unconfirmed: POST /confirm 200 {"expiresAt":"2026-12-07T10:15:00Z"}
            ADMIN confirmed: GET /users 200 {"users":[{"id":1,"username":"ash","role":"ADMIN"}],"total":3}
            ADMIN confirmed: PUT /users/{id}/role 204
            ADMIN confirmed: GET /confirm 200 {"expiresAt":"2026-12-07T10:15:00Z"}
            ADMIN confirmed: POST /confirm 200 {"expiresAt":"2026-12-07T10:15:00Z"}
            ADMIN 15 minutes later: GET /users 428 {"error":"confirm your password first"}
            ADMIN 15 minutes later: PUT /users/{id}/role 428 {"error":"confirm your password first"}
            ADMIN 15 minutes later: GET /confirm 200 {"expiresAt":null}
            ADMIN 15 minutes later: POST /confirm 200 {"expiresAt":"2026-12-07T10:30:00Z"}
        """.trimIndent(), lines.joinToString("\n"))
    }

    @Test
    fun `the password confirms only the session it was typed in, for 15 minutes`() = withApi(clock) { dataSource ->
        val ash = registerAndGetToken("ash")
        promoteLocalAdmins(dataSource, "ash")
        val otherDevice = valueOf(
            "token",
            postJson("/api/auth/login", """{"username":"ash","password":"$TEST_PASSWORD"}""").bodyAsText(),
        )

        val exchanges = mutableListOf(
            "not confirmed" to status(ash),
            "wrong password" to confirm(ash, "Wrong-1234"),
            "right password" to confirm(ash, TEST_PASSWORD),
            "confirmed" to status(ash),
            "users list" to users(ash, ""),
            "other device" to status(otherDevice),
            "other device users list" to users(otherDevice, ""),
            "still logged in" to client.get("/api/auth/me") { bearerAuth(ash) }.describe(),
        )
        clock.advance(Duration.ofMinutes(14))
        exchanges += "14 minutes later" to users(ash, "")
        clock.advance(Duration.ofMinutes(1))
        exchanges += "15 minutes later" to status(ash)
        exchanges += "15 minutes later users list" to users(ash, "")

        assertEquals("""
            not confirmed -> 200 {"expiresAt":null}
            wrong password -> 400 {"error":"wrong password"}
            right password -> 200 {"expiresAt":"2026-12-07T10:15:00Z"}
            confirmed -> 200 {"expiresAt":"2026-12-07T10:15:00Z"}
            users list -> 200 {"users":[{"id":1,"username":"ash","role":"ADMIN"}],"total":1}
            other device -> 200 {"expiresAt":null}
            other device users list -> 428 {"error":"confirm your password first"}
            still logged in -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"ADMIN","alwaysShiny":false,"showLastSeen":true}
            14 minutes later -> 200 {"users":[{"id":1,"username":"ash","role":"ADMIN"}],"total":1}
            15 minutes later -> 200 {"expiresAt":null}
            15 minutes later users list -> 428 {"error":"confirm your password first"}
        """.trimIndent(), exchanges.joinToString("\n") { (name, result) -> "$name -> $result" })
    }

    @Test
    fun `five wrong passwords block the confirmation for 15 minutes`() = withApi(clock) { dataSource ->
        val ash = registerAndGetToken("ash")
        promoteLocalAdmins(dataSource, "ash")

        val wrong = (1..5).map { confirm(ash, "Wrong-1234") }
        val blocked = confirm(ash, TEST_PASSWORD)
        clock.advance(Duration.ofMinutes(15))
        val freed = confirm(ash, TEST_PASSWORD)

        val exchanges = wrong.mapIndexed { index, result -> "wrong ${index + 1} -> $result" } +
            "right while blocked -> $blocked" +
            "right 15 minutes later -> $freed"
        assertEquals("""
            wrong 1 -> 400 {"error":"wrong password"}
            wrong 2 -> 400 {"error":"wrong password"}
            wrong 3 -> 400 {"error":"wrong password"}
            wrong 4 -> 400 {"error":"wrong password"}
            wrong 5 -> 400 {"error":"wrong password"}
            right while blocked -> 429 {"error":"too many wrong passwords, try again later","retryAfterSeconds":900}
            right 15 minutes later -> 200 {"expiresAt":"2026-12-07T10:30:00Z"}
        """.trimIndent(), exchanges.joinToString("\n"))
    }

    @Test
    fun `admins list and search users, with their own account first`() = withApi(clock) { dataSource ->
        listOf("pikachu_fan", "misty", "brock", "Ash", "pikachu1", "zubat").forEach { registerAndGetToken(it) }
        val ash = valueOf("token", postJson("/api/auth/login", """{"username":"ash","password":"$TEST_PASSWORD"}""").bodyAsText())
        promoteLocalAdmins(dataSource, "ash")
        changeRoleDirectly(dataSource, "misty", "TESTER")
        confirm(ash, TEST_PASSWORD)

        val exchanges = listOf(
            "everyone" to users(ash, ""),
            "first page" to users(ash, "?offset=0&limit=2"),
            "second page" to users(ash, "?offset=2&limit=2"),
            "past the end" to users(ash, "?offset=10&limit=2"),
            "search regardless of case" to users(ash, "?query=PIKA"),
            "underscore is not a wildcard" to users(ash, "?query=u_"),
            "search that leaves out the admin" to users(ash, "?query=zu"),
            "no match" to users(ash, "?query=mewtwo"),
            "negative offset" to users(ash, "?offset=-1"),
            "limit too big" to users(ash, "?limit=51"),
            "limit zero" to users(ash, "?limit=0"),
            "query too long" to users(ash, "?query=${"a".repeat(31)}"),
        )

        assertEquals("""
            everyone -> 200 {"users":[{"id":4,"username":"Ash","role":"ADMIN"},{"id":3,"username":"brock","role":"USER"},{"id":2,"username":"misty","role":"TESTER"},{"id":5,"username":"pikachu1","role":"USER"},{"id":1,"username":"pikachu_fan","role":"USER"},{"id":6,"username":"zubat","role":"USER"}],"total":6}
            first page -> 200 {"users":[{"id":4,"username":"Ash","role":"ADMIN"},{"id":3,"username":"brock","role":"USER"}],"total":6}
            second page -> 200 {"users":[{"id":2,"username":"misty","role":"TESTER"},{"id":5,"username":"pikachu1","role":"USER"}],"total":6}
            past the end -> 200 {"users":[],"total":6}
            search regardless of case -> 200 {"users":[{"id":5,"username":"pikachu1","role":"USER"},{"id":1,"username":"pikachu_fan","role":"USER"}],"total":2}
            underscore is not a wildcard -> 200 {"users":[{"id":1,"username":"pikachu_fan","role":"USER"}],"total":1}
            search that leaves out the admin -> 200 {"users":[{"id":6,"username":"zubat","role":"USER"}],"total":1}
            no match -> 200 {"users":[],"total":0}
            negative offset -> 400 {"error":"offset, limit or query is not valid"}
            limit too big -> 400 {"error":"offset, limit or query is not valid"}
            limit zero -> 400 {"error":"offset, limit or query is not valid"}
            query too long -> 400 {"error":"offset, limit or query is not valid"}
        """.trimIndent(), exchanges.joinToString("\n") { (name, result) -> "$name -> $result" })
    }

    @Test
    fun `admins switch users between USER and TESTER, never another admin`() = withApi(clock) { dataSource ->
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("brock")
        val oak = registerAndGetToken("oak")
        promoteLocalAdmins(dataSource, "ash, OAK")
        confirm(ash, TEST_PASSWORD)
        val brockId = idOf(brock)

        val exchanges = listOf(
            "to TESTER" to role(ash, brockId, "TESTER"),
            "seen by brock" to client.get("/api/auth/me") { bearerAuth(brock) }.describe(),
            "back to USER" to role(ash, brockId, "USER"),
            "listed" to users(ash, "?query=brock"),
            "to ADMIN" to role(ash, brockId, "ADMIN"),
            "unknown role" to role(ash, brockId, "BOSS"),
            "another admin" to role(ash, idOf(oak), "USER"),
            "own account" to role(ash, idOf(ash), "TESTER"),
            "missing user" to role(ash, 999_999, "TESTER"),
            "id that is not a number" to client.put("/api/admin/users/abc/role") {
                contentType(ContentType.Application.Json)
                bearerAuth(ash)
                setBody("""{"role":"TESTER"}""")
            }.describe(),
        )

        assertEquals("""
            to TESTER -> 204
            seen by brock -> 200 {"id":2,"username":"brock","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"TESTER","alwaysShiny":false,"showLastSeen":true}
            back to USER -> 204
            listed -> 200 {"users":[{"id":2,"username":"brock","role":"USER"}],"total":1}
            to ADMIN -> 400 {"error":"role must be USER or TESTER"}
            unknown role -> 400 {"error":"role must be USER or TESTER"}
            another admin -> 409 {"error":"the role of an admin cannot be changed","code":"TARGET_IS_ADMIN"}
            own account -> 409 {"error":"the role of an admin cannot be changed","code":"TARGET_IS_ADMIN"}
            missing user -> 404 {"error":"user not found"}
            id that is not a number -> 404 {"error":"user not found"}
        """.trimIndent(), exchanges.joinToString("\n") { (name, result) -> "$name -> $result" })
    }

    @Test
    fun `LOCAL_ADMINS makes the listed accounts ADMIN`() = withApi(clock) { dataSource ->
        registerAndGetToken("ash")
        registerAndGetToken("misty")
        registerAndGetToken("brock")

        assertEquals(0, promoteLocalAdmins(dataSource, ""))
        assertEquals(0, promoteLocalAdmins(dataSource, " , "))
        assertEquals(2, promoteLocalAdmins(dataSource, "Ash, misty,nobody"))
        assertEquals(
            "ash ADMIN, brock USER, misty ADMIN",
            dataSource.connection.use { connection ->
                connection.createStatement().executeQuery("SELECT username, role FROM users ORDER BY username").use {
                    generateSequence { if (it.next()) "${it.getString(1)} ${it.getString(2)}" else null }.toList()
                }
            }.joinToString(),
        )
    }

    // The routes that need the confirmation go first, before POST /confirm gives it
    private suspend fun ApplicationTestBuilder.everyRoute(token: String?, targetId: Long) = listOf(
        "GET /users ${users(token, "?limit=1")}",
        "PUT /users/{id}/role ${role(token, targetId, "USER")}",
        "GET /confirm ${status(token)}",
        "POST /confirm ${confirm(token, TEST_PASSWORD)}",
    )

    private suspend fun ApplicationTestBuilder.status(token: String?) =
        client.get("/api/admin/confirm") { token?.let { bearerAuth(it) } }.describe()

    private suspend fun ApplicationTestBuilder.confirm(token: String?, password: String) =
        postJson("/api/admin/confirm", """{"password":"$password"}""", token).describe()

    private suspend fun ApplicationTestBuilder.users(token: String?, query: String) =
        client.get("/api/admin/users$query") { token?.let { bearerAuth(it) } }.describe()

    private suspend fun ApplicationTestBuilder.role(token: String?, targetId: Long, role: String) =
        client.put("/api/admin/users/$targetId/role") {
            contentType(ContentType.Application.Json)
            token?.let { bearerAuth(it) }
            setBody("""{"role":"$role"}""")
        }.describe()

    private suspend fun ApplicationTestBuilder.idOf(token: String): Long =
        Regex(""""id":(\d+)""").find(client.get("/api/auth/me") { bearerAuth(token) }.bodyAsText())!!
            .groupValues[1].toLong()

    private fun changeRoleDirectly(dataSource: DataSource, username: String, role: String) {
        dataSource.connection.use { connection ->
            connection.prepareStatement("UPDATE users SET role = ? WHERE username = ?").use {
                it.setString(1, role)
                it.setString(2, username)
                it.executeUpdate()
            }
        }
    }
}
