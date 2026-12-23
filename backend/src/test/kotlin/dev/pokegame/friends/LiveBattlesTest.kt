package dev.pokegame.friends

import dev.pokegame.config.DatabaseConfig
import dev.pokegame.database.createDataSource
import dev.pokegame.notices.NoticeHub
import dev.pokegame.support.bool
import dev.pokegame.support.int
import dev.pokegame.support.jdbcUrl
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.support.startMigratedPostgres
import dev.pokegame.support.string
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.statement.HttpResponse
import io.ktor.http.HttpStatusCode
import io.ktor.websocket.CloseReason
import kotlinx.coroutines.cancelChildren
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.jetbrains.exposed.v1.jdbc.Database
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.milliseconds

private const val NORMAL = """{"mode":"normal"}"""

/** In a normal battle Ash (1) fights with a Haunter and Brock (2) with a Pikachu, both of level 20. */
class LiveBattlesTest {
    @Test
    fun `every route needs a session`() = withApi {
        val answers = listOf(
            postJson("/api/friends/2/challenges", NORMAL),
            client.post("/api/friends/challenges/x/accept"),
            client.post("/api/friends/challenges/x/reject"),
        )
        assertEquals(List(3) { HttpStatusCode.Unauthorized }, answers.map { it.status })
    }

    @Test
    fun `a challenge waits among the requests of the friend, who can say no`() = battles {
        val sent = challenge(ash, 2)
        assertEquals(HttpStatusCode.Created, sent.status)
        val id = sent.jsonObject().string("id")

        val received = challenges(brock).single()
        assertEquals(id, received.string("id"))
        assertEquals("normal", received.string("mode"))
        assertEquals("ash", received.getValue("from").jsonObject.string("username"))
        assertTrue(received.long("noticeMs") in 1..10_000)
        assertEquals(1, inbox(brock).int("count"))
        assertEquals(emptyList(), challenges(ash))
        eventually { assertTrue("event: friends" in heard.getValue(brock)) }

        // Only who received it answers it, and only once
        assertEquals(HttpStatusCode.NotFound, answerChallenge(ash, id, "accept").status)
        assertEquals(HttpStatusCode.NotFound, answerChallenge(ash, id, "reject").status)
        assertEquals(HttpStatusCode.NoContent, answerChallenge(brock, id, "reject").status)
        assertEquals(HttpStatusCode.NotFound, answerChallenge(brock, id, "accept").status)
        assertEquals(emptyList(), challenges(brock))
        val answer = answers(ash).single()
        assertEquals("brock", answer.getValue("friend").jsonObject.string("username"))
        assertFalse(answer.bool("accepted"))
        assertEquals(emptyList(), answers(brock))
    }

    @Test
    fun `only a friend who is online can be challenged, and only with a team`() = battles {
        val misty = registerAndGetToken("misty")
        assertEquals(HttpStatusCode.NotFound, challenge(ash, 3).status)
        assertEquals(HttpStatusCode.NotFound, challenge(ash, 1).status)
        assertEquals(HttpStatusCode.BadRequest, challenge(ash, 2, """{"mode":"strange"}""").status)
        befriend(ash to "ash", misty to "misty")
        assertEquals("409 FRIEND_OFFLINE", challenge(ash, 3).code())

        assertEquals("409 NO_TEAM", challenge(ash, 2, """{"mode":"even"}""").code())
        val theirs = saveTeam(brock)
        assertEquals("409 NO_TEAM", challenge(ash, 2, """{"mode":"even","teamId":$theirs}""").code())
        sql("UPDATE pokemon_copies SET team_slot = NULL, box_number = 1, box_slot = 5 WHERE user_id = 2")
        assertEquals("409 NO_TEAM", challenge(brock, 1).code())
        // Nor accepted without one, which leaves it there
        val id = challenge(ash, 2).jsonObject().string("id")
        assertEquals("409 NO_TEAM", answerChallenge(brock, id, "accept").code())
        assertEquals(id, challenges(brock).single().string("id"))
        // The one who sent it may be left without a team too
        sql("UPDATE pokemon_copies SET team_slot = 0, box_number = NULL, box_slot = NULL WHERE user_id = 2")
        sql("UPDATE pokemon_copies SET team_slot = NULL, box_number = 1, box_slot = 5 WHERE user_id = 1")
        assertEquals("409 FRIEND_NO_TEAM", answerChallenge(brock, id, "accept").code())
    }

