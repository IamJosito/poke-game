package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Heal
import dev.pokegame.battle.BattleEvent.StatusApplied
import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.MoveEffect
import dev.pokegame.pokedex.Pokedex
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** The moves that needed no rule of their own: what they do is in their data */
private val MOVES = """
    accelerock aeroblast apple-acid aqua-cutter aqua-step arm-thrust armor-cannon astral-barrage attack-order
    barrage barrier behemoth-bash behemoth-blade bitter-blade bitter-malice blazing-torque blue-flare bolt-strike
    bone-club boomburst bouncy-bubble branch-poke breaking-swipe brutal-swing bubble buzzy-buzz chatter
    chilling-water clanging-scales combat-torque comet-punch constrict cotton-guard defend-order diamond-storm
    dizzy-punch double-iron-bash double-slap draco-meteor dragon-ascent dragon-darts dragon-hammer draining-kiss
    drum-beating dual-wingbeat dynamax-cannon egg-bomb electroweb energy-ball esper-wing fairy-wind
    false-surrender feint-attack fiery-dance fiery-wrath fire-lash fire-pledge flame-burst flash fleur-cannon
    flower-trick focus-blast force-palm freezing-glare frost-breath gear-grind glacial-lance glaciate grass-pledge
    grass-whistle head-charge head-smash headlong-rush heal-order heart-stamp hone-claws horn-leech hyper-fang
    ice-hammer jet-punch karate-chop kowtow-cleave lands-wrath leaf-tornado leafage light-of-ruin lumina-crash
    lunge luster-purge magical-leaf magical-torque magnet-bomb make-it-rain meditate milk-drink mirror-shot
    mist-ball morning-sun mountain-gale mud-bomb mystical-fire mystical-power needle-arm night-daze noble-roar
    noxious-torque oblivion-wing octazooka ominous-wind origin-pulse overdrive parabolic-charge poison-tail
    pollen-puff pounce power-up-punch precipice-blades psycho-boost psyshield-bash relic-song rock-climb
    rock-smash rock-tomb rolling-kick searing-shot seed-flare shadow-bone shadow-claw shadow-sneak sharpen shelter
    shift-gear signal-beam silver-wind skitter-smack sky-uppercut snarl snipe-shot spacial-rend spicy-extract
    spike-cannon spin-out spirit-break splishy-splash springtide-storm steel-wing strange-steam struggle-bug
    surging-strikes tachyon-cutter tail-glow tail-slap thunderous-kick torch-song toxic-thread trailblaze
    triple-arrows triple-dive trop-kick twin-beam twineedle v-create victory-dance volt-tackle water-pledge
    water-shuriken wicked-blow wicked-torque wild-charge zing-zap zippy-zap
""".split(Regex("\\s+")).filter { it.isNotEmpty() }

private const val HP = 900

/** In two hits, twice their chance on each one: they are drawn once */
private const val TWO_HITS_OF_20 = 36
private const val TWO_HITS_OF_30 = 51

private val AILMENTS = mapOf(
    "burn" to Status.BURN,
    "paralysis" to Status.PARALYSIS,
    "sleep" to Status.SLEEP,
    "poison" to Status.POISON,
    "freeze" to Status.FREEZE,
    "confusion" to Status.CONFUSION,
)

/** Draws [value] whenever it can, and remembers among how many each draw was */
private class Noted(private val value: Int) : Random() {
    val among = mutableListOf<Int>()
    override fun nextBits(bitCount: Int) = 0
    override fun nextInt(until: Int): Int {
        among += until
        return minOf(value, until - 1)
    }
}

class DataMovesTest : DuelTest() {
    /** Against a Water type, which is immune to nothing, with half its HP and without missing */
    private fun against(move: String, user: String = NO_ABILITY, target: String = NO_ABILITY): BattleState =
        duel(able(user, charizard, move), able(target, SQUIRTLE, "splash"))
            .withPlayer { it.copy(stats = it.stats.copy(hp = HP), hp = HP / 2, lockTurns = 1) }
            .withRival { it.copy(stats = it.stats.copy(hp = HP), hp = HP) }

