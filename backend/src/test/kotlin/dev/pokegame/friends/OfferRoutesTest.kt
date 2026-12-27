package dev.pokegame.friends

import dev.pokegame.captures.saveBattleProgress
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.promoteLocalAdmins
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.TestClock
import dev.pokegame.support.bool
import dev.pokegame.support.copies
import dev.pokegame.support.describe
import dev.pokegame.support.int
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.string
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Ash is user 1 and Brock is user 2, and they are friends. */
class OfferRoutesTest {
    private val clock = TestClock()

    @Test
    fun `every trade and gift route needs a session`() = withApi(clock) {
        val copy = """{"copyId":1}"""
        val answers = listOf(
            postJson("/api/friends/2/trades", """{"copyId":1,"pokemonId":25}"""),
            postJson("/api/friends/2/gifts", copy),
            postJson("/api/friends/trades/1/accept", copy),
            client.post("/api/friends/gifts/1/accept"),
            client.post("/api/friends/trades/1/reject"),
            client.post("/api/friends/gifts/1/reject"),
            client.delete("/api/friends/trades/1"),
            client.delete("/api/friends/gifts/1"),
        )
        assertEquals(List(8) { HttpStatusCode.Unauthorized }, answers.map { it.status })
    }

    @Test
    fun `a trade swaps the copies as they are, each in the slot of the other`() = friends { db, ash, brock ->
        val mine = giveCopy(db, 1, 93, box = 2, slot = 7, more = HAUNTER)
        val theirs = giveCopy(db, 2, 25, box = 3, slot = 4)
        val before = copy(ash, mine)

        val sent = trade(ash, mine, 25)

        assertEquals(HttpStatusCode.Created, sent.status)
        val offer = sent.jsonObject()
        assertEquals("brock", offer.getValue("to").jsonObject.string("username"))
        assertEquals(25, offer.int("wantedPokemonId"))
        val inbox = inbox(brock)
        assertEquals(1, inbox.int("count"))
        val received = inbox.getValue("trades").jsonArray.single().jsonObject
        assertEquals("ash", received.getValue("from").jsonObject.string("username"))
        val pokemon = received.getValue("pokemon").jsonObject
        assertEquals(listOf(93, 31), listOf(pokemon.int("pokemonId"), pokemon.int("level")))
        assertTrue(pokemon.bool("shiny"))
        assertEquals(clock.instant().toString(), received.string("createdAt"))
        // Those sent do not count for the badge
        assertEquals(0, inbox(ash).int("count"))
        assertEquals(offer.long("id"), inbox(ash).getValue("sent").jsonArray.single().jsonObject.long("id"))

        val accepted = acceptTrade(brock, received.long("id"), theirs)

        assertEquals(HttpStatusCode.OK, accepted.status)
        val body = accepted.jsonObject()
        assertEquals(93, body.int("evolvedFrom"))
        val arrived = body.getValue("copy").jsonObject
        assertEquals(94, arrived.int("pokemonId"))
        assertEquals("cursed-body", arrived.string("ability"))
        assertEquals(listOf(3, 4), listOf(arrived.int("box"), arrived.int("slot")))
        // All the rest is the same
        val changed = setOf("pokemonId", "ability", "box", "slot", "stats", "reserved", "currentTrainer")
        assertEquals(before - changed, arrived - changed)
        assertEquals("gary", arrived.string("originalTrainer"))
        assertEquals("brock", arrived.string("currentTrainer"))
        assertEquals("false", arrived["reserved"].toString())

        assertEquals(arrived, copy(brock, mine))
        val back = copy(ash, theirs)
        assertEquals(listOf(25, 2, 7), listOf(back.int("pokemonId"), back.int("box"), back.int("slot")))
        assertEquals(listOf(1, 1), listOf(copies(ash).size, copies(brock).size))
        assertEquals(0, inbox(brock).int("count"))
        assertEquals(0, inbox(ash).getValue("sent").jsonArray.size)

        val notice = notices(ash).single()
        assertEquals("TRADE_ACCEPTED", notice.string("kind"))
        assertEquals("brock", notice.string("username"))
        assertEquals(2, notice.long("friendId"))
        assertEquals(25, notice.int("pokemonId"))
        assertEquals(JsonNull, notice["evolvedTo"])
        assertEquals(emptyList(), notices(brock))
    }

