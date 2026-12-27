package dev.pokegame.wallet

import java.time.Duration

/** What a berry does while it is active. Only [MORE_MONEY] is applied here, when the server pays. */
enum class BerryEffect(val id: String) {
    /** Wild Pokémon run away less often */
    FEWER_ESCAPES("fewer-escapes"),

    /** Rarer Pokémon show up more often */
    HIGHER_RARITY("higher-rarity"),

    /** Each capture but those of the arcade pays more, see [BerryConfig.MONEY_BONUS_PERCENT] */
    MORE_MONEY("more-money"),

    /** Shiny Pokémon show up more often */
    MORE_SHINIES("more-shinies"),

    /** Pokémon of [Berry.type] show up more often */
    MORE_OF_A_TYPE("more-of-a-type"),
}

/** A berry of the shop, by its PokeAPI item name. [type] is the one a type berry calls. */
data class Berry(val id: String, val price: Long, val effect: BerryEffect, val type: String? = null)

/**
 * The berries the shop sells and how long and how much they work, in one place so they can be
 * tuned without touching the logic. Prices in pokédollars. The frontend keeps the same catalog in
 * `shared/Wallet/berries.json`, with how much each effect weighs in the wild, which it applies;
 * a test checks both agree.
 */
object BerryConfig {
    /** How long a berry works once it is used */
    val DURATION: Duration = Duration.ofMinutes(3)

    /** What a Meloc berry adds to the pay of a story capture, before the bonuses */
    const val MONEY_BONUS_PERCENT: Long = 50

    private fun typeBerry(id: String, type: String) = Berry(id, 600, BerryEffect.MORE_OF_A_TYPE, type)

    /** In the order of the shop */
    val BERRIES: List<Berry> = listOf(
        Berry("cheri-berry", 800, BerryEffect.FEWER_ESCAPES), // Zreza
        Berry("chesto-berry", 1_500, BerryEffect.HIGHER_RARITY), // Atania
        Berry("pecha-berry", 1_000, BerryEffect.MORE_MONEY), // Meloc
        Berry("rawst-berry", 2_000, BerryEffect.MORE_SHINIES), // Safre
        typeBerry("chilan-berry", "normal"), // Chilan
        typeBerry("occa-berry", "fire"), // Caoca
        typeBerry("passho-berry", "water"), // Pasio
        typeBerry("wacan-berry", "electric"), // Gualot
        typeBerry("rindo-berry", "grass"), // Tamar
        typeBerry("yache-berry", "ice"), // Rimoya
        typeBerry("chople-berry", "fighting"), // Pomaro
        typeBerry("kebia-berry", "poison"), // Kebia
        typeBerry("shuca-berry", "ground"), // Acardo
        typeBerry("coba-berry", "flying"), // Kouba
        typeBerry("payapa-berry", "psychic"), // Payapa
        typeBerry("tanga-berry", "bug"), // Yecana
        typeBerry("charti-berry", "rock"), // Alcho
        typeBerry("kasib-berry", "ghost"), // Drasi
        typeBerry("haban-berry", "dragon"), // Anjiro
        typeBerry("colbur-berry", "dark"), // Dillo
        typeBerry("babiri-berry", "steel"), // Baribá
        typeBerry("roseli-berry", "fairy"), // Hibis
    )

    private val BY_ID = BERRIES.associateBy { it.id }

    /** The berry with that item name, or null when it is not one of the shop */
    fun berry(id: String): Berry? = BY_ID[id]
}