    @Test
    fun `the notice goes and the request stays, until another one takes its place`() =
        battles(LiveTimes(challengeNotice = 50.milliseconds)) {
            val first = challenge(ash, 2).jsonObject().string("id")
            eventually { assertEquals(0, challenges(brock).single().long("noticeMs")) }
            val second = challenge(ash, 2).jsonObject().string("id")
            assertEquals(second, challenges(brock).single().string("id"))
            assertEquals(HttpStatusCode.NotFound, answerChallenge(brock, first, "accept").status)
        }

    @Test
    fun `a normal battle is fought with the team of each one until someone wins`() = battles {
        val room = openBattle()
        assertTrue(answers(ash).single().bool("accepted"))
        assertEquals(emptyList(), challenges(brock))
        assertEquals(room, situation(brock).string("battle"))
        val one = enter(ash, room)
        // It starts when both are there
        assertEquals("brock", one.until("waiting").getValue("friend").jsonObject.string("username"))
        val two = enter(brock, room)
        val start = one.until("battle")
        assertEquals(1, start.int("version"))
        assertEquals("normal", start.string("mode"))
        assertEquals("brock", start.getValue("friend").jsonObject.string("username"))
        assertTrue(start.long("remainingMs") in 50_000..60_000)
        assertEquals(60_000, start.long("totalMs"))
        assertEquals(listOf(93 to 20), start.members("player"))
        assertEquals(listOf(25 to 20), start.members("rival"))
        // Each one is the player of what they are told, and the moves of the other one are not
        val theirs = two.until("battle")
        assertEquals(listOf(25 to 20), theirs.members("player"))
        assertEquals(listOf(93 to 20), theirs.members("rival"))
        assertEquals(0, theirs.side("rival").getValue("members").jsonArray[0].jsonObject.getValue("moves").jsonArray.size)

        // The team was taken as it was at the start
        sql("UPDATE pokemon_copies SET level = 90")
        val ends = fightOut(one to start, two to theirs)
        assertEquals(setOf("WON", "LOST"), ends.map { it.view.string("outcome") }.toSet())
        assertEquals(List(2) { "ENDED" }, ends.map { it.view.string("phase") })
        assertEquals(listOf(1, 1), ends.map { end -> end.events().count { it.string("type") == "end" } })
        assertEquals(List(2) { JsonNull }, ends.map { it["forfeit"] })
        assertTrue(ends.all { listOf(93 to 20) in listOf(it.members("player"), it.members("rival")) })

        // Nothing to come back to for who saw it, and nothing was won
        one.close(CloseReason(CloseReason.Codes.NORMAL, ""))
        eventually { assertEquals(JsonNull, situation(ash)["battle"]) }
        two.close(CloseReason(CloseReason.Codes.GOING_AWAY, ""))
        two.ends()
        assertEquals("ENDED", enter(brock, room, "reloaded").until("battle").view.string("phase"))
        assertEquals(0L, count("SELECT count(*) FROM battles"))
        assertEquals(2L, count("SELECT count(*) FROM pokemon_copies WHERE level = 90 AND experience = 0"))
        assertEquals(HttpStatusCode.Created, challenge(ash, 2).status)
    }

