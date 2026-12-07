package dev.pokegame.effects

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.batchInsert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction

private object SeenEffects : Table("seen_effects") {
    val userId = long("user_id")
    val effect = varchar("effect", 40)
    override val primaryKey = PrimaryKey(userId, effect)
}

/** The throw effects each user has seen. They are only ever added. */
class SeenEffectRepository(private val database: Database) {
    /** The effects the user has seen, in alphabetical order */
    suspend fun seen(userId: Long): List<String> = query { seenBy(userId) }

    /** Adds [effects] to those the user has seen, and returns them all */
    suspend fun see(userId: Long, effects: Set<String>): List<String> = query {
        SeenEffects.batchInsert(effects, ignore = true, shouldReturnGeneratedValues = false) {
            this[SeenEffects.userId] = userId
            this[SeenEffects.effect] = it
        }
        seenBy(userId)
    }

    private fun seenBy(userId: Long): List<String> = SeenEffects
        .select(SeenEffects.effect)
        .where { SeenEffects.userId eq userId }
        .map { it[SeenEffects.effect] }
        .sorted()

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
