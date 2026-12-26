package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Ability
import dev.pokegame.battle.BattleEvent.Boost
import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Heal
import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.battle.BattleEvent.StatusApplied
import dev.pokegame.battle.BattleEvent.StatusCured
import dev.pokegame.captures.NewPokemon
import dev.pokegame.pokedex.Pokedex
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val LEVEL = 50

private fun with(ability: String, id: Int, vararg moves: String, gender: String? = null): NewPokemon =
    pokemon(id, LEVEL, *moves).copy(ability = ability, gender = gender)

private fun plain(id: Int, vararg moves: String) = with(NO_ABILITY, id, *moves)

private fun start(player: NewPokemon, rival: NewPokemon) =
    BattleEngine.start(listOf(player), listOf(rival), TRAINER, Unlucky())

/** A duel with [player] and [rival] already in front, their entry abilities done */
private fun duel(player: NewPokemon, rival: NewPokemon): BattleState = start(player, rival).state

private fun TurnResult.abilities() = all<Ability>().map { it.side to it.ability }

/** Without the failure of the Splash the other one uses to do nothing */
private fun TurnResult.messages() = all<Message>().map { it.key }.filter { it != MessageKey.FAILED }

private fun TurnResult.damageTo(side: SideId) = all<Damage>().filter { it.side == side }.sumOf { it.amount }

/** The HP the rival takes from the first move of the player */
private fun damageBy(attacker: NewPokemon, defender: NewPokemon, change: (BattleState) -> BattleState = { it }): Int =
    change(duel(attacker, defender)).turn().damageTo(SideId.RIVAL)

class AbilitiesTest {
    @Test
    fun `every ability of the catalog is registered`() {
        val catalog = Pokedex.species.flatMap { species -> species.abilities.map { it.id } }.toSet()

        assertEquals(emptySet(), catalog - ABILITIES.keys)
        // Those of weather, terrain and weight no species of the catalog has yet
        val unused = setOf(
            "drizzle", "sand-stream", "snow-warning", "primordial-sea", "desolate-land", "delta-stream",
            "electric-surge", "grassy-surge", "misty-surge", "psychic-surge", "light-metal",
            // For Gear Up, and what Simple Beam gives
            "plus", "minus", "simple",
        )
        assertEquals(emptySet(), ABILITIES.keys - catalog - unused)
        assertTrue(catalog.containsAll(WITHOUT_EFFECT))
    }

    @Test
    fun `Intimidate tells of itself and lowers the Attack in front as the battle starts`() {
        val result = start(with("intimidate", RATTATA, "splash"), plain(CHARMANDER, "splash"))

        assertEquals(
            listOf(
                Ability(SideId.PLAYER, RATTATA, "intimidate"),
                StatChanged(SideId.RIVAL, Stat.ATTACK, -1, -1),
            ),
            result.events,
        )
    }

    @Test
    fun `Intimidate is stopped by those that keep their Attack, and answered by Defiant`() {
        val focused = start(with("intimidate", RATTATA, "splash"), with("inner-focus", CHARMANDER, "splash"))
        assertEquals(
            listOf(SideId.PLAYER to "intimidate", SideId.RIVAL to "inner-focus"),
            focused.abilities(),
        )
        assertEquals(listOf(MessageKey.STAT_NOT_LOWERED), focused.messages())
        assertEquals(0, focused.state.rival.current.stage(Stat.ATTACK))

        val cutter = start(with("intimidate", RATTATA, "splash"), with("hyper-cutter", CHARMANDER, "splash"))
        assertEquals(0, cutter.state.rival.current.stage(Stat.ATTACK))

        val defiant = start(with("intimidate", RATTATA, "splash"), with("defiant", CHARMANDER, "splash"))
        assertEquals(1, defiant.state.rival.current.stage(Stat.ATTACK))
        assertEquals(listOf(SideId.PLAYER to "intimidate", SideId.RIVAL to "defiant"), defiant.abilities())
    }