    @Test
    fun `an even battle is fought with the saved teams, at level 50 and without experience`() = battles {
        val mine = saveTeam(ash)
        val id = challenge(ash, 2, """{"mode":"even","teamId":$mine}""").jsonObject().string("id")
        assertEquals("even", challenges(brock).single().string("mode"))
        assertEquals("409 NO_TEAM", answerChallenge(brock, id, "accept").code())
        assertEquals("409 NO_TEAM", answerChallenge(brock, id, "accept", """{"teamId":$mine}""").code())
        val theirs = saveTeam(brock, first = 143)
        val room = answerChallenge(brock, id, "accept", """{"teamId":$theirs}""").jsonObject().string("room")

        val (one, two) = enter(ash, room) to enter(brock, room)
        val (start, seen) = one.until("battle") to two.until("battle")
        // Dragonite, which never is of level 50 out of here
        assertEquals(listOf(149 to 50, 25 to 50, 7 to 50), start.members("player"))
        assertEquals(listOf(143 to 50, 25 to 50, 7 to 50), start.members("rival"))
        val ends = fightOut(one to start, two to seen)
        assertEquals(setOf("WON", "LOST"), ends.map { it.view.string("outcome") }.toSet())
        assertTrue(ends.flatMap { it.events() }.none { it.string("type") in listOf("experience", "levelUp") })
    }

    @Test
    fun `nobody acts for the other one, nor twice in a turn, nor out of time`() = battles {
        val (one, two) = arrive(openBattle())
        assertEquals("NOT_ALLOWED", one.act(1, move("thunder-shock")))
        assertEquals("NOT_ALLOWED", one.act(1, """{"type":"flee"}"""))
        assertEquals("NOT_ALLOWED", one.act(1, """{"type":"switch","index":0}"""))
        assertEquals("INVALID", one.act(1, """{"type":"dance"}"""))
        one.say("""{"type":"offer","copyId":1}""")
        assertEquals("INVALID", one.until("error").string("code"))
        assertEquals("TOO_LATE", one.act(2, move("lick")))

        one.say(act(1, move("lick")))
        assertEquals("TOO_LATE", one.act(1, move("tackle")))
        two.say(act(1, move("tackle")))
        val turn = one.until("battle")
        assertEquals(2, turn.int("version"))
        assertEquals(1, turn.events().count { it.string("type") == "move" && it.string("side") == "PLAYER" })
        assertEquals("lick", turn.movesOf("PLAYER").single())
        assertEquals("lick", two.until("battle").movesOf("RIVAL").single())
        // What was chosen for a turn that is over does nothing in the next one
        assertEquals("TOO_LATE", two.act(1, move("tackle")))
    }

    @Test
    fun `what someone chooses is not told to the other one`() = battles {
        val room = openBattle()
        val (one, two) = arrive(room)
        one.say(act(1, move("lick")))
        // Said and answered after it, so whatever it had told would have come before
        two.say("nonsense")
        assertEquals("error", two.next().string("type"))
        val again = enter(brock, room, "tab-$brock".take(20)).until("battle")
        assertEquals(1, again.int("version"))
        assertFalse(again.bool("chosen"))
        assertEquals(JsonNull, again["events"])
        assertFalse("lick" in again.toString())
        assertTrue(enter(ash, room, "tab-$ash".take(20)).until("battle").bool("chosen"))
    }

    @Test
    fun `when the time runs out something is done at random and the battle goes on`() =
        battles(LiveTimes(turn = 300.milliseconds)) {
            val (one, two) = arrive(openBattle())
            one.say(act(1, move("lick")))
            val turn = one.until("battle")
            assertEquals(2, turn.int("version"))
            assertEquals("lick", turn.movesOf("PLAYER").single())
            assertTrue(turn.movesOf("RIVAL").all { it in listOf("tackle", "thunder-shock") })
            // And with nobody choosing at all
            assertEquals(3, one.until("battle").int("version"))
            assertEquals(listOf(2, 3), List(2) { two.until("battle").int("version") })
        }