    @Test
    fun `the copy sent back evolves too, and the notice says so`() = friends { db, ash, brock ->
        for ((from, to) in listOf(64 to 65, 67 to 68, 75 to 76, 93 to 94)) {
            val mine = giveCopy(db, 1, 25, slot = from % 30)
            val theirs = giveCopy(db, 2, from, slot = from % 30, more = "ability" to "'${ABILITIES.getValue(from)}'")
            val offer = trade(ash, mine, from).jsonObject().long("id")

            val answer = acceptTrade(brock, offer, theirs).jsonObject()

            assertEquals(JsonNull, answer["evolvedFrom"])
            assertEquals(to, copy(ash, theirs).int("pokemonId"))
            val notice = notices(ash).last()
            assertEquals(listOf(from, to), listOf(notice.int("pokemonId"), notice.int("evolvedTo")))
        }
    }

    @Test
    fun `a gift goes to the first free slot and does not evolve`() = friends { db, ash, brock ->
        val spare = keepOne(db, 1)
        val gift = giveCopy(db, 1, 93, box = 5, slot = 9)
        giveCopy(db, 2, 1, slot = 0)
        val money = client.get("/api/wallet") { bearerAuth(brock) }.jsonObject().long("pokedollars")

        val sent = gift(ash, gift)
        assertEquals(HttpStatusCode.Created, sent.status)
        assertEquals(JsonNull, sent.jsonObject()["wantedPokemonId"])
        val inbox = inbox(brock)
        assertEquals(1, inbox.int("count"))
        assertEquals(0, inbox.getValue("trades").jsonArray.size)
        val id = inbox.getValue("gifts").jsonArray.single().jsonObject.long("id")
        val accepted = post(brock, "/api/friends/gifts/$id/accept")

        assertEquals(HttpStatusCode.OK, accepted.status)
        assertEquals(JsonNull, accepted.jsonObject()["evolvedFrom"])
        val copy = copy(brock, gift)
        assertEquals(listOf(93, 1, 1), listOf(copy.int("pokemonId"), copy.int("box"), copy.int("slot")))
        assertEquals(listOf(spare), copies(ash).map { it.long("id") })
        val notice = notices(ash).single()
        assertEquals("GIFT_ACCEPTED", notice.string("kind"))
        assertEquals(93, notice.int("pokemonId"))
        // A species they did not have pays nothing
        assertEquals(money, client.get("/api/wallet") { bearerAuth(brock) }.jsonObject().long("pokedollars"))
        assertEquals(HttpStatusCode.NotFound, post(brock, "/api/friends/gifts/$id/accept").status)
    }

    @Test
    fun `with the Boxes full a gift goes on waiting, but a trade fits`() = friends { db, ash, brock ->
        val present = giveCopy(db, 1, 7, slot = 0)
        val offered = giveCopy(db, 1, 4, slot = 1)
        fillBoxes(db, 2)
        val gift = gift(ash, present).jsonObject().long("id")

        val full = post(brock, "/api/friends/gifts/$gift/accept")

        assertEquals(HttpStatusCode.Conflict, full.status)
        assertEquals("BOXES_FULL", full.jsonObject().string("code"))
        assertEquals(1, inbox(brock).int("count"))
        assertTrue(copy(ash, present).bool("reserved"))

        val trade = trade(ash, offered, 19).jsonObject().long("id")
        val theirs = copies(brock).first().long("id")
        assertEquals(HttpStatusCode.OK, acceptTrade(brock, trade, theirs).status)
        delete(db, theirs = copies(brock).last().long("id"))
        assertEquals(HttpStatusCode.OK, post(brock, "/api/friends/gifts/$gift/accept").status)
    }

