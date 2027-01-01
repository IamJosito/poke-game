package dev.pokegame.support

import javax.sql.DataSource

/** Gives the account that upgrade of the shiny token shop, as if it had been bought. */
fun DataSource.unlock(upgrade: String, userId: Long = 1) = execute(
    "INSERT INTO shiny_upgrades (user_id, upgrade_id, bought_at) VALUES ($userId, '$upgrade', NOW())",
)

/** Runs a statement on the database of the test. */
fun DataSource.execute(sql: String) {
    connection.use { connection -> connection.createStatement().use { it.executeUpdate(sql) } }
}