    @Test
    fun `an action and the end of the time at once make only one turn`() =
        battles(LiveTimes(turn = 30.milliseconds)) {
            val (one, two) = arrive(openBattle())
            suspend fun race(socket: Socket): List<JsonObject> {
                val told = mutableListOf<JsonObject>()
                do {
                    told += socket.until("battle")
                    delay(told.last().long("remainingMs"))
                    socket.say(act(told.last().int("version"), move("tackle")))
                } while (told.last().view.string("phase") != "ENDED")
                return told
            }
            val told = coroutineScope {
                launch { race(two) }
                race(one)
            }
            // Each version once, and in each one at most one move of each side
            assertEquals(List(told.size) { it + 2 }, told.map { it.int("version") })
            assertTrue(told.all { it.movesOf("PLAYER").size <= 1 && it.movesOf("RIVAL").size <= 1 })
            assertEquals(told.map { it.view.int("turn") }.distinct(), told.map { it.view.int("turn") })
            assertEquals(1, told.flatMap { it.events() }.count { it.string("type") == "end" })
        }

    @Test
    fun `who comes back in time finds the battle as it was`() = battles {
        val room = openBattle()
        val (one, two) = arrive(room)
        one.say(act(1, move("lick")))
        one.close(CloseReason(CloseReason.Codes.GOING_AWAY, ""))
        eventually { assertEquals(room, situation(ash).string("battle")) }
        val back = enter(ash, room, "reloaded")
        assertTrue(back.until("battle").bool("chosen"))
        two.say(act(1, move("tackle")))
        assertEquals(2, back.until("battle").int("version"))
    }

    @Test
    fun `who does not come back in time loses`() = battles(LiveTimes(back = 300.milliseconds)) {
        val room = openBattle()
        val (one, two) = arrive(room)
        two.close(CloseReason(CloseReason.Codes.GOING_AWAY, ""))
        val end = one.until("battle")
        assertEquals("WON", end.view.string("outcome"))
        assertEquals("RIVAL", end.string("forfeit"))
        // Coming back just after shows how it ended, and later there is nothing
        assertEquals("LOST", enter(brock, room).until("battle").view.string("outcome"))
        delay(400)
        assertEquals("NO_ROOM", enter(brock, room).until("error").string("code"))
    }

    @Test
    fun `who never arrives loses too`() = battles(LiveTimes(back = 300.milliseconds)) {
        val end = enter(ash, openBattle()).until("battle")
        assertEquals("WON", end.view.string("outcome"))
        assertEquals("RIVAL", end.string("forfeit"))
    }

    @Test
    fun `giving up gives the victory to the other one`() = battles {
        val room = openBattle()
        val (one, two) = arrive(room)
        one.say("""{"type":"forfeit"}""")
        val end = two.until("battle")
        assertEquals("WON", end.view.string("outcome"))
        assertEquals("RIVAL", end.string("forfeit"))
        assertEquals(listOf("end"), end.events().map { it.string("type") })
        val lost = one.until("battle")
        assertEquals("LOST", lost.view.string("outcome"))
        assertEquals("PLAYER", lost.string("forfeit"))
        two.say("""{"type":"forfeit"}""")
        two.say("nonsense")
        assertEquals("error", two.next().string("type"))
    }

    @Test
    fun `ending the friendship ends the battle, and who does it loses`() = battles {
        val (one, two) = arrive(openBattle())
        assertEquals(HttpStatusCode.NoContent, client.delete("/api/friends/2") { bearerAuth(ash) }.status)
        assertEquals("LOST", one.until("battle").view.string("outcome"))
        assertEquals("WON", two.until("battle").view.string("outcome"))
    }

    @Test
    fun `nobody is in a trade and in a battle at once`() = battles {
        val toAccept = challenge(ash, 2).jsonObject().string("id")
        val trade = openRoom()
        assertEquals("409 BUSY", challenge(brock, 1).code())
        assertEquals("409 BUSY", answerChallenge(brock, toAccept, "accept").code())
        enter(ash, trade).say("""{"type":"cancel"}""")
        eventually { assertEquals(JsonNull, situation(ash)["room"]) }

        // An invitation waits while there is a battle, whoever sent it
        val invitation = invite(ash).jsonObject().string("id")
        val room = answerChallenge(brock, toAccept, "accept").jsonObject().string("room")
        val (one, _) = arrive(room)
        assertEquals(JsonNull, situation(brock)["invitation"])
        assertEquals(HttpStatusCode.NotFound, answer(brock, invitation, "accept").status)
        assertEquals("409 BUSY", invite(brock, 1).code())
        assertEquals("409 BUSY", challenge(brock, 1).code())
        one.say("""{"type":"forfeit"}""")
        eventually {
            assertEquals(invitation, (situation(brock)["invitation"] as? JsonObject)?.string("id"))
        }
        assertEquals(HttpStatusCode.OK, answer(brock, invitation, "accept").status)
    }

