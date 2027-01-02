package dev.pokegame.daycare

import dev.pokegame.support.copies
import dev.pokegame.support.describe
import dev.pokegame.support.giveCopies
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.server.testing.ApplicationTestBuilder
import javax.sql.DataSource

internal fun DataSource.run(sql: String) {
    connection.use { connection -> connection.createStatement().use { it.execute(sql) } }
}

internal fun DataSource.strings(sql: String): List<String> = connection.use { connection ->
    connection.createStatement().use { statement ->
        statement.executeQuery(sql).use { buildList { while (it.next()) add(it.getString(1) ?: "") } }
    }
}

/** As if every account had bought those upgrades of the shiny token shop */
internal fun DataSource.grant(vararg upgrades: String) = upgrades.forEach {
    run(
        """INSERT INTO shiny_upgrades (user_id, upgrade_id, bought_at)
        SELECT id, '$it', now() FROM users ON CONFLICT DO NOTHING""",
    )
}

/** Gives the account copies of those species, and answers the ids of the ones added */
internal suspend fun ApplicationTestBuilder.give(token: String, vararg species: Int): List<Long> =
    giveCopies(token, species.toList()).copies().map { it.long("id") }.sorted().takeLast(species.size)

internal suspend fun ApplicationTestBuilder.daycare(token: String?) =
    client.get("/api/daycare") { token?.let { bearerAuth(it) } }.describe()

internal suspend fun ApplicationTestBuilder.leave(token: String?, vararg copyIds: Long) =
    postJson("/api/daycare/pairs", """{"copyIds":${copyIds.toList()}}""", token).describe()

internal suspend fun ApplicationTestBuilder.takeBack(token: String?, pairId: String) =
    client.delete("/api/daycare/pairs/$pairId") { token?.let { bearerAuth(it) } }.describe()

internal suspend fun ApplicationTestBuilder.hatch(token: String?, pairId: String) =
    postJson("/api/daycare/pairs/$pairId/hatch", "", token).describe()

internal suspend fun ApplicationTestBuilder.copiesOf(token: String) =
    client.get("/api/captures/copies") { bearerAuth(token) }.jsonObject().copies()

/** "stage wins/needed" of each couple, in the order of their places */
internal fun DataSource.progress(): List<String> = strings(
    """SELECT CASE WHEN e.pair_id IS NULL THEN 'breeding ' || p.wins || '/3'
        WHEN e.wins < e.battles_needed THEN 'incubating ' || e.wins || '/' || e.battles_needed
        ELSE 'ready ' || e.wins || '/' || e.battles_needed END
    FROM daycare_pairs p LEFT JOIN daycare_eggs e ON e.pair_id = p.id ORDER BY p.user_id, p.slot""",
)
