package dev.pokegame.friends

import dev.pokegame.battle.BattleEngine
import dev.pokegame.battle.BattleRules
import dev.pokegame.battle.Difficulty
import dev.pokegame.battle.OpponentKind
import dev.pokegame.battle.TrainerCategory
import dev.pokegame.battle.rewards
import dev.pokegame.captures.newPokemon
import dev.pokegame.captures.saveBattleProgress
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.support.bool
import dev.pokegame.support.copies
import dev.pokegame.support.int
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.support.string
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.websocket.CloseReason
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

private const val CHARMANDER = 4
private const val CHARMELEON = 5
private const val CATERPIE = 10
private const val MEWTWO = 150

/** What the end of a battle between friends saves, and how it is told. */
class FriendBattleRewardsTest {
    @Test
    fun `beating a friend gives more than the best story battle`() {
        val team = List(6) { newPokemon(MEWTWO, false, 100, Random(1)) }
        val rules = BattleRules(OpponentKind.TRAINER, Difficulty.VERY_HARD, TrainerCategory.VETERAN)
        val best = rewards(BattleEngine.start(team, team, rules, Random(1)).state)

        assertEquals(135 to 35, best.money to best.reputation)
        assertTrue(FriendBattleRewards.MONEY > best.money)
        assertTrue(FriendBattleRewards.REPUTATION > best.reputation)
    }

    @Test
    fun `the Amulet Coin of the winner doubles the money, and each one fights with their own items`() = battles {
        sql("INSERT INTO held_items (user_id, item_id) VALUES (1, 'amulet-coin'), (2, 'lucky-egg')")
        val (one, two) = arrive(openBattle())
        // Turned off halfway, it still counts for this battle
        sql("UPDATE held_items SET enabled = FALSE")
        two.say("""{"type":"forfeit"}""")

        val won = one.until("battle")
        assertEquals("""["amulet-coin"]""", won.view.getValue("globalItems").toString())
        assertEquals("""["lucky-egg"]""", two.until("battle").view.getValue("globalItems").toString())
        assertEquals(300, won.getValue("gains").jsonObject.int("money"))
        assertEquals(300L, money(ash))
    }

    @Test
    fun `a battle fought to the end is multiplied by the streak against trainers, which it leaves as it was`() = battles {
        sql("INSERT INTO reputation (user_id, level, battle_streak) VALUES (1, 1, 20), (2, 1, 20)")
        val (won, lost) = play()

        val prize = won.getValue("gains").jsonObject
        assertEquals("""{"multiplier":40,"streak":20,"tierUp":false}""", prize["reputationBoost"].toString())
        assertEquals(160, prize.int("reputation"))
        // 100 of the level 1 and 60 more
        assertEquals("""{"level":2,"points":60,"next":110}""", prize["standing"].toString())
        assertTrue("reputationBoost" !in lost.getValue("gains").jsonObject)
    }

    @Test
    fun `one the rival gives up is not multiplied`() = battles {
        sql("INSERT INTO reputation (user_id, level, battle_streak) VALUES (1, 1, 20)")
        val (one, two) = arrive(openBattle())
        two.say("""{"type":"forfeit"}""")

        val prize = one.until("battle").getValue("gains").jsonObject

        assertEquals(40, prize.int("reputation"))
        assertTrue("reputationBoost" !in prize)
        assertEquals("""{"level":1,"points":40,"next":100}""", prize["standing"].toString())
    }

    @Test
    fun `the Amulet Coin of the loser gives nothing`() = battles {
        sql("INSERT INTO held_items (user_id, item_id) VALUES (2, 'amulet-coin')")
        val (one, two) = arrive(openBattle())
        two.say("""{"type":"forfeit"}""")

        assertEquals(150, one.until("battle").getValue("gains").jsonObject.int("money"))
        assertEquals(0L, money(brock))
    }

    @Test
    fun `each one trains their own Camp and has their own Fame`() = battles {
        teams(
            listOf(member(1, 0, MEWTWO, 90, "pressure", "swift")),
            listOf(member(2, 0, CHARMANDER, 15, "blaze", "ember")),
        )
        sql("INSERT INTO shiny_upgrades (user_id, upgrade_id, bought_at) VALUES (1, 'camp', now()), (1, 'fame', now())")
        sql(
            "INSERT INTO pokemon_copies (user_id, pokemon_id, box_number, box_slot, camp_place, level, nature, " +
                "ability, moves) VALUES (1, $CATERPIE, 1, 0, 1, 5, 'hardy', 'shield-dust', 'tackle')",
        )

        val (won, lost) = play()

        val prize = won.getValue("gains").jsonObject
        // 60 by 1.5 of no streak is 60 as it is, and a quarter more
        assertEquals(75, prize.int("reputation"))
        val camper = prize.getValue("camp").jsonArray.single().jsonObject
        assertEquals(5, camper.int("fromLevel"))
        assertTrue(camper.int("gained") > 0)
        assertEquals(camper.int("level"), copies(ash).single { it.int("pokemonId") != MEWTWO }.int("level"))
        assertEquals(null, lost.getValue("gains").jsonObject["camp"])
    }

