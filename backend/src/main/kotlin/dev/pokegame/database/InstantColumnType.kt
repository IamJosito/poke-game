package dev.pokegame.database

import org.jetbrains.exposed.v1.core.ColumnType
import java.sql.Timestamp
import java.time.Instant

/** A TIMESTAMPTZ column the server writes, with the time of its own clock. */
class InstantColumnType : ColumnType<Instant>() {
    override fun sqlType() = "TIMESTAMPTZ"

    override fun valueFromDB(value: Any): Instant = (value as Timestamp).toInstant()

    override fun notNullValueToDB(value: Instant): Any = Timestamp.from(value)
}
