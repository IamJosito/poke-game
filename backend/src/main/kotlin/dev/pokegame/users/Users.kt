package dev.pokegame.users

import org.jetbrains.exposed.v1.core.ColumnType
import org.jetbrains.exposed.v1.core.Table
import java.sql.Timestamp
import java.time.Instant

/** A TIMESTAMPTZ column filled in by the database, which is only ever read. */
private class TimestampWithZoneType : ColumnType<Instant>() {
    override fun sqlType() = "TIMESTAMPTZ"

    override fun valueFromDB(value: Any): Instant = (value as Timestamp).toInstant()
}

object Users : Table("users") {
    val id = long("id").autoIncrement()
    val username = varchar("username", 30)
    val emailHash = varchar("email_hash", 64)
    val passwordHash = varchar("password_hash", 100)
    val createdAt = registerColumn("created_at", TimestampWithZoneType()).databaseGenerated()
    val trainerSprite = varchar("trainer_sprite", 64).nullable()
    val cardStyle = varchar("card_style", 32).nullable()
    val language = varchar("language", 8).nullable()
    val theme = varchar("theme", 32).nullable()
    val starterPackGiven = bool("starter_pack_given").default(false)
    val role = varchar("role", 8).default(Role.USER.name)
    val alwaysShiny = bool("always_shiny").default(false)
}