    @Test
    fun `entry abilities also go off for whoever comes in later`() {
        val state = BattleEngine.start(
            listOf(plain(CHARMANDER, "splash"), with("intimidate", RATTATA, "splash")),
            listOf(plain(SQUIRTLE, "splash")),
            TRAINER,
            Unlucky(),
        ).state

        val result = BattleEngine.playTurn(state, Action.Switch(1), Action.UseMove("splash"), Unlucky())

        assertEquals(listOf(SideId.PLAYER to "intimidate"), result.abilities())
        assertEquals(-1, result.state.rival.current.stage(Stat.ATTACK))
    }

    @Test
    fun `Download, Anticipation and Forewarn look at what is in front`() {
        val download = start(with("download", RATTATA, "splash"), plain(CHARMANDER, "splash"))
        assertEquals(listOf(SideId.PLAYER to "download"), download.abilities())
        assertEquals(1, download.all<StatChanged>().single().stage)

        val anticipation = start(with("anticipation", CHARMANDER, "splash"), plain(SQUIRTLE, "water-gun"))
        assertEquals(listOf(MessageKey.ANTICIPATES), anticipation.messages())

        val forewarn = start(with("forewarn", CHARMANDER, "splash"), plain(SQUIRTLE, "tackle", "water-gun"))
        assertEquals(
            listOf(Message(MessageKey.FOREWARNED, SideId.PLAYER, move = "water-gun")),
            forewarn.all<Message>(),
        )
    }

    @Test
    fun `Trace copies the ability in front and uses it`() {
        val result = start(with("trace", RATTATA, "splash"), with("intimidate", CHARMANDER, "splash"))

        assertEquals("intimidate", result.state.player.current.ability)
        assertTrue(Message(MessageKey.TRACED, SideId.PLAYER, ability = "intimidate") in result.events)
        assertEquals(-1, result.state.rival.current.stage(Stat.ATTACK))
    }

    @Test
    fun `Imposter turns into the one in front`() {
        val result = start(with("imposter", RATTATA, "splash"), plain(CHARMANDER, "splash"))

        assertEquals(CHARMANDER, result.state.player.current.transformed?.pokemonId)
        assertEquals(listOf(SideId.PLAYER to "imposter"), result.abilities())
    }

    @Test
    fun `Neutralizing Gas keeps the other ability off until it leaves`() {
        val state = BattleEngine.start(
            listOf(with("neutralizing-gas", RATTATA, "splash"), plain(SQUIRTLE, "splash")),
            listOf(with("intimidate", CHARMANDER, "splash")),
            TRAINER,
            Unlucky(),
        ).state
        assertEquals(NO_ABILITY, state.rival.current.ability)
        assertEquals(0, state.player.current.stage(Stat.ATTACK))

        val result = BattleEngine.playTurn(state, Action.Switch(1), Action.UseMove("splash"), Unlucky())

        assertTrue(MessageKey.GAS_ENDED in result.messages())
        assertEquals("intimidate", result.state.rival.current.ability)
        assertEquals(-1, result.state.player.current.stage(Stat.ATTACK))
    }

    @Test
    fun `Blaze tells of itself once, with little HP, and powers up Fire moves`() {
        val blaze = with("blaze", CHARMANDER, "ember")
        val target = plain(SQUIRTLE, "splash")
        val low = duel(blaze, target).withPlayer { it.copy(hp = it.stats.hp / 3) }

        val result = low.turn()

        assertEquals(
            listOf(Ability(SideId.PLAYER, CHARMANDER, "blaze"), Boost(SideId.PLAYER, "fire")),
            result.events.take(2),
        )
        assertTrue(result.damageTo(SideId.RIVAL) > damageBy(blaze, target))
        assertEquals(emptyList(), result.state.turn().abilities())
    }

    @Test
    fun `contact with Static, Flame Body or Poison Point may give a status`() {
        val cases = listOf(
            "static" to Status.PARALYSIS,
            "flame-body" to Status.BURN,
            "poison-point" to Status.POISON,
        )
        for ((ability, status) in cases) {
            val result = duel(plain(SQUIRTLE, "tackle"), with(ability, RATTATA, "splash")).turn(Lucky())

            assertEquals(listOf(SideId.RIVAL to ability), result.abilities())
            assertEquals(listOf(StatusApplied(SideId.PLAYER, status)), result.all<StatusApplied>())
        }
        val apart = duel(plain(SQUIRTLE, "water-gun"), with("static", RATTATA, "splash")).turn(Lucky())
        assertEquals(emptyList(), apart.abilities())
    }