    @Test
    fun `a unique legendary may be received again, by gift and by trade`() = friends { db, ash, brock ->
        val spare = keepOne(db, 1)
        giveCopy(db, 2, 150, slot = 0)
        val gift = giveCopy(db, 1, 150, slot = 0)
        assertEquals(HttpStatusCode.OK, post(brock, "/api/friends/gifts/${gift(ash, gift).jsonObject().long("id")}/accept").status)
        assertEquals(listOf(150, 150), copies(brock).map { it.int("pokemonId") })

        // One Mew for another
        val mine = giveCopy(db, 1, 151, slot = 1)
        val theirs = giveCopy(db, 2, 151, slot = 5)
        assertEquals(HttpStatusCode.OK, acceptTrade(brock, trade(ash, mine, 151).jsonObject().long("id"), theirs).status)
        assertEquals(setOf(spare, theirs), copies(ash).map { it.long("id") }.toSet())
    }

    @Test
    fun `only a friend is sent something, and only a copy that is free`() = friends { db, ash, brock ->
        registerAndGetToken("misty")
        val free = giveCopy(db, 1, 1, slot = 0)
        val locked = giveCopy(db, 1, 1, slot = 1, more = "protected" to "true")
        val working = giveCopy(db, 1, 1, slot = 2)
        postJson("/api/idle/farm/workers", """{"copyIds":[$working]}""", ash)
        val team = giveCopy(db, 1, 1, slot = 3)
        put(ash, "/api/captures/team", """{"copyIds":[$team]}""")
        val foreign = giveCopy(db, 2, 1, slot = 0)

        for (friend in listOf("3", "1", "99", "nope")) {
            assertEquals(HttpStatusCode.NotFound, gift(ash, free, friend).status)
            assertEquals(HttpStatusCode.NotFound, trade(ash, free, 25, friend).status)
        }
        assertEquals(HttpStatusCode.BadRequest, trade(ash, free, 999999).status)
        assertEquals(HttpStatusCode.BadRequest, trade(ash, free, 0).status)
        for (copyId in listOf(locked, working, team, foreign, 999)) {
            val answer = gift(ash, copyId)
            assertEquals(HttpStatusCode.Conflict, answer.status)
            assertEquals("COPY_NOT_AVAILABLE", answer.jsonObject().string("code"))
            assertEquals(HttpStatusCode.Conflict, trade(ash, copyId, 25).status)
        }
        assertEquals(HttpStatusCode.Created, gift(ash, free).status)
        // Reserved already
        assertEquals(HttpStatusCode.Conflict, gift(ash, free).status)
        assertEquals(HttpStatusCode.Conflict, trade(ash, free, 25).status)
        assertEquals(1, inbox(brock).int("count"))
    }

    @Test
    fun `a trade is accepted only with a free copy of the species asked for`() = friends { db, ash, brock ->
        val mine = giveCopy(db, 1, 93, slot = 0)
        val offer = trade(ash, mine, 25).jsonObject().long("id")
        val other = giveCopy(db, 2, 26, slot = 0)
        val locked = giveCopy(db, 2, 25, slot = 1, more = "protected" to "true")

        for (copyId in listOf(other, locked, mine, 999)) {
            val answer = acceptTrade(brock, offer, copyId)
            assertEquals(HttpStatusCode.Conflict, answer.status)
            assertEquals("COPY_NOT_AVAILABLE", answer.jsonObject().string("code"))
        }
        assertEquals(1, inbox(brock).int("count"))
        assertEquals(emptyList(), notices(ash))
    }