    @Test
    fun `the winner is paid, and both keep their experience but only the winner evolves`() = battles {
        // Charmander beats Caterpie, which is enough for the level of its evolution, and then Mewtwo beats it
        teams(
            listOf(member(1, 0, CATERPIE, 5, "shield-dust", "tackle"), member(1, 1, MEWTWO, 90, "pressure", "swift")),
            listOf(member(2, 0, CHARMANDER, 15, "blaze", "ember", almostNext(CHARMANDER, 15))),
        )
        val (won, lost) = play()

        val prize = won.getValue("gains").jsonObject
        assertEquals("WON", won.view.string("outcome"))
        assertEquals(150 to 60, prize.int("money") to prize.int("reputation"))
        assertEquals(150L, prize.getValue("wallet").jsonObject.long("pokedollars"))
        assertEquals(60, prize.getValue("standing").jsonObject.int("points"))
        assertEquals(1 to 0, prize.int("wins") to prize.int("losses"))
        assertEquals(150L to 60, money(ash) to points(ash))

        val consolation = lost.getValue("gains").jsonObject
        assertEquals("LOST", lost.view.string("outcome"))
        assertEquals(0 to 0, consolation.int("money") to consolation.int("reputation"))
        assertEquals(0 to 1, consolation.int("wins") to consolation.int("losses"))
        assertEquals(0L to 0, money(brock) to points(brock))

        // Charmander is of level 16, and what was told is what there is
        val charmander = copies(brock).single()
        assertEquals(CHARMANDER to 16, charmander.int("pokemonId") to charmander.int("level"))
        val grown = consolation.getValue("pokemon").jsonArray.single().jsonObject
        assertEquals(charmander.long("id"), grown.long("copyId"))
        assertEquals(15 to 16, grown.int("fromLevel") to grown.int("level"))
        assertEquals(charmander.int("experience"), grown.int("experience"))
        assertEquals(JsonNull, grown["evolvedFrom"])
        assertTrue(grown.int("gained") > 0)
        // Mewtwo got its own, and Caterpie nothing
        val mewtwo = copies(ash).single { it.int("pokemonId") == MEWTWO }
        val told = prize.getValue("pokemon").jsonArray.single().jsonObject
        assertEquals(mewtwo.long("id") to mewtwo.int("experience"), told.long("copyId") to told.int("experience"))
        assertTrue(mewtwo.int("experience") > 0)
        assertEquals(listOf(false, false, false), (copies(ash) + copies(brock)).map { it.bool("reserved") })
    }

    @Test
    fun `the Pokemon of the winner evolves with its level`() = battles {
        teams(
            listOf(member(1, 0, CHARMANDER, 15, "blaze", "ember", almostNext(CHARMANDER, 15))),
            listOf(member(2, 0, CATERPIE, 5, "shield-dust", "tackle")),
        )
        val (won, _) = play()

        val grown = won.getValue("gains").jsonObject.getValue("pokemon").jsonArray.single().jsonObject
        assertEquals(CHARMANDER to CHARMELEON, grown.int("evolvedFrom") to grown.int("pokemonId"))
        assertEquals(1, won.events().count { it.string("type") == "evolution" })
        assertEquals(CHARMELEON to 16, copies(ash).single().let { it.int("pokemonId") to it.int("level") })
    }

    @Test
    fun `the Nincada of the winner also leaves a Shedinja, which the other one is not told of`() = battles {
        teams(
            listOf(member(1, 0, 290, 19, "compound-eyes", "scratch", almostNext(290, 19))),
            listOf(member(2, 0, CATERPIE, 5, "shield-dust", "tackle")),
        )
        val (won, lost) = play()

        assertEquals(292, won.events().single { it.string("type") == "evolution" }.int("shed"))
        assertTrue(lost.events().none { it.string("type") == "evolution" })
        assertEquals(listOf(291 to 20, 292 to 20), copies(ash).map { it.int("pokemonId") to it.int("level") }.sortedBy { it.first })
        assertEquals(listOf(CATERPIE), copies(brock).map { it.int("pokemonId") })
    }