    @Test
    fun `a challenge waits for a battle against another friend to end`() = battles {
        val misty = registerAndGetToken("misty")
        befriend(brock to "brock", misty to "misty")
        online(misty)
        sql(copyInTeam(3, 7, "torrent"))
        val (one, _) = arrive(openBattle())
        assertEquals(HttpStatusCode.Created, challenge(misty, 2).status)
        assertEquals(emptyList(), challenges(brock))

        one.say("""{"type":"forfeit"}""")
        eventually { assertTrue(challenges(brock).single().long("noticeMs") > 5000) }
        // And who is fighting cannot be the rival of someone else meanwhile
        val id = challenges(brock).single().string("id")
        val again = challenge(ash, 3)
        assertEquals(HttpStatusCode.NotFound, again.status)
        befriend(ash to "ash", misty to "misty")
        val other = challenge(misty, 1).jsonObject().string("id")
        assertEquals(HttpStatusCode.OK, answerChallenge(ash, other, "accept").status)
        assertEquals("409 FRIEND_BUSY", answerChallenge(brock, id, "accept").code())
    }

    @Test
    fun `a challenge disappears when one of the two goes offline or they are not friends any more`() = runBlocking {
        startMigratedPostgres().use { postgres ->
            createDataSource(DatabaseConfig(postgres.jdbcUrl(), "postgres", "postgres")).use { dataSource ->
                val insert = """
                    INSERT INTO users (username, email_hash, password_hash) VALUES ('ash', 'a', 'x'), ('brock', 'b', 'x');
                    INSERT INTO friendships (user_id, friend_id, created_at) VALUES (1, 2, now()), (2, 1, now());
                    ${copyInTeam(1, 93, "levitate")}
                """
                dataSource.connection.use { connection -> connection.createStatement().use { it.execute(insert) } }
                val database = Database.connect(dataSource)
                val hub = NoticeHub()
                val friends = FriendRepository(database)
                val trades = LiveTrades(friends, OfferRepository(database), hub, this)
                val battles = LiveBattles(friends, FriendTeamRepository(database), trades, hub, this)
                hub.register(2, "brock")

                for (leaving in 1L..2L) {
                    assertIs<ChallengeResult.Challenged>(battles.challenge(1, 2, FriendBattleMode.NORMAL, null))
                    assertNotNull(battles.received(2).singleOrNull())
                    battles.wentOffline(leaving)
                    assertEquals(emptyList(), battles.received(2))
                }
                assertIs<ChallengeResult.Challenged>(battles.challenge(1, 2, FriendBattleMode.NORMAL, null))
                battles.friendshipEnded(1, 2)
                assertEquals(emptyList(), battles.received(2))
                assertNull(battles.situation(1).room)
                coroutineContext.cancelChildren()
            }
        }
    }

    private fun battles(times: LiveTimes = LiveTimes(), block: suspend Live.() -> Unit) = live(times) {
        sql("DELETE FROM pokemon_copies")
        sql(copyInTeam(1, 93, "levitate", "lick,tackle") + ";" + copyInTeam(2, 25, "static", "tackle,thunder-shock"))
        block()
    }

    private fun copyInTeam(userId: Long, species: Int, ability: String, moves: String = "tackle") = """
        INSERT INTO pokemon_copies (user_id, pokemon_id, team_slot, level, nature, ability, moves)
        VALUES ($userId, $species, 0, 20, 'hardy', '$ability', '$moves')
    """

    private suspend fun Live.challenge(token: String, friend: Any, body: String = NORMAL) =
        api.postJson("/api/friends/$friend/challenges", body, token)