    @Test
    fun `each side answers only what is theirs, and as what it is`() = friends { db, ash, brock ->
        keepOne(db, 1)
        val gift = gift(ash, giveCopy(db, 1, 1, slot = 0)).jsonObject().long("id")
        val trade = trade(ash, giveCopy(db, 1, 4, slot = 1), 25).jsonObject().long("id")
        val pikachu = giveCopy(db, 2, 25, slot = 0)

        val refused = listOf(
            // Who sent it does not answer it
            post(ash, "/api/friends/gifts/$gift/accept"),
            post(ash, "/api/friends/gifts/$gift/reject"),
            acceptTrade(ash, trade, pikachu),
            // Who received it does not cancel it
            delete(brock, "/api/friends/gifts/$gift"),
            delete(brock, "/api/friends/trades/$trade"),
            // A gift is not a trade
            acceptTrade(brock, gift, pikachu),
            post(brock, "/api/friends/gifts/$trade/accept"),
            post(brock, "/api/friends/trades/$gift/reject"),
            delete(ash, "/api/friends/trades/$gift"),
            post(brock, "/api/friends/gifts/nope/accept"),
            post(brock, "/api/friends/gifts/nope/reject"),
            acceptTrade(brock, "nope", pikachu),
            delete(ash, "/api/friends/gifts/nope"),
        )

        assertEquals(List(refused.size) { HttpStatusCode.NotFound }, refused.map { it.status })
        assertEquals(2, inbox(brock).int("count"))
    }

    @Test
    fun `a reserved copy cannot be used until it is cancelled or rejected`() = friends { db, ash, brock ->
        keepOne(db, 1)
        val copyId = giveCopy(db, 1, 1, slot = 0)
        update(
            db,
            "INSERT INTO wallets (user_id, pokedollars) VALUES (1, 100000) " +
                "ON CONFLICT (user_id) DO UPDATE SET pokedollars = 100000",
        )
        val training = """{"points":[1,0,0,0,0,0],"moves":["tackle",null,null,null],"nature":"hardy","ability":"overgrow"}"""
        suspend fun uses() = listOf(
            postJson("/api/captures/copies/$copyId/training", training, ash),
            put(ash, "/api/captures/copies/$copyId/protected", """{"protected":true}"""),
            put(ash, "/api/captures/copies/$copyId/protected", """{"protected":false}"""),
            put(ash, "/api/captures/team", """{"copyIds":[$copyId]}"""),
            put(ash, "/api/captures/team", """{"copyIds":[]}"""),
            postJson("/api/idle/farm/workers", """{"copyIds":[$copyId]}""", ash),
            delete(ash, "/api/idle/farm/workers/$copyId"),
        ).map { it.status.value }
        suspend fun releases() = listOf(
            postJson("/api/captures/copies/release", """{"copyIds":[$copyId]}""", ash),
            delete(ash, "/api/captures/copies/$copyId"),
        ).map { it.status.value }

        val gift = gift(ash, copyId).jsonObject().long("id")
        assertTrue(copy(ash, copyId).bool("reserved"))
        // Leaving the team empty changes nothing, and it was not working
        assertEquals(listOf(409, 409, 409, 409, 200, 409, 404), uses())
        assertEquals(listOf(409, 409), releases())

        assertEquals(HttpStatusCode.NoContent, delete(ash, "/api/friends/gifts/$gift").status)
        assertEquals(0, inbox(brock).int("count"))
        assertEquals(emptyList(), notices(ash))
        assertEquals("false", copy(ash, copyId)["reserved"].toString())
        assertEquals(listOf(200, 200, 200, 200, 200, 200, 200), uses())

        val trade = trade(ash, copyId, 25).jsonObject().long("id")
        assertEquals(listOf(409, 409), releases())
        assertEquals(HttpStatusCode.NoContent, post(brock, "/api/friends/trades/$trade/reject").status)
        val notice = notices(ash).single()
        assertEquals("TRADE_REJECTED", notice.string("kind"))
        assertEquals(1, notice.int("pokemonId"))

        val again = gift(ash, copyId).jsonObject().long("id")
        assertEquals(HttpStatusCode.NoContent, post(brock, "/api/friends/gifts/$again/reject").status)
        assertEquals("GIFT_REJECTED", notices(ash).last().string("kind"))
        assertEquals(HttpStatusCode.OK, delete(ash, "/api/captures/copies/$copyId").status)
    }

