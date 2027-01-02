package dev.pokegame.daycare

import dev.pokegame.friends.Live
import dev.pokegame.friends.answerChallenge
import dev.pokegame.friends.arrive
import dev.pokegame.friends.battles
import dev.pokegame.friends.challenge
import dev.pokegame.friends.openBattle
import dev.pokegame.friends.saveTeam
import dev.pokegame.support.describe
import dev.pokegame.support.jsonObject
import dev.pokegame.support.string
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import kotlin.test.Test
import kotlin.test.assertTrue

/** A couple of Ash (1) and one of Brock (2), in their Boxes */
private fun Live.couples() = listOf(1, 2).forEach { user ->
    sql(
        """INSERT INTO pokemon_copies (user_id, pokemon_id, box_number, box_slot, level, nature, ability, moves, gender)
        VALUES ($user, 4, 1, 10, 5, 'hardy', 'blaze', 'scratch', 'female'), ($user, 132, 1, 11, 5, 'hardy', 'limber', 'transform', NULL)""",
    )
    sql(
        """INSERT INTO daycare_pairs (user_id, slot, first_copy_id, second_copy_id)
        SELECT $user, 1, min(id), max(id) FROM pokemon_copies WHERE user_id = $user AND box_number = 1""",
    )
}

private suspend fun Live.wins(token: String, wins: Int) {
    val daycare = client.get("/api/daycare") { bearerAuth(token) }.describe()
    assertTrue(""""wins":$wins,""" in daycare, daycare)
}

class DaycareFriendBattlesTest {
    @Test
    fun `only the winner of a battle between friends gets closer to an egg`() = battles {
        couples()
        openBattle()
            .let { room -> arrive(room) }
            .let { (_, two) ->
                two.say("""{"type":"forfeit"}""")
                two.until("battle")
            }

        wins(ash, 1)
        wins(brock, 0)
    }

    @Test
    fun `an even battle between friends counts too`() = battles {
        couples()
        val (mine, theirs) = saveTeam(ash) to saveTeam(brock, first = 143)
        val id = challenge(ash, 2, """{"mode":"even","teamId":$mine}""").jsonObject().string("id")
        val room = answerChallenge(brock, id, "accept", """{"teamId":$theirs}""").jsonObject().string("room")
        val (_, two) = arrive(room)
        two.say("""{"type":"forfeit"}""")
        two.until("battle")

        wins(ash, 1)
        wins(brock, 0)
    }
}
