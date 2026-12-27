package dev.pokegame.battle

import dev.pokegame.captures.NewPokemon
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.items.ItemRarity
import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex
import kotlin.random.Random

/** Out of 100, how often each Pokémon of a normal rival brings a berry */
private const val BERRY_CHANCE = 35

/** An item that suits a Pokémon at least this much, out of 100 of what the best one does, may be the one it gets */
private const val GOOD_ENOUGH = 60

/** Moves that fail, or lose the turn, when they are the only one that can be used again and again */
internal val UNSTEADY = setOf(
    "belch", "dream-eater", "fake-out", "fling", "focus-punch", "future-sight", "last-resort", "snore", "spit-up",
    "sucker-punch", "bide", "blood-moon", "comeuppance", "doom-desire", "first-impression", "gigaton-hammer", "metal-burst",
    "shell-trap", "steel-roller", "thunderclap", "upper-hand",
)

private const val STURDY_BULK = 230
private const val FRAIL_BULK = 190
private const val TOUGH_DEFENSE = 90
private const val STRONG_ATTACK = 75
private const val SLOW = 50
private const val WILD_AIM = 85

/** HP few enough for the 10 of an Oran Berry to be worth it */
private const val FEW_HP = 60

/** Those that raise a stat, or bring back the ones that have been lowered */
private val STAT_ITEMS = setOf(
    "weakness-policy", "white-herb", "throat-spray", "salac-berry", "liechi-berry", "petaya-berry", "starf-berry",
    "ganlon-berry", "apicot-berry", "kee-berry", "maranga-berry",
)

private val HARVESTED = setOf("sitrus-berry", "lum-berry")

/** The berries that confuse whoever dislikes their flavour, by the stat the nature lowers then */
private val FLAVOURS = mapOf(
    "figy-berry" to "attack",
    "wiki-berry" to "specialAttack",
    "mago-berry" to "speed",
    "aguav-berry" to "specialDefense",
    "iapapa-berry" to "defense",
)

/** What a Pokémon of a rival is like, to choose what it holds */
private class Holder(pokemon: NewPokemon) {
    val self = combatant(pokemon)
    val id = pokemon.pokemonId
    val ability = pokemon.ability
    val types = Pokedex.species(id).types
    val base = Pokedex.species(id).baseStats
    val dislikes = Pokedex.natures.first { it.id == pokemon.nature }.decreased
    val moves: List<Move> = self.moves.map { Pokedex.move(it.id) }

    /** Those whose damage depends on its stats, which are the ones an item can make stronger */
    val strikes = moves.filter { it.damageClass != "status" && it.id != FLING && fixedDamage(it, self, self) == null }
    val physical = strikes.count { it.damageClass == "physical" }
    val special = strikes.size - physical
    val bulk = base.hp + base.defense + base.specialDefense

    /** It can use the same move all the time, whichever it is */
    val steady = strikes.isNotEmpty() && strikes.size == moves.size && moves.none { it.id in UNSTEADY }

    fun knows(vararg ids: String) = moves.any { it.id in ids }

    /** What a hit of [type] is multiplied by */
    fun weakness(type: String): Double {
        val hit = Pokedex.move("tackle").copy(type = type)
        return if (self.rules?.immuneTo?.invoke(hit, self) == true) 0.0 else effectiveness(type, types)
    }

    fun catches(status: Status, vararg safe: String) =
        types.none { it in safe } && status !in self.rules?.blocksStatus.orEmpty()
}

/**
 * How much each item suits [pokemon], from 0 to 100. Only the ones that will do something for it by
 * what it is and what it knows are here: neither those that are of no use to it, or a burden, nor
 * those that wait for the player to do something in particular, such as the boots or a Snowball.
 */
internal fun suitableItems(pokemon: NewPokemon): Map<String, Int> = with(Holder(pokemon)) {
    buildMap {
        rares(this@with)
        strengtheners(this@with)
        tactical(this@with)
        species(this@with)
        berries(this@with)
        if (ability == "harvest") HARVESTED.forEach { put(it, getValue(it) + 30) }
        // They would do the opposite, or undo what it is glad of
        if (ability == "contrary") STAT_ITEMS.forEach(::remove)
        if (ability in GLAD_OF_IT) listOf("lum-berry", GLAD_OF_IT.getValue(ability)).forEach(::remove)
        // Nothing it holds is of any use to it
        if (ability == KLUTZ) clear()
        if (self.stats.hp == 1) OF_NO_USE_AT_ONE_HP.forEach(::remove)
    }
}

/** What Shedinja has no use for: any hit ends it, so it is never hurt nor has anything to recover */
private val OF_NO_USE_AT_ONE_HP: Set<String> = FLAVOURS.keys + TYPE_BERRIES.values + setOf(
    "leftovers", "shell-bell", "big-root", "assault-vest", "weakness-policy", "sitrus-berry", "oran-berry", "enigma-berry",
    "chilan-berry", "salac-berry", "liechi-berry", "petaya-berry", "lansat-berry", "starf-berry", "ganlon-berry",
    "apicot-berry", "kee-berry", "maranga-berry",
)