    @Test
    fun `Effect Spore does not reach Grass types and Poison Touch poisons by contact`() {
        val spores = duel(plain(SQUIRTLE, "tackle"), with("effect-spore", RATTATA, "splash")).turn(Lucky())
        assertEquals(listOf(StatusApplied(SideId.PLAYER, Status.SLEEP)), spores.all<StatusApplied>())

        val grass = duel(plain(BULBASAUR, "tackle"), with("effect-spore", RATTATA, "splash")).turn(Lucky())
        assertEquals(emptyList(), grass.abilities())

        val touch = duel(with("poison-touch", SQUIRTLE, "tackle"), plain(RATTATA, "splash")).turn(Lucky())
        assertEquals(listOf(StatusApplied(SideId.RIVAL, Status.POISON)), touch.all<StatusApplied>())
    }

    @Test
    fun `Synchronize gives the status back`() {
        val result = duel(plain(SQUIRTLE, "thunder-wave"), with("synchronize", RATTATA, "splash")).turn(Lucky())

        assertEquals(listOf(SideId.RIVAL to "synchronize"), result.abilities())
        assertEquals(
            listOf(SideId.RIVAL, SideId.PLAYER),
            result.all<StatusApplied>().map { it.side },
        )
    }

    @Test
    fun `Cute Charm infatuates the other gender and Cursed Body disables the move`() {
        val charmed = duel(
            with(NO_ABILITY, SQUIRTLE, "tackle", gender = "male"),
            with("cute-charm", RATTATA, "splash", gender = "female"),
        ).turn(Lucky())
        assertTrue(charmed.state.player.current.infatuated)
        assertTrue(MessageKey.INFATUATED in charmed.messages())
        val healed = charmed.state.withRival { it.copy(hp = it.stats.hp) }
        assertTrue(MessageKey.IMMOBILIZED_BY_LOVE in healed.turn(Lucky()).messages())

        val cursed = duel(plain(SQUIRTLE, "tackle", "water-gun"), with("cursed-body", RATTATA, "splash")).turn(Lucky())
        assertEquals("tackle", cursed.state.player.current.disabled?.move)
        assertFalse(cursed.state.usableMoves(SideId.PLAYER).any { it.id == "tackle" })
        assertFailsWith<IllegalArgumentException> { cursed.state.turn() }
        var state = cursed.state
        repeat(4) {
            state = state.withRival { it.copy(hp = it.stats.hp) }
            state = BattleEngine.playTurn(state, Action.UseMove("water-gun"), Action.UseMove("splash"), Unlucky()).state
        }
        assertNull(state.player.current.disabled)
    }

    @Test
    fun `the status immunities keep their status off and tell of it`() {
        val result = duel(plain(SQUIRTLE, "thunder-wave"), with("limber", RATTATA, "splash")).turn(Lucky())

        assertEquals(listOf(SideId.RIVAL to "limber"), result.abilities())
        assertEquals(listOf(MessageKey.NO_EFFECT), result.messages())
        assertNull(result.state.rival.current.status)

        val breaker = with("mold-breaker", SQUIRTLE, "thunder-wave")
        val broken = duel(breaker, with("limber", RATTATA, "splash")).turn(Lucky())
        assertEquals(Status.PARALYSIS, broken.state.rival.current.status)
    }

    @Test
    fun `the absorbing abilities take the move instead`() {
        val hurt = duel(plain(SQUIRTLE, "water-gun"), with("water-absorb", RATTATA, "splash"))
            .withRival { it.copy(hp = 1) }.turn()
        assertEquals(listOf(SideId.RIVAL to "water-absorb"), hurt.abilities())
        assertEquals(SideId.RIVAL, hurt.all<Heal>().single().side)
        assertEquals(0, hurt.damageTo(SideId.RIVAL))

        val rod = duel(plain(SQUIRTLE, "thunder-shock"), with("lightning-rod", RATTATA, "splash")).turn()
        assertEquals(1, rod.state.rival.current.stage(Stat.SPECIAL_ATTACK))

        val fire = duel(plain(CHARMANDER, "ember"), with("flash-fire", RATTATA, "splash")).turn()
        assertEquals(listOf(Boost(SideId.RIVAL, "fire")), fire.all<Boost>())
        assertTrue(fire.state.rival.current.flashFired)

        val floating = duel(plain(SQUIRTLE, "earthquake"), with("levitate", RATTATA, "splash")).turn()
        assertEquals(listOf(MessageKey.NO_EFFECT), floating.messages())

        val quiet = duel(plain(SQUIRTLE, "growl"), with("soundproof", RATTATA, "splash")).turn()
        assertEquals(listOf(SideId.RIVAL to "soundproof"), quiet.abilities())

        val coated = duel(plain(SQUIRTLE, "sleep-powder"), with("overcoat", RATTATA, "splash")).turn(Lucky())
        assertNull(coated.state.rival.current.status)
    }