    @Test
    fun `nobody gives away their last Pokémon, but it can be traded`() = friends { db, ash, brock ->
        val last = """409 {"error":"An account cannot be left with no Pokémon","code":"LAST_POKEMON"}"""
        val first = giveCopy(db, 1, 1, slot = 0)
        assertEquals(last, gift(ash, first).describe())
        assertEquals(0, inbox(brock).int("count"))

        // What waits for an answer counts as gone
        val second = giveCopy(db, 1, 4, slot = 1)
        val offer = gift(ash, first).jsonObject().long("id")
        assertEquals(last, gift(ash, second).describe())
        assertEquals(last, delete(ash, "/api/captures/copies/$second").describe())
        assertEquals(last, postJson("/api/captures/copies/release", """{"copyIds":[$second]}""", ash).describe())

        // The other one is gone since the gift was sent
        update(db, "DELETE FROM pokemon_copies WHERE id = $second")
        assertEquals(last, post(brock, "/api/friends/gifts/$offer/accept").describe())
        assertEquals(listOf(first), copies(ash).map { it.long("id") })
        assertEquals(1, inbox(brock).int("count"))

        assertEquals(HttpStatusCode.NoContent, delete(ash, "/api/friends/gifts/$offer").status)
        val theirs = giveCopy(db, 2, 25, slot = 0)
        val trade = trade(ash, first, 25)
        assertEquals(HttpStatusCode.Created, trade.status)
        assertEquals(HttpStatusCode.OK, acceptTrade(brock, trade.jsonObject().long("id"), theirs).status)
        assertEquals(listOf(theirs), copies(ash).map { it.long("id") })
    }

    @Test
    fun `accepting twice at once moves the copies once`() = friends { db, ash, brock ->
        repeat(5) { round ->
            val mine = giveCopy(db, 1, 1, box = 2, slot = round)
            val first = giveCopy(db, 2, 25, box = 2, slot = round)
            val second = giveCopy(db, 2, 25, box = 3, slot = round)
            val offer = trade(ash, mine, 25).jsonObject().long("id")

            val answers = coroutineScope {
                listOf(first, second).map { async { acceptTrade(brock, offer, it).status.value } }.awaitAll()
            }

            assertEquals(listOf(200, 404), answers.sorted())
            assertEquals(1, copies(ash).count { it.long("id") in listOf(first, second) })
            assertEquals(1, copies(brock).count { it.long("id") in listOf(first, second) })
            assertEquals(1, copies(brock).count { it.long("id") == mine })
        }
        assertEquals(listOf(5, 10), listOf(copies(ash).size, copies(brock).size))
    }

    @Test
    fun `accepting while the other cancels never loses nor repeats a copy`() = friends { db, ash, brock ->
        keepOne(db, 1)
        repeat(8) { round ->
            val gift = giveCopy(db, 1, 1, box = 2, slot = round)
            val offer = gift(ash, gift).jsonObject().long("id")

            val (accepted, cancelled) = coroutineScope {
                listOf(
                    async { post(brock, "/api/friends/gifts/$offer/accept").status.value },
                    async { delete(ash, "/api/friends/gifts/$offer").status.value },
                ).awaitAll()
            }

            assertTrue((accepted to cancelled) in listOf(200 to 404, 404 to 204), "$accepted $cancelled")
            assertEquals(accepted == 200, copies(brock).any { it.long("id") == gift })
            assertEquals(cancelled == 204, copies(ash).any { it.long("id") == gift })
        }
    }