/** The berry that would cure each one of what it is better with */
private val GLAD_OF_IT =
    mapOf(POISON_HEAL to "pecha-berry", "toxic-boost" to "pecha-berry", "flare-boost" to "rawst-berry")

private typealias Suits = MutableMap<String, Int>

private fun Suits.rares(holder: Holder) = with(holder) {
    if (steady && special == 0) put("choice-band", 60)
    if (steady && physical == 0) put("choice-specs", 60)
    if (steady && strikes.size > 1 && base.speed in SLOW + 10..100) put("choice-scarf", 45)
    if (strikes.size == moves.size && strikes.isNotEmpty()) put("assault-vest", if (bulk >= FRAIL_BULK) 50 else 35)
    if (strikes.size > 1 && maxOf(base.attack, base.specialAttack) >= STRONG_ATTACK) {
        put("life-orb", if (ability == "magic-guard") 90 else 45)
    }
    if (strikes.distinctBy { it.type }.size > 2) put("expert-belt", 42)
    if (bulk < FRAIL_BULK && ability != "sturdy") put("focus-sash", 50)
    if (id in STILL_EVOLVING) put("eviolite", if (bulk >= FRAIL_BULK) 60 else 40)
    put("leftovers", if (bulk >= STURDY_BULK) 50 else 30)
    if ("poison" in types) put("black-sludge", if (bulk >= STURDY_BULK) 55 else 35)
    if (base.defense >= TOUGH_DEFENSE) put("rocky-helmet", 40)
    if (bulk >= STURDY_BULK && strikes.isNotEmpty() && TYPES.any { weakness(it) > 1 }) put("weakness-policy", 38)
}

/** What makes its attacks stronger or more certain */
private fun Suits.strengtheners(holder: Holder) = with(holder) {
    for ((type, items) in BOOSTERS) {
        if (strikes.none { it.type == type }) continue
        val own = type in types
        items.forEach { put(it, if (own) 26 else 14) }
        put("$type-gem", if (own) 20 else 12)
    }
    // Acrobatics is twice as strong once the gem is spent
    if (knows("acrobatics")) put("flying-gem", 45)
    if (physical > 1) put("muscle-band", 30)
    if (special > 1) put("wise-glasses", 30)
    if (strikes.any { MoveFlags.has(it.id, "punch") }) put("punching-glove", 32)
    if (ability != "skill-link" && strikes.any { it.effect.run { minHits == 2 && maxHits == 5 } }) put("loaded-dice", 40)
    if (strikes.any { it.effect.critRate > 0 } || ((ability == "sniper" || ability == "super-luck") && strikes.isNotEmpty())) {
        listOf("scope-lens", "razor-claw").forEach { put(it, 32) }
    }
    val risky = moves.count { move -> move.accuracy?.let { it <= WILD_AIM } == true && !move.knocksOut }
    if (risky > 1 && ability != "no-guard") put("wide-lens", 34)
    if (strikes.isNotEmpty()) {
        put("shell-bell", 16)
        if (base.speed <= SLOW) put("quick-claw", 22)
        if (strikes.any { it.id in BattleConfig.CHARGING }) put("power-herb", 36)
        if (moves.any { it.effect.run { category == "damage-raise" && statChanges.any { stat -> stat.change < 0 } } } ||
            knows("shell-smash")
        ) {
            put("white-herb", 36)
        }
        if (special > 0 && moves.any { MoveFlags.has(it.id, "sound") }) put("throat-spray", 34)
    }
    if (((ability == "guts" && physical > 0) || (ability == "flare-boost" && special > 0)) && "fire" !in types) put("flame-orb", 70)
    val poisonable = "poison" !in types && "steel" !in types
    if (poisonable && (ability == POISON_HEAL || (ability == "toxic-boost" && physical > 0))) put("toxic-orb", 90)
}

/** What lengthens or improves what it brings, and what keeps it safe */
private fun Suits.tactical(holder: Holder) = with(holder) {
    if (knows("reflect", "light-screen")) put("light-clay", 50)
    if (knows("rain-dance") || ability == "drizzle") put("damp-rock", 36)
    if (knows("sunny-day") || ability == "drought") put("heat-rock", 36)
    if (knows("sandstorm") || ability == "sand-stream") put("smooth-rock", 36)
    if (knows("snowscape") || knows("hail") || ability == "snow-warning") put("icy-rock", 36)
    if (knows("electric-terrain", "grassy-terrain", "misty-terrain", "psychic-terrain")) put("terrain-extender", 36)
    if (moves.any { it.id in BattleConfig.TRAPPING }) listOf("binding-band", "grip-claw").forEach { put(it, 34) }
    if (moves.any { it.effect.drain > 0 } || knows("leech-seed", "ingrain", "aqua-ring")) put("big-root", 34)
    if (weakness("ground") > 1) put("air-balloon", 32)
    put("bright-powder", 15)
    put("lax-incense", 12)
    if (ability != "sturdy") put("focus-band", 12)
}

