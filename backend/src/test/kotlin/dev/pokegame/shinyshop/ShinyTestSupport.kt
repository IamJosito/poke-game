package dev.pokegame.shinyshop

import javax.sql.DataSource

/** Gives the user those upgrades, whatever is on sale */
fun DataSource.own(vararg upgrades: String, userId: Int = 1) = execute(
    upgrades.joinToString(";") {
        "INSERT INTO shiny_upgrades (user_id, upgrade_id, bought_at) VALUES ($userId, '$it', now())"
    },
)

fun DataSource.execute(sql: String) {
    connection.use { connection -> connection.createStatement().use { it.execute(sql) } }
}