    private suspend fun Live.answerChallenge(token: String, id: String, how: String, body: String = "{}"): HttpResponse =
        api.postJson("/api/friends/challenges/$id/$how", body, token)

    private suspend fun Live.inbox(token: String): JsonObject =
        client.get("/api/friends/inbox") { bearerAuth(token) }.jsonObject()

    private suspend fun Live.challenges(token: String) =
        inbox(token).getValue("challenges").jsonArray.map { it.jsonObject }

    private suspend fun Live.answers(token: String) =
        situation(token).getValue("answers").jsonArray.map { it.jsonObject }

    /** Ash challenges Brock to a normal battle, who accepts. */
    private suspend fun Live.openBattle(): String {
        val id = challenge(ash, 2).jsonObject().string("id")
        return answerChallenge(brock, id, "accept").jsonObject().string("room")
    }

    /** Both are in it, and it has begun. */
    private suspend fun Live.arrive(room: String): Pair<Socket, Socket> {
        val both = enter(ash, room) to enter(brock, room)
        both.toList().forEach { it.until("battle") }
        return both
    }

    private suspend fun Live.saveTeam(token: String, first: Int = 149): Long {
        val ability = mapOf(149 to "inner-focus", 143 to "immunity")
        val move = mapOf(149 to "wing-attack", 143 to "body-slam")
        fun member(species: Int, ability: String?, move: String?) =
            """{"pokemonId":$species,"nature":"hardy","ability":"$ability","points":[0,0,0,0,0,0],""" +
                """"moves":["$move",null,null,null]}"""
        val team = listOf(
            member(first, ability[first], move[first]),
            member(25, "static", "thunder-shock"),
            member(7, "torrent", "water-gun"),
        )
        val saved = api.postJson("/api/friends/teams", """{"pokemon":[${team.joinToString(",")}]}""", token)
        assertEquals(HttpStatusCode.Created, saved.status)
        return saved.jsonObject().long("id")
    }

    private fun move(id: String) = """{"type":"move","move":"$id"}"""

    private fun act(version: Int, action: String) = """{"type":"act","version":$version,"action":$action}"""

    /** Does something that is not possible, and answers why. */
    private suspend fun Socket.act(version: Int, action: String): String {
        say(this@LiveBattlesTest.act(version, action))
        return until("error").string("code")
    }

    private val JsonObject.view get() = getValue("view").jsonObject

    private fun JsonObject.side(name: String) = view.getValue(name).jsonObject

    /** The species and the level of each one. */
    private fun JsonObject.members(name: String) =
        side(name).getValue("members").jsonArray.map { it.jsonObject.int("pokemonId") to it.jsonObject.int("level") }

    private fun JsonObject.events() = getValue("events").jsonArray.map { it.jsonObject }

    private fun JsonObject.movesOf(side: String) =
        events().filter { it.string("type") == "move" && it.string("side") == side }.map { it.string("move") }

    /** Each one does the first thing they can until it is over; answers how each one is told that it ended. */
    private suspend fun fightOut(vararg from: Pair<Socket, JsonObject>): List<JsonObject> {
        var now = from.toList()
        repeat(300) {
            if (now.all { (_, battle) -> battle.view.string("phase") == "ENDED" }) return now.map { it.second }
            now.forEach { (socket, battle) ->
                if (battle.view.bool("choosing")) socket.say(act(battle.int("version"), firstChoice(battle)))
            }
            now = now.map { (socket, _) -> socket to socket.until("battle") }
        }
        error("it never ended")
    }

    private fun firstChoice(battle: JsonObject): String {
        val side = battle.side("player")
        val members = side.getValue("members").jsonArray.map { it.jsonObject }
        if (battle.view.string("phase") == "REPLACING") {
            return """{"type":"switch","index":${members.indexOfFirst { it.int("hp") > 0 }}}"""
        }
        val moves = members[side.int("active")].getValue("moves").jsonArray.map { it.jsonObject }
        return move(moves.firstOrNull { !it.bool("disabled") }?.string("id") ?: "struggle")
    }
}