    @Test
    fun `two trades crossed for the same copies move each one once`() = friends { db, ash, brock ->
        val bulbasaur = giveCopy(db, 1, 1, slot = 0)
        val pikachu = giveCopy(db, 2, 25, slot = 0)
        val spare = giveCopy(db, 2, 25, slot = 1)
        val offer = trade(ash, bulbasaur, 25).jsonObject().long("id")
        // Brock offers the copy he could answer with
        assertEquals(HttpStatusCode.Created, postJson("/api/friends/1/trades", """{"copyId":$pikachu,"pokemonId":1}""", brock).status)

        assertEquals(HttpStatusCode.Conflict, acceptTrade(brock, offer, pikachu).status)
        assertEquals(HttpStatusCode.OK, acceptTrade(brock, offer, spare).status)
        assertEquals(listOf(spare), copies(ash).map { it.long("id") })
        assertEquals(setOf(bulbasaur, pikachu), copies(brock).map { it.long("id") }.toSet())
    }

    @Test
    fun `removing a friend cancels what waits between the two only`() = friends { db, ash, brock ->
        keepOne(db, 1)
        val misty = registerAndGetToken("misty")
        postJson("/api/friends/requests", """{"username":"misty"}""", ash)
        postJson("/api/friends/requests", """{"username":"ash"}""", misty)
        val mine = giveCopy(db, 1, 1, slot = 0)
        val kept = giveCopy(db, 1, 4, slot = 1)
        val theirs = giveCopy(db, 2, 7, slot = 0)
        gift(ash, mine)
        gift(ash, kept, "3")
        postJson("/api/friends/1/trades", """{"copyId":$theirs,"pokemonId":1}""", brock)

        assertEquals(HttpStatusCode.NoContent, delete(brock, "/api/friends/1").status)

        assertEquals(0, inbox(ash).int("count") + inbox(brock).int("count"))
        assertEquals(listOf(false, true), listOf(mine, kept).map { copy(ash, it).bool("reserved") })
        assertEquals(false, copy(brock, theirs).bool("reserved"))
        assertEquals(1, inbox(misty).int("count"))
    }

    @Test
    fun `an admin reset cancels what the account sent and received`() = friends { db, ash, brock ->
        val mine = giveCopy(db, 1, 1, slot = 0)
        val theirs = giveCopy(db, 2, 7, slot = 0)
        gift(ash, mine)
        postJson("/api/friends/1/trades", """{"copyId":$theirs,"pokemonId":1}""", brock)
        // An answer not read yet tells about what is gone
        val answered = postJson("/api/friends/1/gifts", """{"copyId":${giveCopy(db, 2, 4, slot = 1)}}""", brock)
        post(ash, "/api/friends/gifts/${answered.jsonObject().long("id")}/reject")
        promoteLocalAdmins(db, "ash")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", ash)

        assertEquals(HttpStatusCode.NoContent, post(ash, "/api/admin/users/2/reset").status)

        assertEquals(0, inbox(ash).int("count") + inbox(brock).int("count"))
        assertEquals(0, inbox(ash).getValue("sent").jsonArray.size)
        assertEquals("false", copy(ash, mine)["reserved"].toString())
        assertEquals(emptyList(), copies(brock))
        assertEquals(listOf("RESET"), notices(brock).map { it.string("kind") })
    }

    @Test
    fun `an admin takes away the copies that are not reserved`() = friends { db, ash, _ ->
        val reserved = giveCopy(db, 1, 19, slot = 1)
        giveCopy(db, 1, 19, slot = 0)
        gift(ash, reserved)
        promoteLocalAdmins(db, "ash")
        postJson("/api/admin/confirm", """{"password":"$TEST_PASSWORD"}""", ash)

        val removed = postJson(
            "/api/admin/users/1/batch",
            """{"operation":"remove","resources":[{"pokemonId":19,"shiny":false,"quantity":2}]}""",
            ash,
        )

        assertEquals(HttpStatusCode.OK, removed.status)
        assertEquals(listOf(reserved), copies(ash).map { it.long("id") })
    }