    @Test
    fun `an even battle pays the same and gives no experience`() = battles {
        val (mine, theirs) = saveTeam(ash) to saveTeam(brock, first = 143)
        val id = challenge(ash, 2, """{"mode":"even","teamId":$mine}""").jsonObject().string("id")
        val room = answerChallenge(brock, id, "accept", """{"teamId":$theirs}""").jsonObject().string("room")
        val (_, two) = arrive(room)
        assertTrue((copies(ash) + copies(brock)).none { it.bool("reserved") })
        two.say("""{"type":"forfeit"}""")

        val gains = two.until("battle").getValue("gains").jsonObject
        assertEquals(0 to 0, gains.int("money") to gains.getValue("pokemon").jsonArray.size)
        assertEquals(150L to 40, money(ash) to points(ash))
        assertEquals(0L to 0, money(brock) to points(brock))
        assertEquals(0L, count("SELECT count(*) FROM pokemon_copies WHERE experience > 0"))
        val past = history(ash, 2)
        assertEquals("""{"wins":1,"losses":0}""", past["even"].toString())
        assertEquals("""{"wins":0,"losses":0}""", past["normal"].toString())
        assertTrue(past.getValue("latest").jsonArray.single().jsonObject.bool("forfeit"))
    }

    @Test
    fun `giving up just as the battle ends pays and is written once`() = battles {
        teams(
            listOf(member(1, 0, MEWTWO, 90, "pressure", "swift")),
            listOf(member(2, 0, CATERPIE, 5, "shield-dust", "tackle")),
        )
        repeat(6) { round ->
            val (one, two) = arrive(openBattle())
            coroutineScope {
                launch { one.say(actionText(1, move("swift"))) }
                launch {
                    two.say(actionText(1, move("tackle")))
                    two.say("""{"type":"forfeit"}""")
                }
                // Who was winning may give up too
                if (round % 2 == 1) launch { one.say("""{"type":"forfeit"}""") }
            }
            val ends = listOf(one, two).map { it.until("battle") { end -> end.view.string("phase") == "ENDED" } }
            assertEquals(setOf("WON", "LOST"), ends.map { it.view.string("outcome") }.toSet())
            assertEquals(round + 1L, count("SELECT count(*) FROM friend_battles"))
            assertEquals(150L * (round + 1), money(ash) + money(brock))
            val totals = listOf(history(ash, 2), history(brock, 1)).map { it.int("wins") to it.int("losses") }
            assertEquals(round + 1, totals[0].first + totals[0].second)
            assertEquals(totals[0], totals[1].second to totals[1].first)
        }
    }

    @Test
    fun `when both lose the connection only one wins, once`() = battles(LiveTimes(back = SHORT_BACK)) {
        val both = arrive(openBattle()).toList()
        coroutineScope { both.forEach { launch { it.close(CloseReason(CloseReason.Codes.GOING_AWAY, "")) } } }

        eventually { assertEquals(1L, count("SELECT count(*) FROM friend_battles WHERE forfeit")) }
        delay(500)
        assertEquals(1L, count("SELECT count(*) FROM friend_battles"))
        assertEquals(150L to 40, money(ash) + money(brock) to points(ash) + points(brock))
        assertEquals(0L, count("SELECT count(*) FROM friend_battle_copies"))
    }

    @Test
    fun `a battle that cannot be saved gives nothing and is called off for both`() = battles {
        teams(
            listOf(member(1, 0, CHARMANDER, 15, "blaze", "ember", almostNext(CHARMANDER, 15))),
            listOf(member(2, 0, CATERPIE, 5, "shield-dust", "tackle")),
        )
        // The last thing that is saved fails, so everything before it has to be undone
        sql("ALTER TABLE pokemon_copies ADD CONSTRAINT broken CHECK (level < 16)")
        val (one, two) = arrive(openBattle())
        coroutineScope { listOf(one to "ember", two to "tackle").forEach { (who, what) -> launch { insist(who, what) } } }

        assertEquals(0L, count("SELECT count(*) FROM friend_battles"))
        assertEquals(0L to 0, money(ash) + money(brock) to points(ash) + points(brock))
        val charmander = copies(ash).single()
        assertEquals(CHARMANDER to 15, charmander.int("pokemonId") to charmander.int("level"))
        assertEquals(listOf(false, false), (copies(ash) + copies(brock)).map { it.bool("reserved") })
        assertEquals(HttpStatusCode.Created, challenge(ash, 2).status)
    }