    @Test
    fun `the drops of stats of the other side can be blocked`() {
        val result = duel(plain(SQUIRTLE, "growl"), with("clear-body", RATTATA, "splash")).turn()

        assertEquals(listOf(SideId.RIVAL to "clear-body"), result.abilities())
        assertEquals(listOf(MessageKey.STAT_NOT_LOWERED), result.messages())
        assertEquals(0, result.state.rival.current.stage(Stat.ATTACK))
    }

    @Test
    fun `being hit raises stats with Justified, Rattled, Weak Armor and Anger Point`() {
        fun hitBy(move: String, ability: String, lucky: Boolean = false) =
            duel(plain(SQUIRTLE, move), with(ability, RATTATA, "splash"))
                .turn(if (lucky) Lucky() else Unlucky()).state.rival.current.stages

        assertEquals(mapOf(Stat.ATTACK to 1), hitBy("bite", "justified"))
        assertEquals(mapOf(Stat.SPEED to 1), hitBy("bite", "rattled"))
        assertEquals(mapOf(Stat.DEFENSE to -1, Stat.SPEED to 2), hitBy("tackle", "weak-armor"))
        assertEquals(mapOf(Stat.ATTACK to 6), hitBy("tackle", "anger-point", lucky = true))
    }

    @Test
    fun `Moxie grows with each knockout and Aftermath hurts whoever causes it by contact`() {
        val moxie = duel(with("moxie", SQUIRTLE, "tackle"), plain(RATTATA, "splash"))
            .withRival { it.copy(hp = 1) }.turn()
        assertEquals(listOf(SideId.PLAYER to "moxie"), moxie.abilities())
        assertEquals(1, moxie.state.player.current.stage(Stat.ATTACK))

        val aftermath = duel(plain(SQUIRTLE, "tackle"), with("aftermath", RATTATA, "splash"))
            .withRival { it.copy(hp = 1) }.turn()
        val blast = aftermath.all<Damage>().single { it.source == DamageSource.ABILITY }
        assertEquals(SideId.PLAYER, blast.side)
        assertEquals(aftermath.state.player.current.stats.hp / 4, blast.amount)
    }

    @Test
    fun `Sturdy survives a hit from full HP`() {
        val weak = pokemon(RATTATA, 2, "splash").copy(ability = "sturdy")
        val result = duel(plain(SQUIRTLE, "surf"), weak).turn()

        assertEquals(1, result.state.rival.current.hp)
        assertEquals(listOf(MessageKey.ENDURED), result.messages())
    }