    private fun use(move: String, value: Int = 99, user: String = NO_ABILITY, target: String = NO_ABILITY) =
        against(move, user, target).play(move, random = Always(value))

    private fun TurnResult.hits() = all<Damage>().filter { it.side == foe && it.source == DamageSource.MOVE }
    private fun TurnResult.dealt() = hits().sumOf { it.amount }
    private fun TurnResult.given() = all<StatusApplied>().map { it.side to it.status }
    private fun TurnResult.flinched() = MessageKey.FLINCHED in told(foe)

    private fun MoveEffect.changes() = statChanges.associate { change -> Stat.entries.first { it.id == change.stat } to change.change }

    /** That [move] does what its data say, and nothing else, when every draw out of 100 is [value] */
    private fun check(move: Move, value: Int) {
        val case = "${move.id} drawing $value"
        val effect = move.effect
        val status = move.damageClass == "status"
        fun happens(chance: Int) = value < chance
        val random = Noted(value)
        val turn = against(move.id).play(move.id, random = random)

        // Hits, their class and how likely it is that they are critical
        val hits = turn.hits()
        val several = if (effect.minHits == effect.maxHits) effect.minHits ?: 1 else if (value < 35) 2 else if (value < 70) 3 else if (value < 85) 4 else 5
        assertEquals(if (status) 0 else several, hits.size, case)
        if (!status) assertTrue(BattleConfig.CRITICAL_ODDS[minOf(effect.critRate, 3)] in random.among, case)
        val certain = effect.critRate >= 3 || value == 0
        assertEquals(if (certain && !status) several else 0, turn.all<BattleEvent.Critical>().size, case)

        // Stats of the one they are for
        val changes = if (status || happens(if (effect.statChance == 0) 100 else effect.statChance)) effect.changes() else emptyMap()
        val own = effect.category == "damage-raise" || (status && move.target == "user")
        assertEquals(if (own) changes else emptyMap(), turn.mine.stages, case)
        assertEquals(if (own) emptyMap() else changes, turn.theirs.stages, case)

        // Statuses and flinching
        val given = AILMENTS[effect.ailment]?.takeIf { status || happens(effect.ailmentChance) }
        assertEquals(listOfNotNull(given?.let { foe to it }), turn.given(), case)
        // Asleep or confused, it may have another reason not to move
        assertEquals(!status && happens(effect.flinchChance), turn.flinched(), case)

        // HP given back or lost
        val back = when {
            effect.drain > 0 -> turn.dealt() * effect.drain / 100
            effect.healing > 0 -> HP * effect.healing / 100
            else -> 0
        }
        assertEquals(listOfNotNull(back.takeIf { it > 0 }), turn.all<Heal>().filter { it.side == me }.map { it.amount }, case)
        val recoil = turn.all<Damage>().filter { it.side == me }.map { it.source to it.amount }
        val lost = if (effect.drain < 0) listOf(DamageSource.RECOIL to turn.dealt() * -effect.drain / 100) else emptyList()
        assertEquals(lost, recoil, case)
    }

    @Test
    fun `each one does what its data say, whatever is drawn`() {
        assertEquals(171, MOVES.size)
        assertEquals(emptyList(), MOVES.filter { it in Pokedex.disabledMoves })
        for (move in MOVES.map(Pokedex::move)) {
            val chances = move.effect.run { listOf(statChance, ailmentChance, flinchChance) }.filter { it in 1..99 }
            // What is on both sides of each chance
            for (value in (listOf(0, 40, 80, 99) + chances + chances.map { it - 1 }).toSet()) check(move, value)
        }
    }

    @Test
    fun `those that need rules of their own are still disabled`() {
        // They ask for the user to be Morpeko or Darkrai, go through Protect, thaw or do nothing to Grass types
        val pending = listOf("aura-wheel", "dark-void", "confide", "decorate", "tearful-look", "matcha-gotcha", "cotton-spore")

        assertTrue(Pokedex.disabledMoves.containsAll(pending))
    }

