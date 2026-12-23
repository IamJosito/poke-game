package dev.pokegame.friends

import dev.pokegame.support.bool
import dev.pokegame.support.int
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.support.string
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.statement.HttpResponse
import io.ktor.http.HttpStatusCode
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlin.test.assertEquals

internal const val NORMAL = """{"mode":"normal"}"""

/** In a normal battle Ash (1) fights with a Haunter and Brock (2) with a Pikachu, both of level 20. */
internal fun battles(times: LiveTimes = LiveTimes(), block: suspend Live.() -> Unit) = live(times) {
    sql("DELETE FROM pokemon_copies")
    sql(copyInTeam(1, 93, "levitate", "lick,tackle") + ";" + copyInTeam(2, 25, "static", "tackle,thunder-shock"))
    block()
}

internal fun copyInTeam(userId: Long, species: Int, ability: String, moves: String = "tackle") = """
    INSERT INTO pokemon_copies (user_id, pokemon_id, team_slot, level, nature, ability, moves)
    VALUES ($userId, $species, 0, 20, 'hardy', '$ability', '$moves')
"""

internal suspend fun Live.challenge(token: String, friend: Any, body: String = NORMAL) =
    api.postJson("/api/friends/$friend/challenges", body, token)

internal suspend fun Live.answerChallenge(token: String, id: String, how: String, body: String = "{}"): HttpResponse =
    api.postJson("/api/friends/challenges/$id/$how", body, token)

internal suspend fun Live.inbox(token: String): JsonObject =
    client.get("/api/friends/inbox") { bearerAuth(token) }.jsonObject()

internal suspend fun Live.challenges(token: String) =
    inbox(token).getValue("challenges").jsonArray.map { it.jsonObject }

internal suspend fun Live.answers(token: String) =
    situation(token).getValue("answers").jsonArray.map { it.jsonObject }

/** Ash challenges Brock to a normal battle, who accepts. */
internal suspend fun Live.openBattle(): String {
    val id = challenge(ash, 2).jsonObject().string("id")
    return answerChallenge(brock, id, "accept").jsonObject().string("room")
}

/** Both are in it, and it has begun. */
internal suspend fun Live.arrive(room: String): Pair<Socket, Socket> {
    val both = enter(ash, room) to enter(brock, room)
    both.toList().forEach { it.until("battle") }
    return both
}

internal suspend fun Live.saveTeam(token: String, first: Int = 149): Long {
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

internal fun move(id: String) = """{"type":"move","move":"$id"}"""

internal fun actionText(version: Int, action: String) = """{"type":"act","version":$version,"action":$action}"""

/** Does something that is not possible, and answers why. */
internal suspend fun Socket.act(version: Int, action: String): String {
    say(actionText(version, action))
    return until("error").string("code")
}

internal val JsonObject.view get() = getValue("view").jsonObject

internal fun JsonObject.side(name: String) = view.getValue(name).jsonObject

/** The species and the level of each one. */
internal fun JsonObject.members(name: String) =
    side(name).getValue("members").jsonArray.map { it.jsonObject.int("pokemonId") to it.jsonObject.int("level") }

internal fun JsonObject.events() = getValue("events").jsonArray.map { it.jsonObject }

internal fun JsonObject.movesOf(side: String) =
    events().filter { it.string("type") == "move" && it.string("side") == side }.map { it.string("move") }

/** Each one does the first thing they can until it is over; answers how each one is told that it ended. */
internal suspend fun fightOut(vararg from: Pair<Socket, JsonObject>): List<JsonObject> {
    var now = from.toList()
    repeat(300) {
        if (now.all { (_, battle) -> battle.view.string("phase") == "ENDED" }) return now.map { it.second }
        now.forEach { (socket, battle) ->
            if (battle.view.bool("choosing")) socket.say(actionText(battle.int("version"), firstChoice(battle)))
        }
        now = now.map { (socket, _) -> socket to socket.until("battle") }
    }
    error("it never ended")
}

internal fun firstChoice(battle: JsonObject): String {
    val side = battle.side("player")
    val members = side.getValue("members").jsonArray.map { it.jsonObject }
    if (battle.view.string("phase") == "REPLACING") {
        return """{"type":"switch","index":${members.indexOfFirst { it.int("hp") > 0 }}}"""
    }
    val moves = members[side.int("active")].getValue("moves").jsonArray.map { it.jsonObject }
    return move(moves.firstOrNull { !it.bool("disabled") }?.string("id") ?: "struggle")
}
