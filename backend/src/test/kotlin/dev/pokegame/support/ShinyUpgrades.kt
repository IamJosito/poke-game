package dev.pokegame.support

import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.server.testing.ApplicationTestBuilder
import javax.sql.DataSource
import kotlin.random.Random
import kotlin.test.assertTrue

/** Buys that upgrade of the shiny token shop, with tokens given just for it. */
suspend fun ApplicationTestBuilder.buyUpgrade(token: String, dataSource: DataSource, id: String) {
    val userId = client.get("/api/auth/me") { bearerAuth(token) }.jsonObject().long("id")
    dataSource.execute(
        "INSERT INTO wallets (user_id, shiny_tokens) VALUES ($userId, 100) " +
            "ON CONFLICT (user_id) DO UPDATE SET shiny_tokens = 100",
    )
    val answer = client.post("/api/shiny-shop/$id/buy") { bearerAuth(token) }.describe()
    assertTrue(answer.startsWith("200 "), answer)
}

fun DataSource.execute(sql: String) {
    connection.use { connection -> connection.createStatement().use { it.executeUpdate(sql) } }
}

/** The first column of every row, joined with commas. */
fun DataSource.column(sql: String): String = connection.use { connection ->
    connection.createStatement().executeQuery(sql).use { rows ->
        generateSequence { if (rows.next()) rows.getString(1) else null }.toList()
    }
}.joinToString()

/** The items of the first user, as `id quantity` in the order of their ids. */
fun DataSource.items(): String =
    column("SELECT item_id || ' ' || quantity FROM inventory_items WHERE user_id = 1 AND quantity > 0 ORDER BY item_id COLLATE \"C\"")

fun DataSource.giveItem(item: String, quantity: Int) = execute(
    "INSERT INTO inventory_items (user_id, item_id, quantity) VALUES (1, '$item', $quantity) " +
        "ON CONFLICT (user_id, item_id) DO UPDATE SET quantity = $quantity",
)

/** Luck that always comes up the same: every draw is [value], wrapped to the range asked for. */
class FixedRandom(var value: Int = 0) : Random() {
    override fun nextBits(bitCount: Int) = 0

    override fun nextInt(until: Int) = value % until

    override fun nextInt(from: Int, until: Int) = from + value % (until - from)
}

/** Gives the account that upgrade of the shiny token shop, as if it had been bought. */
fun DataSource.unlock(upgrade: String, userId: Long = 1) = execute(
    "INSERT INTO shiny_upgrades (user_id, upgrade_id, bought_at) VALUES ($userId, '$upgrade', NOW())",
)