    @Test
    fun `a battle that started before does not change a copy reserved or evolved since`() = friends { db, ash, brock ->
        keepOne(db, 2)
        val copyId = giveCopy(db, 1, 93, slot = 0, more = HAUNTER)
        fun endBattle() = transaction(Database.connect(db)) { saveBattleProgress(1, copyId, 93, 93, 40, 7, null) }
        val before = copy(ash, copyId)
        val offer = trade(ash, copyId, 25).jsonObject().long("id")
        endBattle()
        assertEquals(before - "reserved", copy(ash, copyId) - "reserved")

        // Back to Ash, evolved
        acceptTrade(brock, offer, giveCopy(db, 2, 25, slot = 0))
        val back = postJson("/api/friends/1/gifts", """{"copyId":$copyId}""", brock).jsonObject().long("id")
        assertEquals(HttpStatusCode.OK, post(ash, "/api/friends/gifts/$back/accept").status)
        endBattle()
        val now = copy(ash, copyId)
        assertEquals(listOf(94, 31), listOf(now.int("pokemonId"), now.int("level")))
    }

    @Test
    fun `those that evolve when traded, also into one of another generation, and no other`() {
        val firstGeneration = listOf(64 to 65, 67 to 68, 75 to 76, 93 to 94)
        // Poliwhirl, Slowpoke, Onix, Seadra, Scyther and Porygon, which ask for an item in the official games
        val secondGeneration = listOf(61 to 186, 79 to 199, 95 to 208, 117 to 230, 123 to 212, 137 to 233)
        // Feebas, Rhydon, Electabuzz, Magmar, Porygon2, Dusclops, Boldore, Gurdurr, Karrablast and Shelmet
        val laterGenerations = listOf(
            349 to 350, 112 to 464, 125 to 466, 126 to 467, 233 to 474, 356 to 477, 525 to 526, 533 to 534, 588 to 589, 616 to 617,
        )
        for ((from, to) in firstGeneration + secondGeneration + laterGenerations) {
            assertEquals(listOf(to), tradeEvolutionsOf(from), "$from")
        }
        // Clamperl, which asks for a different item for each one, into any of them
        assertEquals(listOf(367, 368), tradeEvolutionsOf(366))

        val known = Pokedex.species.filter { it.evolution?.trigger == "trade" }.map { it.evolution!!.from }.toSet()
        assertTrue(Pokedex.species.filter { it.id !in known }.all { tradeEvolutionsOf(it.id).isEmpty() })
        assertEquals(emptyList(), tradeEvolutionsOf(133))
    }

    @Test
    fun `a trade makes evolve into the second generation, whatever it holds`() = friends { db, ash, brock ->
        val evolutions = listOf(61 to 186, 79 to 199, 95 to 208, 117 to 230, 123 to 212, 137 to 233)
        evolutions.forEachIndexed { slot, (from, to) ->
            val mine = giveCopy(db, 1, from, slot = slot)
            val theirs = giveCopy(db, 2, 25, slot = slot)

            val received = acceptTrade(brock, trade(ash, mine, 25).jsonObject().long("id"), theirs).jsonObject()

            assertEquals(from, received.int("evolvedFrom"))
            assertEquals(to, copy(brock, mine).int("pokemonId"))
        }
    }

    /** A database where ash and brock are friends and have no Pokémon. */
    private fun friends(block: suspend ApplicationTestBuilder.(DataSource, ash: String, brock: String) -> Unit) =
        withApi(clock) { dataSource ->
            val ash = registerAndGetToken("ash")
            val brock = registerAndGetToken("brock")
            postJson("/api/friends/requests", """{"username":"brock"}""", ash)
            postJson("/api/friends/requests", """{"username":"ash"}""", brock)
            update(dataSource, "DELETE FROM pokemon_copies")
            block(dataSource, ash, brock)
        }

    private suspend fun ApplicationTestBuilder.trade(token: String, copyId: Long, wanted: Int, friend: String = "2") =
        postJson("/api/friends/$friend/trades", """{"copyId":$copyId,"pokemonId":$wanted}""", token)

    private suspend fun ApplicationTestBuilder.gift(token: String, copyId: Long, friend: String = "2") =
        postJson("/api/friends/$friend/gifts", """{"copyId":$copyId}""", token)

