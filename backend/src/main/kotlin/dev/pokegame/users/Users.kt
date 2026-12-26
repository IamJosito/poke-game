package dev.pokegame.users

import dev.pokegame.database.InstantColumnType
import org.jetbrains.exposed.v1.core.ColumnType
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.select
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
    val soundStyle = varchar("sound_style", 32).nullable()
    val starterPackGiven = bool("starter_pack_given").default(false)
    val role = varchar("role", 8).default(Role.USER.name)
    val alwaysShiny = bool("always_shiny").default(false)
    val lastSeenAt = registerColumn("last_seen_at", InstantColumnType()).nullable()
    val showLastSeen = bool("show_last_seen").default(true)
}

/**
 * Whether the user catches every Pokémon shiny: only an ADMIN with "always shiny" on does.
 * Inside a transaction only.
 */
fun catchesAlwaysShiny(userId: Long): Boolean = Users
    .select(Users.role, Users.alwaysShiny)
    .where { Users.id eq userId }
    .singleOrNull()
    ?.let { Role.of(it[Users.role]) == Role.ADMIN && it[Users.alwaysShiny] }
    ?: false
