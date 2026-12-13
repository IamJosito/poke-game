package dev.pokegame.database

import org.jetbrains.exposed.v1.core.ColumnType
import java.sql.Date
import java.time.LocalDate

/** A DATE column: a day, with no time or zone. */
class DateColumnType : ColumnType<LocalDate>() {
    override fun sqlType() = "DATE"

    override fun valueFromDB(value: Any): LocalDate = (value as Date).toLocalDate()

    override fun notNullValueToDB(value: LocalDate): Any = Date.valueOf(value)
}