    private suspend fun ApplicationTestBuilder.acceptTrade(token: String, offer: Any, copyId: Long) =
        postJson("/api/friends/trades/$offer/accept", """{"copyId":$copyId}""", token)

    private suspend fun ApplicationTestBuilder.post(token: String, path: String): HttpResponse =
        client.post(path) { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.delete(token: String, path: String): HttpResponse =
        client.delete(path) { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.put(token: String, path: String, body: String): HttpResponse =
        client.put(path) {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody(body)
        }

    private suspend fun ApplicationTestBuilder.inbox(token: String): JsonObject =
        client.get("/api/friends/inbox") { bearerAuth(token) }.jsonObject()

    private suspend fun ApplicationTestBuilder.notices(token: String): List<JsonObject> =
        client.get("/api/notices") { bearerAuth(token) }.jsonObject().getValue("notices").jsonArray.map { it.jsonObject }

    private suspend fun ApplicationTestBuilder.copies(token: String): List<JsonObject> =
        client.get("/api/captures/copies") { bearerAuth(token) }.jsonObject().copies()

    private suspend fun ApplicationTestBuilder.copy(token: String, copyId: Long): JsonObject =
        copies(token).single { it.long("id") == copyId }

    /** One more Pokémon out of the way, as nobody can be left with none. */
    private fun keepOne(dataSource: DataSource, userId: Long): Long = giveCopy(dataSource, userId, 10, box = 20, slot = 29)

    /** A copy of [userId] with the columns of [more], as SQL; answers its id. */
    private fun giveCopy(
        dataSource: DataSource,
        userId: Long,
        species: Int,
        box: Int = 1,
        slot: Int,
        more: Any = emptyMap<String, String>(),
    ): Long {
        val extra = when (more) {
            is Pair<*, *> -> mapOf(more.first.toString() to more.second.toString())
            else -> (more as Map<*, *>).entries.associate { (column, value) -> column.toString() to value.toString() }
        }
        val columns = mapOf(
            "user_id" to "$userId",
            "pokemon_id" to "$species",
            "box_number" to "$box",
            "box_slot" to "$slot",
            "level" to "20",
            "nature" to "'hardy'",
            "ability" to "'overgrow'",
            "moves" to "'tackle'",
        ) + extra
        val sql = "INSERT INTO pokemon_copies (${columns.keys.joinToString()}) VALUES (${columns.values.joinToString()}) RETURNING id"
        return dataSource.connection.use { connection ->
            connection.createStatement().use { statement ->
                statement.executeQuery(sql).use {
                    it.next()
                    it.getLong(1)
                }
            }
        }
    }

    /** Every slot of the forty Boxes, with Rattata. */
    private fun fillBoxes(dataSource: DataSource, userId: Long) = update(
        dataSource,
        """
        INSERT INTO pokemon_copies (user_id, pokemon_id, box_number, box_slot, level, nature, ability, moves)
        SELECT $userId, 19, n / 30 + 1, n % 30, 5, 'hardy', 'run-away', 'tackle' FROM generate_series(0, 1199) n
        """,
    )

    private fun delete(dataSource: DataSource, theirs: Long) =
        update(dataSource, "DELETE FROM pokemon_copies WHERE id = $theirs")

    private fun update(dataSource: DataSource, sql: String) {
        dataSource.connection.use { connection -> connection.createStatement().use { it.executeUpdate(sql) } }
    }

    private companion object {
        val ABILITIES = mapOf(64 to "synchronize", 67 to "guts", 75 to "sturdy", 93 to "levitate")

        val HAUNTER = mapOf(
            "level" to "31",
            "experience" to "123",
            "shiny" to "true",
            "nickname" to "'Boo'",
            "nature" to "'timid'",
            "ability" to "'levitate'",
            "gender" to "'female'",
            "speed_points" to "12",
            "moves" to "'lick,hypnosis'",
            "original_trainer" to "'gary'",
        )
    }
}