    @Test
    fun `abilities change the damage dealt and taken`() {
        val target = plain(RATTATA, "splash")
        val boosted = listOf(
            "adaptability" to "water-gun",
            "technician" to "water-gun",
            "guts" to "tackle",
            "reckless" to "double-edge",
            "iron-fist" to "drain-punch",
            "sheer-force" to "bubble-beam",
            "analytic" to "vital-throw",
        )
        for ((ability, move) in boosted) {
            val statused: (BattleState) -> BattleState = { state ->
                if (ability == "guts") state.withPlayer { it.copy(status = Status.POISON) } else state
            }
            assertTrue(
                damageBy(with(ability, SQUIRTLE, move), target, statused) >
                    damageBy(plain(SQUIRTLE, move), target, statused),
                ability,
            )
        }
        // Its lower accuracy makes it miss with the highest roll, so only the damage is compared
        fun slam(ability: String) = damage(
            combatant(with(ability, SQUIRTLE, "tackle")),
            combatant(target),
            40,
            "normal",
            physical = true,
        )
        assertTrue(slam("hustle") > slam(NO_ABILITY))
        val reduced = listOf("thick-fat" to "ember", "multiscale" to "tackle")
        for ((ability, move) in reduced) {
            assertTrue(
                damageBy(plain(SQUIRTLE, move), with(ability, RATTATA, "splash")) <
                    damageBy(plain(SQUIRTLE, move), target),
                ability,
            )
        }
        assertTrue(
            damageBy(plain(CHARMANDER, "ember"), with("dry-skin", RATTATA, "splash")) >
                damageBy(plain(CHARMANDER, "ember"), target),
        )
        // With HP to spare, so a weakness does not knock it out either way
        val sturdier: (BattleState) -> BattleState = { state ->
            state.withRival { it.copy(hp = 999, stats = it.stats.copy(hp = 999)) }
        }
        assertTrue(
            damageBy(plain(SQUIRTLE, "water-gun"), with("filter", GEODUDE, "splash"), sturdier) <
                damageBy(plain(SQUIRTLE, "water-gun"), plain(GEODUDE, "splash"), sturdier),
        )
        assertTrue(
            damageBy(with("tinted-lens", SQUIRTLE, "water-gun"), plain(BULBASAUR, "splash")) >
                damageBy(plain(SQUIRTLE, "water-gun"), plain(BULBASAUR, "splash")),
        )
        assertTrue(damageBy(with("scrappy", SQUIRTLE, "tackle"), plain(GASTLY, "splash")) > 0)
    }

    @Test
    fun `Unaware ignores stages and Battle Armor avoids critical hits`() {
        val raised: (BattleState) -> BattleState = { state ->
            state.withRival { it.copy(stages = mapOf(Stat.DEFENSE to 6)) }
        }
        val attacker = plain(SQUIRTLE, "tackle")
        val target = plain(RATTATA, "splash")
        assertEquals(damageBy(attacker, target), damageBy(with("unaware", SQUIRTLE, "tackle"), target, raised))

        val armored = duel(attacker, with("battle-armor", RATTATA, "splash")).turn(Lucky())
        assertEquals(emptyList(), armored.all<BattleEvent.Critical>())
    }

    @Test
    fun `abilities change the accuracy and the speed`() {
        val tackle = Pokedex.move("tackle")
        val growl = Pokedex.move("growl")
        val slam = Pokedex.move("mega-punch")
        fun one(ability: String) = combatant(with(ability, RATTATA, "splash"))
        val other = one(NO_ABILITY)

        assertEquals(checkNotNull(slam.accuracy) * 13 / 10, hitChance(slam, one("compound-eyes"), other))
        assertEquals(checkNotNull(tackle.accuracy) * 4 / 5, hitChance(tackle, one("hustle"), other))
        assertNull(hitChance(slam, one("no-guard"), other))
        assertEquals(50, hitChance(growl, other, one("wonder-skin")))
        val dizzy = one("tangled-feet").copy(confusion = 2)
        assertEquals(checkNotNull(tackle.accuracy) / 2, hitChance(tackle, other, dizzy))

        val quick = one("quick-feet").copy(status = Status.PARALYSIS)
        assertEquals(other.speed() * 3 / 2, quick.speed())
    }

    @Test
    fun `abilities that stop recoil, indirect damage, flinching and explosions`() {
        val rock = duel(with("rock-head", SQUIRTLE, "double-edge"), plain(RATTATA, "splash")).turn()
        assertEquals(0, rock.damageTo(SideId.PLAYER))

        val guarded = duel(with("magic-guard", SQUIRTLE, "splash"), plain(RATTATA, "splash"))
            .withPlayer { it.copy(status = Status.BURN) }.turn()
        assertEquals(0, guarded.damageTo(SideId.PLAYER))

        val damp = duel(plain(SQUIRTLE, "self-destruct"), with("damp", RATTATA, "splash")).turn()
        assertEquals(listOf(SideId.RIVAL to "damp"), damp.abilities())
        assertFalse(damp.state.player.current.fainted)

        val ooze = duel(plain(SQUIRTLE, "absorb"), with("liquid-ooze", RATTATA, "splash")).turn()
        assertTrue(ooze.all<Damage>().any { it.side == SideId.PLAYER && it.source == DamageSource.ABILITY })

        val linked = duel(with("skill-link", SQUIRTLE, "fury-attack"), plain(RATTATA, "splash")).turn(Lucky())
        assertEquals(5, linked.all<Damage>().size)
    }