    @Test
    fun `the copies that fight cannot be used until the battle ends`() = battles {
        sql("INSERT INTO wallets (user_id, pokedollars) VALUES (1, 100000) ON CONFLICT (user_id) DO UPDATE SET pokedollars = 100000")
        val copyId = copies(ash).single().long("id")
        val room = openBattle()
        assertTrue(copies(ash).single().bool("reserved"))
        val (one, _) = arrive(room)
        // Out of the team it is held all the same
        assertEquals(HttpStatusCode.OK, putJson(ash, "/api/captures/team", """{"copyIds":[]}""").status)
        assertEquals(List(9) { 409 }, uses(copyId))

        // Without news of the battle for a while they are free on their own, and each turn holds them again
        sql("UPDATE friend_battle_copies SET held_until = now() - interval '1 second'")
        assertEquals("false", copies(ash).single()["reserved"].toString())
        one.say(actionText(1, move("lick")))
        enter(brock, room, "tab-$brock".take(20)).say(actionText(1, move("tackle")))
        one.until("battle")
        eventually { assertTrue(copies(ash).single().bool("reserved")) }

        one.say("""{"type":"forfeit"}""")
        one.until("battle") { it.view.string("phase") == "ENDED" }
        assertEquals("false", copies(ash).single()["reserved"].toString())
        // With another one, as nobody can release or give away the last
        sql(
            "INSERT INTO pokemon_copies (user_id, pokemon_id, box_number, box_slot, level, nature, ability, moves) " +
                "VALUES (1, 10, 9, 9, 5, 'hardy', 'shield-dust', 'tackle')",
        )
        // Protected first and unprotected later, so everything after it can be done
        assertEquals(List(9) { it }.map { true }, uses(copyId).map { it in 200..204 })
    }

    @Test
    fun `a challenge that cannot be accepted holds nothing`() = battles {
        val id = challenge(ash, 2).jsonObject().string("id")
        sql("UPDATE pokemon_copies SET team_slot = NULL, box_number = 1, box_slot = 5 WHERE user_id = 1")
        assertEquals("409 FRIEND_NO_TEAM", answerChallenge(brock, id, "accept").code())
        assertEquals(0L, count("SELECT count(*) FROM friend_battle_copies"))
    }

    @Test
    fun `a story battle that waited never takes back what a friend battle gave`() = battles {
        val copyId = copies(ash).single().long("id")
        fun save(level: Int, experience: Int) = transaction(database()) {
            saveBattleProgress(1, copyId, 93, 93, level, experience, null)
        }
        suspend fun now() = copies(ash).single().let { it.int("level") to it.int("experience") }

        save(21, 40)
        assertEquals(21 to 40, now())
        save(20, 90)
        save(21, 39)
        assertEquals(21 to 40, now())
        save(21, 41)
        assertEquals(21 to 41, now())
        save(22, 0)
        assertEquals(22 to 0, now())
    }

    @Test
    fun `the history tells the battles of each mode and the last twenty`() = battles {
        registerAndGetToken("misty")
        fun fought(index: Int, winner: Int, loser: Int, mode: String, forfeit: Boolean = false) = sql(
            "INSERT INTO friend_battles (room, mode, winner_id, loser_id, forfeit, ended_at) VALUES " +
                "('r$index', '$mode', $winner, $loser, $forfeit, '2026-12-01T10:00:00Z'::timestamptz + interval '$index hours')",
        )
        repeat(12) { fought(it, 1, 2, "normal") }
        repeat(9) { fought(12 + it, 2, 1, "even") }
        fought(21, 1, 2, "even", forfeit = true)
        // Against others they do not count
        fought(22, 1, 3, "normal")
        fought(23, 3, 2, "normal")

        val mine = history(ash, 2)
        assertEquals(13 to 9, mine.int("wins") to mine.int("losses"))
        assertEquals("""{"wins":12,"losses":0}""", mine["normal"].toString())
        assertEquals("""{"wins":1,"losses":9}""", mine["even"].toString())
        val latest = mine.getValue("latest").jsonArray.map { it.jsonObject }
        assertEquals(20, latest.size)
        assertEquals(
            """{"mode":"even","won":true,"forfeit":true,"endedAt":"2026-12-02T07:00:00Z"}""",
            latest.first().toString(),
        )
        assertEquals(latest.map { it.string("endedAt") }.sortedDescending(), latest.map { it.string("endedAt") })
        val theirs = history(brock, 1)
        assertEquals(9 to 13, theirs.int("wins") to theirs.int("losses"))
        assertEquals("false", theirs.getValue("latest").jsonArray.first().jsonObject["won"].toString())

        for (stranger in listOf("3", "1", "nobody")) {
            assertEquals(HttpStatusCode.NotFound, get(ash, "/api/friends/$stranger/battles").status)
        }
    }

