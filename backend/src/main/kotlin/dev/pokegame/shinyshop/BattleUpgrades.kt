package dev.pokegame.shinyshop

import java.time.Duration
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.upsert
import kotlin.random.Random

const val GENTLE_HIT = "gentle-hit"
const val RETURN_BALL = "return-ball"
const val LASTING_BERRIES = "lasting-berries"
const val ETERNAL_BERRIES = "eternal-berries"

private object GentleHits : Table("gentle_hits") {
    val userId = long("user_id")
    val active = bool("active")
    override val primaryKey = PrimaryKey(userId)
}

/** Whether the switch of Gentle Hit is on; null without the upgrade. Inside a transaction only. */
fun gentleHitOf(userId: Long): Boolean? {
    if (!hasShinyUpgrade(userId, GENTLE_HIT)) return null
    return GentleHits.select(GentleHits.active).where { GentleHits.userId eq userId }
        .singleOrNull()?.get(GentleHits.active) ?: false
}

/** Turns the switch on or off, for who has the upgrade. Inside a transaction only. */
fun putGentleHit(userId: Long, on: Boolean) {
    GentleHits.upsert {
        it[GentleHits.userId] = userId
        it[active] = on
    }
}

/** The HP a wild Pokémon stays with while the switch is on */
val ShinyCatalog.gentleHitFloor: Int get() = this[GENTLE_HIT].effect.getValue("minHp").toInt()

/**
 * Whether the ball of a throw that has failed comes back to the user, which is drawn only for who has the upgrade.
 * Inside a transaction only.
 */
fun ShinyCatalog.ballComesBack(userId: Long, random: Random): Boolean =
    hasShinyUpgrade(userId, RETURN_BALL) &&
        random.nextInt(100) < this[RETURN_BALL].effect.getValue("returnPercent").toInt()

/** How long a berry the user uses works, when they have the upgrade that lengthens it. Inside a transaction only. */
fun ShinyCatalog.lastingBerriesOf(userId: Long): Duration? =
    if (!hasShinyUpgrade(userId, LASTING_BERRIES)) {
        null
    } else {
        Duration.ofMinutes(this[LASTING_BERRIES].effect.getValue("minutes").toLong())
    }

/** The switch of Gentle Hit, for the reset of an account. Inside a transaction only. */
fun forgetBattleUpgrades(userId: Long) {
    GentleHits.deleteWhere { GentleHits.userId eq userId }
}
