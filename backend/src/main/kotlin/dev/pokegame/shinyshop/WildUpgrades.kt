package dev.pokegame.shinyshop

import dev.pokegame.captures.SHINY_CHANCE
import dev.pokegame.captures.WildBoosts
import dev.pokegame.captures.speciesOwnedBy
import dev.pokegame.database.DateColumnType
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlin.math.min
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.upsert

const val SHINY_CHARM = "shiny-charm"
const val DEX_RADAR = "dex-radar"
const val OLD_WHISTLE = "old-whistle"
const val SHINY_CHAIN = "shiny-chain"
const val ITEM_MAGNET = "item-magnet"
const val LURE = "lure"
const val LEGENDARY_TRAIL = "legendary-trail"

private object WildLures : Table("wild_lures") {
    val userId = long("user_id")
    val zone = varchar("zone", 20)
    val type = varchar("type", 16)
    override val primaryKey = PrimaryKey(userId, zone)
}

private object WhistleUses : Table("whistle_uses") {
    val userId = long("user_id")
    val usedOn = registerColumn("used_on", DateColumnType())
    val uses = integer("uses")
    override val primaryKey = PrimaryKey(userId)
}

private object ShinyChains : Table("shiny_chains") {
    val userId = long("user_id")
    val pokemonId = integer("pokemon_id")
    val length = integer("length")
    override val primaryKey = PrimaryKey(userId)
}

/** The day the whistle counts by, which changes at midnight in Spain */
private val SPAIN: ZoneId = ZoneId.of("Europe/Madrid")

private fun today(now: Instant): LocalDate = LocalDate.ofInstant(now, SPAIN)

private fun ShinyCatalog.figure(id: String, name: String): Double = this[id].effect.getValue(name)

/**
 * The captures in a row of one species, what they add to the chance of a shiny one, out of 100, and whether
 * that is all a chain can add
 */
data class ShinyChain(val pokemonId: Int, val length: Int, val percent: Double, val full: Boolean)

/** The chain of the user, if they have the upgrade and have caught one since. Inside a transaction only. */
fun ShinyCatalog.chainOf(userId: Long): ShinyChain? {
    if (!hasShinyUpgrade(userId, SHINY_CHAIN)) return null
    val row = ShinyChains
        .select(ShinyChains.pokemonId, ShinyChains.length)
        .where { ShinyChains.userId eq userId }
        .singleOrNull() ?: return null
    val length = row[ShinyChains.length]
    val most = figure(SHINY_CHAIN, "maxPercent")
    val percent = min(length * figure(SHINY_CHAIN, "percentPerCapture"), most)
    return ShinyChain(row[ShinyChains.pokemonId], length, percent, percent >= most)
}

/**
 * Counts a wild Pokémon just caught for the chain, of who has the upgrade: one more of the same species, or a
 * new chain. Nothing else touches it. Inside a transaction only.
 */
fun chainCapture(userId: Long, pokemonId: Int) {
    if (!hasShinyUpgrade(userId, SHINY_CHAIN)) return
    val before = ShinyChains
        .select(ShinyChains.pokemonId, ShinyChains.length)
        .where { ShinyChains.userId eq userId }
        .forUpdate()
        .singleOrNull()
    val same = before?.get(ShinyChains.pokemonId) == pokemonId
    val next = if (same) before[ShinyChains.length] + 1 else 1
    ShinyChains.upsert {
        it[ShinyChains.userId] = userId
        it[ShinyChains.pokemonId] = pokemonId
        it[length] = next
    }
}

/**
 * What the upgrades of the user change of the wild Pokémon they meet, in that zone if it is one.
 * Inside a transaction only.
 */
fun ShinyCatalog.wildBoostsOf(userId: Long, zone: String?): WildBoosts {
    val owned = shinyUpgradesOf(userId)
    val base = if (SHINY_CHARM in owned) figure(SHINY_CHARM, "shinyPercent") / 100 else SHINY_CHANCE
    val chain = chainOf(userId)?.let { it.percent / 100 } ?: 0.0
    val radar = DEX_RADAR in owned
    val lure = zone?.takeIf { LURE in owned }?.let { luresOf(userId)[it] }
    return WildBoosts(
        shinyChance = base + chain,
        missingWeight = if (radar) figure(DEX_RADAR, "missingSpeciesWeight").toInt() else 1,
        ownedSpecies = if (radar) speciesOwnedBy(userId) else emptySet(),
        lure = lure,
        lureWeight = if (lure == null) 1 else figure(LURE, "typeWeight").toInt(),
        legendaryMultiplier =
            if (LEGENDARY_TRAIL in owned) figure(LEGENDARY_TRAIL, "legendaryChanceMultiplier").toInt() else 1,
        itemMultiplier = if (ITEM_MAGNET in owned) figure(ITEM_MAGNET, "itemChanceMultiplier").toInt() else 1,
    )
}

/** The type the user has put a lure of in each zone. Inside a transaction only. */
fun luresOf(userId: Long): Map<String, String> = WildLures
    .select(WildLures.zone, WildLures.type)
    .where { WildLures.userId eq userId }
    .associate { it[WildLures.zone] to it[WildLures.type] }

/** Puts the lure of that zone, in the place of the one there was. Inside a transaction only. */
fun putLure(userId: Long, zone: String, type: String) {
    WildLures.upsert {
        it[WildLures.userId] = userId
        it[WildLures.zone] = zone
        it[WildLures.type] = type
    }
}

private fun whistlesUsed(userId: Long, now: Instant): Int = WhistleUses
    .select(WhistleUses.usedOn, WhistleUses.uses)
    .where { WhistleUses.userId eq userId }
    .singleOrNull()
    ?.takeIf { it[WhistleUses.usedOn] == today(now) }
    ?.get(WhistleUses.uses) ?: 0

/** How many times the user can still blow the whistle today, once they have it. Inside a transaction only. */
fun ShinyCatalog.whistlesLeft(userId: Long, now: Instant): Int =
    (figure(OLD_WHISTLE, "choicesPerDay").toInt() - whistlesUsed(userId, now)).coerceAtLeast(0)

/** Spends one of the uses of today. Whoever calls it has the user locked and has seen that one is left. */
fun blowWhistle(userId: Long, now: Instant) {
    val used = whistlesUsed(userId, now)
    WhistleUses.upsert {
        it[WhistleUses.userId] = userId
        it[usedOn] = today(now)
        it[uses] = used + 1
    }
}

/** The lures, the uses of the whistle and the chain, for the reset of an account. Inside a transaction only. */
fun forgetWildUpgrades(userId: Long) {
    WildLures.deleteWhere { WildLures.userId eq userId }
    WhistleUses.deleteWhere { WhistleUses.userId eq userId }
    ShinyChains.deleteWhere { ShinyChains.userId eq userId }
}