    /** What PokeAPI does not tell or tells wrong, by the official games */
    @Test
    fun `the data written by hand are the official ones`() {
        fun effect(move: String) = Pokedex.move(move).effect
        fun own(vararg changes: Pair<Stat, Int>) = "damage-raise" to changes.toMap()
        fun other(vararg changes: Pair<Stat, Int>) = "damage-lower" to changes.toMap()
        val stats = mapOf(
            "aqua-step" to own(Stat.SPEED to 1),
            "armor-cannon" to own(Stat.DEFENSE to -1, Stat.SPECIAL_DEFENSE to -1),
            "bitter-malice" to other(Stat.ATTACK to -1),
            "chilling-water" to other(Stat.ATTACK to -1),
            "esper-wing" to own(Stat.SPEED to 1),
            "headlong-rush" to own(Stat.DEFENSE to -1, Stat.SPECIAL_DEFENSE to -1),
            "lumina-crash" to other(Stat.SPECIAL_DEFENSE to -2),
            "make-it-rain" to own(Stat.SPECIAL_ATTACK to -1),
            "mystical-power" to own(Stat.SPECIAL_ATTACK to 1),
            "pounce" to other(Stat.SPEED to -1),
            "psyshield-bash" to own(Stat.DEFENSE to 1),
            "spin-out" to own(Stat.SPEED to -2),
            "torch-song" to own(Stat.SPECIAL_ATTACK to 1),
            "trailblaze" to own(Stat.SPEED to 1),
        )
        for ((move, expected) in stats) {
            assertEquals(expected, effect(move).run { category to changes() }, move)
            assertEquals(100, effect(move).statChance, move)
        }
        assertEquals(30 to mapOf(Stat.ATTACK to -1), effect("springtide-storm").run { statChance to changes() })
        val ailments = listOf("blazing", "combat", "magical", "noxious", "wicked").map { effect("$it-torque").run { ailment to ailmentChance } }
        assertEquals(listOf("burn" to 30, "paralysis" to 30, "confusion" to 30, "poison" to 30, "sleep" to 10), ailments)
        assertEquals(30, effect("mountain-gale").flinchChance)
        assertEquals(listOf(50, 50), listOf("bitter-blade", "bouncy-bubble").map { effect(it).drain })
        assertEquals(listOf(1, 1, 6), listOf("aqua-cutter", "esper-wing", "flower-trick").map { effect(it).critRate })
        assertEquals(listOf(2, 2, 3), listOf("tachyon-cutter", "twin-beam", "triple-dive").map { effect(it).maxHits })
        assertEquals(MoveEffect(), effect("jet-punch"))
        assertEquals(MoveEffect(), effect("kowtow-cleave"))
        // It has no accuracy, as it never misses
        assertNull(Pokedex.move("tachyon-cutter").accuracy)
    }

    @Test
    fun `Triple Arrows may be critical, lower the Defense and make flinch, each on its own`() {
        val whole = use("triple-arrows", 29)
        assertEquals(mapOf(Stat.DEFENSE to -1), whole.theirs.stages)
        assertTrue(whole.flinched())

        val half = use("triple-arrows", 49)
        assertEquals(mapOf(Stat.DEFENSE to -1), half.theirs.stages)
        assertFalse(half.flinched())

        val none = use("triple-arrows", 50)
        assertEquals(emptyMap(), none.theirs.stages)
        assertFalse(none.flinched())
        assertEquals(1, use("triple-arrows", 0).all<BattleEvent.Critical>().size)
        assertEquals(1, Pokedex.move("triple-arrows").effect.critRate)
    }

    @Test
    fun `Poison Tail is critical more often and may poison`() {
        val lucky = use("poison-tail", 0)
        assertEquals(1, lucky.all<BattleEvent.Critical>().size)
        assertEquals(Status.POISON, lucky.theirs.status)
        assertEquals(Status.POISON, use("poison-tail", 9).theirs.status)
        assertNull(use("poison-tail", 10).theirs.status)
        assertEquals(1, Pokedex.move("poison-tail").effect.critRate)
    }

