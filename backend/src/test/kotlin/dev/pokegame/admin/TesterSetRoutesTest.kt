package dev.pokegame.admin

import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.TestClock
import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import java.time.Duration
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals

private const val BALL = """[{"itemId":"poke-ball","quantity":1}]"""
private const val NOT_FOUND = """404 {"error":"set not found","code":"SET_NOT_FOUND"}"""
private const val NO_USES = """409 {"error":"no uses left","code":"NO_USES"}"""

/** [TestClock] starts on 2026-12-07 at 10:00 UTC. */
class TesterSetRoutesTest {
    private val clock = TestClock()

    @Test
    fun `only a tester sees and applies the sets`() = withApi(clock) { dataSource ->
        val admin = adminToken(dataSource)
        val brock = registerAndGetToken("brock")
        val notTester = """403 {"error":"tester role required","code":"NOT_TESTER"}"""
        val login = """401 {"error":"login required"}"""

        assertEquals(login, list(null))
        assertEquals(login, apply(1, null))
        for (token in listOf(admin, brock)) {
            assertEquals(notTester, list(token))
            assertEquals(notTester, apply(1, token))
        }
    }

    @Test
    fun `a tester gets each set with its uses, and applying one takes a use`() = withApi(clock) { dataSource ->
        create(adminToken(dataSource), limit = null)
        val tester = testerToken(dataSource)

        fun set(left: Int) = """{"id":1,"name":"Balls","icon":"game:assets/a.png","iconUrl":"assets/a.png",""" +
            """"resources":$BALL,"limit":{"uses":5,"reset":"DAILY"},"usesLeft":$left,""" +
            """"periodStartedAt":"2026-12-07T00:00:00Z","resetsAt":"2026-12-08T00:00:00Z","expiresAt":null}"""
        val now = """"now":"2026-12-07T10:00:00Z""""

        assertEquals("""200 {$now,"sets":[${set(5)}]}""", list(tester))
        assertEquals(
            """200 {$now,"set":${set(4)},"resources":[{"itemId":"poke-ball","quantity":1,"applied":1}]}""",
            apply(1, tester),
        )
        assertEquals("""200 {$now,"sets":[${set(4)}]}""", list(tester))
        // Given to the tester's own account, with no notice for it
        assertEquals("1", balls(dataSource))
        assertEquals("0", query(dataSource, "SELECT COUNT(*) FROM user_notices"))
        for (id in listOf("9", "abc")) {
            assertEquals(NOT_FOUND, postJson("/api/tester/sets/$id/apply", "", tester).describe())
        }
    }

