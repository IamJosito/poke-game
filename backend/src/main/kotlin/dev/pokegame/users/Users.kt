package dev.pokegame.users

import org.jetbrains.exposed.v1.core.Table

object Users : Table("users") {
    val id = long("id").autoIncrement()
    val username = varchar("username", 30)
    val emailHash = varchar("email_hash", 64).nullable()
    val passwordHash = varchar("password_hash", 100)
}
