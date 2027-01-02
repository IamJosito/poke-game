package dev.pokegame.users

import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.vendors.ForUpdateOption
import org.jetbrains.exposed.v1.jdbc.select

/**
 * Locks the row of the user until the transaction ends, before their wallet if both are needed. Not FOR UPDATE: the
 * shop and the Workshop lock the wallet first and then need the key of this row to add an item, which would deadlock
 * with it. Inside a transaction only.
 */
fun lockUser(userId: Long) {
    Users.select(Users.id)
        .where { Users.id eq userId }
        .forUpdate(ForUpdateOption.PostgreSQL.ForNoKeyUpdate())
        .toList()
}