    @Test
    fun `the uses of a day come back at midnight UTC`() = withApi(clock) { dataSource ->
        create(adminToken(dataSource), """{"uses":2,"reset":"DAILY"}""")
        val tester = testerToken(dataSource)

        assertContains(apply(1, tester), """"usesLeft":1""")
        assertContains(apply(1, tester), """"usesLeft":0""")
        assertEquals(NO_USES, apply(1, tester))
        clock.advance(Duration.ofHours(14).minusSeconds(1))
        assertEquals(NO_USES, apply(1, tester))
        assertEquals("2", balls(dataSource))

        clock.advance(Duration.ofSeconds(1))

        assertContains(list(tester), """"usesLeft":2,"periodStartedAt":"2026-12-08T00:00:00Z"""")
        assertContains(apply(1, tester), """"usesLeft":1""")
    }

    @Test
    fun `a period of hours, days or weeks starts with its first use`() = withApi(clock) { dataSource ->
        val admin = adminToken(dataSource)
        val lengths = listOf(
            "HOURS" to Duration.ofHours(2),
            "DAYS" to Duration.ofDays(2),
            "WEEKS" to Duration.ofDays(14),
        )
        lengths.forEach { (reset) -> create(admin, """{"uses":1,"reset":"$reset","every":2}""") }
        val tester = testerToken(dataSource)

        lengths.forEachIndexed { index, (reset, length) ->
            val id = index + 1
            val start = clock.instant()
            assertContains(list(tester), """"usesLeft":1,"periodStartedAt":null,"resetsAt":null,"expiresAt":null""")
            val first = apply(id, tester)
            assertContains(first, """"limit":{"uses":1,"reset":"$reset","every":2},"usesLeft":0""")
            assertContains(first, """"periodStartedAt":"$start","resetsAt":"${start + length}"""")

            clock.advance(length.minusSeconds(1))
            assertEquals(NO_USES, apply(id, tester), reset)

            clock.advance(Duration.ofSeconds(1))
            assertContains(apply(id, tester), """"periodStartedAt":"${start + length}"""")
        }
    }

    @Test
    fun `a set of dates is offered between them, both included`() = withApi(clock) { dataSource ->
        val admin = adminToken(dataSource)
        create(admin, """{"uses":1,"reset":"DATES","from":"2026-12-08","to":"2026-12-09"}""")
        val tester = testerToken(dataSource)

        assertContains(list(tester), """"sets":[]""")
        assertEquals(NOT_FOUND, apply(1, tester))
        assertContains(adminSets(admin), """"expired":false""")

        clock.advance(Duration.ofHours(14))
        val first = apply(1, tester)
        assertContains(first, """"limit":{"uses":1,"reset":"DATES","from":"2026-12-08","to":"2026-12-09"}""")
        assertContains(first, """"resetsAt":"2026-12-09T00:00:00Z","expiresAt":"2026-12-10T00:00:00Z"""")
        assertEquals(NO_USES, apply(1, tester))

        // A use a day, until the end of the last one
        clock.advance(Duration.ofDays(2).minusSeconds(1))
        assertContains(apply(1, tester), """"usesLeft":0""")

        clock.advance(Duration.ofSeconds(1))
        assertContains(list(tester), """"sets":[]""")
        assertEquals(NOT_FOUND, apply(1, tester))
        // The admin confirmation is over by now
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", admin)
        assertContains(adminSets(admin), """"expired":true""")
    }

    @Test
    fun `changing the limit keeps the uses made`() = withApi(clock) { dataSource ->
        val admin = adminToken(dataSource)
        create(admin, """{"uses":3,"reset":"DAILY"}""")
        val tester = testerToken(dataSource)
        apply(1, tester)
        apply(1, tester)

        assertContains(update(admin, """{"uses":1,"reset":"HOURS","every":5}"""), """"reset":"HOURS","every":5""")
        assertContains(list(tester), """"usesLeft":0""")
        assertContains(list(tester), """"resetsAt":"2026-12-07T15:00:00Z"""")
        // A change with no limit keeps it
        assertContains(update(admin, null), """"limit":{"uses":1,"reset":"HOURS","every":5}""")
        update(admin, """{"uses":4,"reset":"DAILY"}""")

        assertContains(list(tester), """"usesLeft":2""")
    }

    @Test
    fun `a limit is checked before it is saved`() = withApi(clock) { dataSource ->
        val admin = adminToken(dataSource)
        val invalid = """400 {"error":"limit is not valid","code":"INVALID_LIMIT"}"""
        val dates = """"uses":1,"reset":"DATES""""
        for (limit in listOf(
            "{}",
            """{"reset":"DAILY"}""",
            """{"uses":0,"reset":"DAILY"}""",
            """{"uses":100,"reset":"DAILY"}""",
            """{"uses":1}""",
            """{"uses":1,"reset":"MONTHS"}""",
            """{"uses":1,"reset":"DAILY","every":1}""",
            """{"uses":1,"reset":"DAILY","from":"2026-12-08"}""",
            """{"uses":1,"reset":"HOURS"}""",
            """{"uses":1,"reset":"DAYS","every":0}""",
            """{"uses":1,"reset":"WEEKS","every":100}""",
            """{"uses":1,"reset":"HOURS","every":1,"to":"2026-12-08"}""",
            """{$dates}""",
            """{$dates,"from":"2026-12-08"}""",
            """{$dates,"from":"2026-12-09","to":"2026-12-08"}""",
            """{$dates,"from":"2026-02-30","to":"2026-12-08"}""",
            """{$dates,"from":"2026-12-08","to":"tomorrow"}""",
            """{$dates,"from":"2026-12-08","to":"2026-12-08","every":1}""",
        )) {
            assertEquals(invalid, postJson("/api/admin/sets", body(limit), admin).describe(), limit)
        }
        assertEquals("""200 {"sets":[]}""", adminSets(admin))
        create(admin, """{"uses":99,"reset":"WEEKS","every":99}""")
        assertEquals(invalid, update(admin, """{"uses":0,"reset":"DAILY"}"""))
    }

    @Test
    fun `requests at the same time never take more uses than there are`() = withApi(clock) { dataSource ->
        create(adminToken(dataSource), """{"uses":3,"reset":"DAILY"}""")
        val tester = testerToken(dataSource)

        val statuses = coroutineScope {
            List(8) { async { apply(1, tester).take(3) } }.awaitAll()
        }

        assertEquals(List(3) { "200" } + List(5) { "409" }, statuses.sorted())
        assertEquals("3", balls(dataSource))
        assertEquals("3", query(dataSource, "SELECT used FROM batch_set_uses"))
    }

    @Test
    fun `deleting a set forgets its uses`() = withApi(clock) { dataSource ->
        val admin = adminToken(dataSource)
        create(admin, limit = null)
        apply(1, testerToken(dataSource))

        client.delete("/api/admin/sets/1") { bearerAuth(admin) }

        assertEquals("0", query(dataSource, "SELECT COUNT(*) FROM batch_set_uses"))
    }

    private suspend fun ApplicationTestBuilder.adminToken(dataSource: DataSource): String {
        val token = registerAndGetToken("ash")
        promoteLocalAdmins(dataSource, "ash")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", token)
        return token
    }

    private suspend fun ApplicationTestBuilder.testerToken(dataSource: DataSource): String {
        val token = registerAndGetToken("misty")
        dataSource.connection.use {
            it.createStatement().executeUpdate("UPDATE users SET role = 'TESTER' WHERE username = 'misty'")
        }
        return token
    }

    private fun body(limit: String?) = """{"name":"Balls","icon":"game:assets/a.png","resources":$BALL""" +
        (limit?.let { ""","limit":$it""" } ?: "") + "}"

    private suspend fun ApplicationTestBuilder.create(token: String, limit: String?) {
        assertEquals(201, postJson("/api/admin/sets", body(limit), token).status.value)
    }

    private suspend fun ApplicationTestBuilder.update(token: String, limit: String?) =
        client.put("/api/admin/sets/1") {
            contentType(ContentType.Application.Json)
            bearerAuth(token)
            setBody(body(limit))
        }.describe()

    private suspend fun ApplicationTestBuilder.adminSets(token: String) =
        client.get("/api/admin/sets") { bearerAuth(token) }.describe()

    private suspend fun ApplicationTestBuilder.list(token: String?) =
        client.get("/api/tester/sets") { token?.let { bearerAuth(it) } }.describe()

    private suspend fun ApplicationTestBuilder.apply(id: Int, token: String?) =
        postJson("/api/tester/sets/$id/apply", "", token).describe()

    /** The Poké Balls of the tester. */
    private fun balls(dataSource: DataSource) = query(
        dataSource,
        "SELECT quantity FROM inventory_items JOIN users ON users.id = user_id " +
            "WHERE username = 'misty' AND item_id = 'poke-ball'",
    )

    private fun query(dataSource: DataSource, sql: String): String = dataSource.connection.use { connection ->
        connection.createStatement().executeQuery(sql).use {
            generateSequence { if (it.next()) it.getString(1) else null }.toList()
        }
    }.joinToString()
}