/** The one made for its species, if it has any here */
private fun Suits.species(holder: Holder) = with(holder) {
    for ((item, rules) in SPECIES_ITEMS) {
        if (rules.holders?.contains(id) != true) continue
        when {
            // Once it has transformed neither does anything, which with Imposter is always
            item == "metal-powder" || item == "quick-powder" -> if (ability != "imposter") put(item, 60)
            strikes.isEmpty() -> Unit
            rules.critRate > 0 -> put(item, 60)
            rules.attack != null ->
                if (strikes.any { rules.attack.invoke(it.damageClass == "physical") > 1 }) put(item, 100)
            rules.defense != null -> put(item, 60)
            else -> Unit
        }
    }
}

private fun Suits.berries(holder: Holder) = with(holder) {
    put("sitrus-berry", 30)
    put("lum-berry", 26)
    FLAVOURS.forEach { (berry, stat) -> if (dislikes != stat) put(berry, 15) }
    put("oran-berry", if (self.stats.hp <= FEW_HP) 22 else 8)

    if (catches(Status.SLEEP)) put("chesto-berry", if (knows("rest")) 60 else 9)
    if (catches(Status.PARALYSIS, "electric")) put("cheri-berry", 9)
    if (catches(Status.POISON, "poison", "steel")) put("pecha-berry", 9)
    if (catches(Status.BURN, "fire")) put("rawst-berry", if (physical > 0) 11 else 8)
    if (catches(Status.FREEZE, "ice")) put("aspear-berry", 5)
    if (catches(Status.CONFUSION)) put("persim-berry", 9)

    TYPE_BERRIES.forEach { (type, berry) ->
        val multiplier = weakness(type)
        if (multiplier > 1) put(berry, if (multiplier > 2) 32 else 18)
    }
    if (weakness("normal") > 0) put("chilan-berry", 7)
    if (TYPES.any { weakness(it) > 1 }) put("enigma-berry", 12)

    val greedy = if (ability == "gluttony") 12 else 0
    if (strikes.isNotEmpty()) {
        if (base.speed in SLOW..100) put("salac-berry", 18 + greedy)
        if (physical > 0) put("liechi-berry", 15 + greedy)
        if (special > 0) put("petaya-berry", 15 + greedy)
        put("lansat-berry", 9 + greedy)
        put("starf-berry", 9 + greedy)
    }
    put("ganlon-berry", 8 + greedy)
    put("apicot-berry", 8 + greedy)
    put("kee-berry", 10)
    put("maranga-berry", 10)
    put("jaboca-berry", 8)
    put("rowap-berry", 8)
}

/** Whether a wild Pokémon may hold it: it can be stolen for good, so nothing rare nor expensive */
private fun forTheWild(item: String) =
    HeldItemCatalog.isBerry(item) || HeldItemCatalog.item(item)?.rarity == ItemRarity.COMMON

/** What a rival of [difficulty] may bring. The normal ones only have cheap berries, and the hard ones nothing rare */
private fun allowed(difficulty: Difficulty, wild: Boolean): (String) -> Boolean = { item ->
    val rarity = checkNotNull(HeldItemCatalog.item(item)) { "$item is not in the catalog" }.rarity
    when (difficulty) {
        Difficulty.EASY -> false
        Difficulty.NORMAL -> HeldItemCatalog.isBerry(item) && rarity == ItemRarity.COMMON
        Difficulty.HARD -> rarity != ItemRarity.RARE
        Difficulty.VERY_HARD, Difficulty.BOSS -> true
    } && (!wild || forTheWild(item))
}

/** Who of [size] Pokémon holds something: at normal some and not always, at hard half of them, rounded up */
private fun holders(size: Int, difficulty: Difficulty, random: Random): List<Int> {
    val half = (size + 1) / 2
    return when (difficulty) {
        Difficulty.EASY -> emptyList()
        Difficulty.NORMAL -> (0 until size).filter { random.nextInt(100) < BERRY_CHANCE }.shuffled(random).take(half)
        Difficulty.HARD -> (0 until size).shuffled(random).take(half)
        Difficulty.VERY_HARD, Difficulty.BOSS -> (0 until size).toList()
    }
}

/**
 * The team of a rival with what its Pokémon hold by the [difficulty], never the same item twice. Each
 * gets one of those that suit it best, not always the same one.
 */
internal fun equipped(team: List<NewPokemon>, difficulty: Difficulty, wild: Boolean, random: Random): List<NewPokemon> {
    val may = allowed(difficulty, wild)
    val given = mutableMapOf<Int, String>()
    for (index in holders(team.size, difficulty, random)) {
        val options = suitableItems(team[index]).filterKeys { may(it) && it !in given.values }
        val enough = (options.values.maxOrNull() ?: continue) * GOOD_ENOUGH / 100
        given[index] = options.filterValues { it >= enough }.toList().random(random).first
    }
    return team.mapIndexed { index, pokemon -> pokemon.copy(heldItem = given[index]) }
}