    @Test
    fun `the history needs a session`() = withApi {
        assertEquals(HttpStatusCode.Unauthorized, client.get("/api/friends/2/battles").status)
    }

    /** The experience that leaves a species just before the next level. */
    private fun almostNext(species: Int, level: Int) = Pokedex.experienceToNext(species, level, 0) - 1

    private fun member(
        userId: Int,
        slot: Int,
        species: Int,
        level: Int,
        ability: String,
        moves: String,
        experience: Int = 0,
    ) = "($userId, $species, $slot, $level, $experience, 'hardy', '$ability', '$moves')"

    private fun Live.teams(vararg members: List<String>) {
        sql("DELETE FROM pokemon_copies")
        sql(
            "INSERT INTO pokemon_copies (user_id, pokemon_id, team_slot, level, experience, nature, ability, moves) " +
                "VALUES ${members.flatMap { it }.joinToString()}",
        )
    }

    /** A whole normal battle; answers how each one was told that it ended. */
    private suspend fun Live.play(): List<JsonObject> {
        val room = openBattle()
        val (one, two) = enter(ash, room) to enter(brock, room)
        return fightOut(one to one.until("battle"), two to two.until("battle"))
    }

    /** The same move each turn until the battle is called off. */
    private suspend fun insist(socket: Socket, id: String) {
        var version = 1
        while (true) {
            socket.say(actionText(version, move(id)))
            var told = socket.next()
            while (told.string("type") == "error") told = socket.next()
            if (told.string("type") == "cancelled") return
            assertNotEquals("ENDED", told.view.string("phase"))
            version = told.int("version")
        }
    }

    /** Everything that a held copy is refused; the gift is taken back, so it can be released at the end. */
    private suspend fun Live.uses(copyId: Long): List<Int> {
        val training = """{"points":[1,0,0,0,0,0],"moves":["lick",null,null,null],"nature":"hardy","ability":"levitate"}"""
        val statuses = mutableListOf(
            api.postJson("/api/captures/copies/$copyId/training", training, ash).status.value,
            putJson(ash, "/api/captures/copies/$copyId/protected", """{"protected":true}""").status.value,
            putJson(ash, "/api/captures/copies/$copyId/protected", """{"protected":false}""").status.value,
        )
        val gift = api.postJson("/api/friends/2/gifts", """{"copyId":$copyId}""", ash)
        statuses += gift.status.value
        if (gift.status == HttpStatusCode.Created) delete("/api/friends/gifts/${gift.jsonObject().long("id")}")
        val trade = api.postJson("/api/friends/2/trades", """{"copyId":$copyId,"pokemonId":25}""", ash)
        statuses += trade.status.value
        if (trade.status == HttpStatusCode.Created) delete("/api/friends/trades/${trade.jsonObject().long("id")}")
        statuses += api.postJson("/api/idle/farm/workers", """{"copyIds":[$copyId]}""", ash).status.value
        delete("/api/idle/farm/workers/$copyId")
        statuses += putJson(ash, "/api/captures/team", """{"copyIds":[$copyId]}""").status.value
        statuses += api.postJson("/api/captures/copies/release", """{"copyIds":[$copyId]}""", ash).status.value
        // Released already when it could be
        if (statuses.last() == 409) statuses += delete("/api/captures/copies/$copyId").status.value else statuses += 204
        return statuses
    }

    private suspend fun Live.delete(path: String) = client.delete(path) { bearerAuth(ash) }

    private suspend fun Live.get(token: String, path: String): HttpResponse = client.get(path) { bearerAuth(token) }

    private suspend fun Live.putJson(token: String, path: String, body: String) = client.put(path) {
        bearerAuth(token)
        contentType(ContentType.Application.Json)
        setBody(body)
    }

    private suspend fun Live.history(token: String, friend: Int) =
        get(token, "/api/friends/$friend/battles").jsonObject()

    private suspend fun Live.copies(token: String) = get(token, "/api/captures/copies").jsonObject().copies()

    private suspend fun Live.money(token: String) = get(token, "/api/wallet").jsonObject().long("pokedollars")

    private suspend fun Live.points(token: String) = get(token, "/api/reputation").jsonObject().int("points")
}