    @Test
    fun `Double Iron Bash and Twineedle hit twice, with the chance of their two hits together`() {
        val bash = use("double-iron-bash", TWO_HITS_OF_30 - 1)
        assertEquals(2, bash.hits().size)
        assertTrue(bash.flinched())
        assertFalse(use("double-iron-bash", TWO_HITS_OF_30).flinched())

        val needles = use("twineedle", TWO_HITS_OF_20 - 1)
        assertEquals(2, needles.hits().size)
        assertEquals(Status.POISON, needles.theirs.status)
        assertNull(use("twineedle", TWO_HITS_OF_20).theirs.status)
        // 1 - 0.8² and 1 - 0.7²
        assertEquals(listOf(100 - 80 * 80 / 100, 100 - 70 * 70 / 100), listOf(TWO_HITS_OF_20, TWO_HITS_OF_30))
    }

    @Test
    fun `Volt Tackle paralyses and hurts its user, and Esper Wing is critical and raises Speed`() {
        val tackle = use("volt-tackle", 9)
        assertEquals(Status.PARALYSIS, tackle.theirs.status)
        assertEquals(tackle.dealt() * 33 / 100, tackle.lostTo(DamageSource.RECOIL).single().amount)

        val wing = use("esper-wing", 0)
        assertEquals(1, wing.all<BattleEvent.Critical>().size)
        assertEquals(mapOf(Stat.SPEED to 1), wing.mine.stages)
    }

    @Test
    fun `those that lower the stats of their user are not lifted by Sheer Force, and the additional effects are`() {
        assertEquals(mapOf(Stat.SPECIAL_ATTACK to -2), use("draco-meteor", user = "sheer-force").mine.stages)
        assertEquals(use("draco-meteor").dealt(), use("draco-meteor", user = "sheer-force").dealt())

        val fist = use("power-up-punch", user = "sheer-force")
        assertEquals(emptyMap(), fist.mine.stages)
        assertTrue(fist.dealt() > use("power-up-punch").dealt())
        // Shield Dust only stops what is for its holder
        assertEquals(mapOf(Stat.ATTACK to 1), use("power-up-punch", target = "shield-dust").mine.stages)
        assertEquals(emptyMap(), use("rock-tomb", target = "shield-dust").theirs.stages)
    }

    @Test
    fun `their flags reach the abilities that look at them`() {
        for (move in listOf("boomburst", "snarl", "noble-roar", "grass-whistle", "overdrive", "clanging-scales")) {
            val turn = use(move, 0, target = "soundproof")
            assertEquals(HP, turn.theirs.hp, move)
            assertEquals(emptyMap(), turn.theirs.stages, move)
            assertNull(turn.theirs.status, move)
        }
        for (move in listOf("wicked-blow", "surging-strikes", "jet-punch", "ice-hammer", "sky-uppercut")) {
            assertTrue(use(move, user = "iron-fist").dealt() > use(move).dealt(), move)
        }
        for (move in listOf("head-smash", "wild-charge", "light-of-ruin")) {
            assertTrue(use(move, user = "reckless").dealt() > use(move).dealt(), move)
        }
        // Contact
        assertEquals(Status.PARALYSIS, use("draining-kiss", 0, target = "static").mine.status)
        assertNull(use("dragon-darts", 0, target = "static").mine.status)
    }

    @Test
    fun `Morning Sun heals more in the sun and Spicy Extract raises and lowers the stats of the other`() {
        fun healed(weather: Weather?) = against("morning-sun").copy(weather = weather?.let { WeatherState(it, 5) })
            .withPlayer { it.copy(hp = 100) }.play("morning-sun").mine.hp - 100
        assertEquals(listOf(450, 600, 225), listOf(null, Weather.SUN, Weather.RAIN).map(::healed))

        assertEquals(mapOf(Stat.ATTACK to 2, Stat.DEFENSE to -2), use("spicy-extract").theirs.stages)
        // It only keeps what would be lowered
        assertEquals(mapOf(Stat.ATTACK to 2), use("spicy-extract", target = "clear-body").theirs.stages)
    }

    @Test
    fun `Toxic Thread slows down also whoever cannot be poisoned`() {
        val turn = against("toxic-thread").withRival { it.copy(typeOverride = listOf("steel")) }.play("toxic-thread")

        assertNull(turn.theirs.status)
        assertEquals(mapOf(Stat.SPEED to -1), turn.theirs.stages)
        assertFalse(turn.failed())
    }
}