    @Test
    fun `flinching, sleeping and status at the end of the turn`() {
        val stench = duel(with("stench", PIKACHU, "tackle"), with("steadfast", RATTATA, "splash")).turn(Lucky())
        assertTrue(MessageKey.FLINCHED in stench.messages())
        assertEquals(1, stench.state.rival.current.stage(Stat.SPEED))

        val early = duel(with("early-bird", SQUIRTLE, "tackle"), plain(RATTATA, "splash"))
            .withPlayer { it.copy(status = Status.SLEEP, statusTurns = 2) }.turn()
        assertTrue(early.all<StatusCured>().any { it.side == SideId.PLAYER })

        val shed = duel(with("shed-skin", SQUIRTLE, "splash"), plain(RATTATA, "splash"))
            .withPlayer { it.copy(status = Status.BURN) }.turn(Lucky())
        assertEquals(listOf(SideId.PLAYER to "shed-skin"), shed.abilities())
        assertEquals(0, shed.damageTo(SideId.PLAYER))
    }

    @Test
    fun `Pressure costs two PP and leaving recovers with Regenerator and Natural Cure`() {
        val pressed = duel(plain(SQUIRTLE, "tackle"), with("pressure", RATTATA, "splash")).turn()
        val move = pressed.state.player.current.moves.single()
        assertEquals(move.maxPp - 2, move.pp)

        fun leave(ability: String): Combatant {
            val state = BattleEngine.start(
                listOf(with(ability, SQUIRTLE, "splash"), plain(CHARMANDER, "splash")),
                listOf(plain(RATTATA, "splash")),
                TRAINER,
                Unlucky(),
            ).state.withPlayer { it.copy(hp = 1, status = Status.PARALYSIS) }
            return BattleEngine.playTurn(state, Action.Switch(1), Action.UseMove("splash"), Unlucky())
                .state.player.members.first()
        }
        assertEquals(1 + leave(NO_ABILITY).stats.hp / 3, leave("regenerator").hp)
        assertNull(leave("natural-cure").status)
    }

    @Test
    fun `Arena Trap and Magnet Pull keep the one in front, and Run Away still flees`() {
        val wild = BattleRules(OpponentKind.WILD, canFlee = true)
        fun trapped(ability: String) = BattleEngine.start(
            listOf(with(ability, RATTATA, "splash"), plain(SQUIRTLE, "splash")),
            listOf(with("arena-trap", CHARMANDER, "splash")),
            wild,
            Unlucky(),
        )

        val result = trapped(NO_ABILITY)

        assertEquals(listOf(SideId.RIVAL to "arena-trap"), result.abilities())
        assertEquals(listOf(MessageKey.TRAPPED), result.messages())
        assertTrue(result.state.trapped(SideId.PLAYER))
        for (action in listOf(Action.Switch(1), Action.Flee)) {
            assertFailsWith<IllegalArgumentException> {
                BattleEngine.playTurn(result.state, action, Action.UseMove("splash"), Unlucky())
            }
        }
        val away = BattleEngine.playTurn(trapped("run-away").state, Action.Flee, Action.UseMove("splash"), Unlucky())
        assertEquals(Outcome.FLED, away.state.outcome)

        val floating = duel(with("levitate", RATTATA, "splash"), with("arena-trap", CHARMANDER, "splash"))
        assertFalse(floating.trapped(SideId.PLAYER))
        val magnet = duel(plain(RATTATA, "splash"), with("magnet-pull", CHARMANDER, "splash"))
        assertFalse(magnet.trapped(SideId.PLAYER))
    }

    @Test
    fun `Rivalry depends on the genders`() {
        val male = combatant(with("rivalry", RATTATA, "splash", gender = "male"))
        val female = combatant(with(NO_ABILITY, RATTATA, "splash", gender = "female"))

        assertEquals(1.25, rivalry(male, male))
        assertEquals(0.75, rivalry(male, female))
        assertEquals(1.0, rivalry(male, combatant(plain(RATTATA, "splash"))))
    }
}
