import type { IconDefinition } from '@fortawesome/free-solid-svg-icons';
import { faAnglesRight } from '@fortawesome/free-solid-svg-icons/faAnglesRight';
import { faArrowDown } from '@fortawesome/free-solid-svg-icons/faArrowDown';
import { faArrowTrendUp } from '@fortawesome/free-solid-svg-icons/faArrowTrendUp';
import { faArrowTurnUp } from '@fortawesome/free-solid-svg-icons/faArrowTurnUp';
import { faAsterisk } from '@fortawesome/free-solid-svg-icons/faAsterisk';
import { faBed } from '@fortawesome/free-solid-svg-icons/faBed';
import { faBolt } from '@fortawesome/free-solid-svg-icons/faBolt';
import { faBullseye } from '@fortawesome/free-solid-svg-icons/faBullseye';
import { faCaretUp } from '@fortawesome/free-solid-svg-icons/faCaretUp';
import { faCertificate } from '@fortawesome/free-solid-svg-icons/faCertificate';
import { faChampagneGlasses } from '@fortawesome/free-solid-svg-icons/faChampagneGlasses';
import { faCircle } from '@fortawesome/free-solid-svg-icons/faCircle';
import { faCloud } from '@fortawesome/free-solid-svg-icons/faCloud';
import { faCloudMoon } from '@fortawesome/free-solid-svg-icons/faCloudMoon';
import { faDiamond } from '@fortawesome/free-solid-svg-icons/faDiamond';
import { faDownLeftAndUpRightToCenter } from '@fortawesome/free-solid-svg-icons/faDownLeftAndUpRightToCenter';
import { faDroplet } from '@fortawesome/free-solid-svg-icons/faDroplet';
import { faExplosion } from '@fortawesome/free-solid-svg-icons/faExplosion';
import { faFeather } from '@fortawesome/free-solid-svg-icons/faFeather';
import { faHeart } from '@fortawesome/free-solid-svg-icons/faHeart';
import { faHouseCrack } from '@fortawesome/free-solid-svg-icons/faHouseCrack';
import { faLeaf } from '@fortawesome/free-solid-svg-icons/faLeaf';
import { faLightbulb } from '@fortawesome/free-solid-svg-icons/faLightbulb';
import { faMeteor } from '@fortawesome/free-solid-svg-icons/faMeteor';
import { faMoon } from '@fortawesome/free-solid-svg-icons/faMoon';
import { faMusic } from '@fortawesome/free-solid-svg-icons/faMusic';
import { faPlane } from '@fortawesome/free-solid-svg-icons/faPlane';
import { faPlus } from '@fortawesome/free-solid-svg-icons/faPlus';
import { faQuestion } from '@fortawesome/free-solid-svg-icons/faQuestion';
import { faRainbow } from '@fortawesome/free-solid-svg-icons/faRainbow';
import { faRotateRight } from '@fortawesome/free-solid-svg-icons/faRotateRight';
import { faSeedling } from '@fortawesome/free-solid-svg-icons/faSeedling';
import { faShare } from '@fortawesome/free-solid-svg-icons/faShare';
import { faSpa } from '@fortawesome/free-solid-svg-icons/faSpa';
import { faSquare } from '@fortawesome/free-solid-svg-icons/faSquare';
import { faStar } from '@fortawesome/free-solid-svg-icons/faStar';
import { faStarOfLife } from '@fortawesome/free-solid-svg-icons/faStarOfLife';
import { faStopwatch } from '@fortawesome/free-solid-svg-icons/faStopwatch';
import { faTornado } from '@fortawesome/free-solid-svg-icons/faTornado';
import { faTrophy } from '@fortawesome/free-solid-svg-icons/faTrophy';
import { faWandMagicSparkles } from '@fortawesome/free-solid-svg-icons/faWandMagicSparkles';
import { faWater } from '@fortawesome/free-solid-svg-icons/faWater';
import { faWind } from '@fortawesome/free-solid-svg-icons/faWind';
import { TranslationKey } from '../../../i18n/translations';
import { BALLS, DEFAULT_THROW } from '../balls/ball-catalog';
import { BallAnimation, BurstStyle, FlightStyle, ImpactStyle } from '../balls/ball.model';

/** A Font Awesome drawing, or the character itself when Font Awesome has none for it */
export type EffectSymbol = { name: string; viewBox: string; path: string } | { glyph: string };

/** What a part of the animation is, in the order the parts are seen */
export const EFFECT_KINDS = ['flight', 'trail', 'impact', 'burst'] as const;
export type EffectKind = (typeof EFFECT_KINDS)[number];
export type EffectStyle = FlightStyle | ImpactStyle | BurstStyle | 'trail';

export type BallEffect = {
  kind: EffectKind;
  /** Class that gives it the colour of its kind */
  tint: string;
  style: EffectStyle;
  nameKey: TranslationKey;
  descriptionKey: TranslationKey;
  /** Decorative: the name says the same */
  symbol: EffectSymbol;
};

const FLIGHT_ICONS: Record<FlightStyle, IconDefinition> = {
  arc: faRainbow,
  lob: faArrowTurnUp,
  curve: faShare,
  dart: faBullseye,
  float: faCloud,
  zigzag: faArrowTrendUp,
  corkscrew: faTornado,
  drop: faArrowDown,
  warp: faWandMagicSparkles,
};

const IMPACT_ICONS: Record<ImpactStyle, IconDefinition> = {
  flash: faLightbulb,
  shockwave: faExplosion,
  quake: faHouseCrack,
  darkness: faCloudMoon,
  ripple: faWater,
  implosion: faDownLeftAndUpRightToCenter,
};

const SHAPE_ICONS = {
  circle: faCircle,
  square: faSquare,
  star: faStar,
};

/** The particles of the catalog that Font Awesome can draw */
const PARTICLE_ICONS: Partial<Record<string, IconDefinition>> = {
  '🍂': faLeaf,
  '🍃': faSeedling,
  '↻': faRotateRight,
  '⏱': faStopwatch,
  '✦': faStarOfLife,
  '✧': faAsterisk,
  '✚': faPlus,
  '⚡': faBolt,
  '🎉': faChampagneGlasses,
  '💧': faDroplet,
  '▲': faCaretUp,
  '☾': faMoon,
  '»': faAnglesRight,
  '♫': faMusic,
  '❤': faHeart,
  '🌸': faSpa,
  '🏆': faTrophy,
  '💤': faBed,
  '◆': faDiamond,
  '?': faQuestion,
  '💨': faWind,
  '🪶': faFeather,
  '✈': faPlane,
  '✴': faCertificate,
};

function drawing({ iconName, icon }: IconDefinition): EffectSymbol {
  const [width, height, , , path] = icon;
  // Only duotone icons come in several paths
  return { name: iconName, viewBox: `0 0 ${width} ${height}`, path: [path].flat().join(' ') };
}

function particleSymbol(particle: BallAnimation['particle']): EffectSymbol {
  if (typeof particle === 'string') {
    return drawing(SHAPE_ICONS[particle]);
  }
  const icon = PARTICLE_ICONS[particle.text];
  return icon ? drawing(icon) : { glyph: particle.text };
}

type KindTexts = { name: TranslationKey; when: TranslationKey; tint: string };

/** How each kind is called and coloured. Tailwind only keeps the classes written in full */
export const KINDS: Record<EffectKind, KindTexts> = {
  flight: { name: 'effects.kindFlight', when: 'effects.whenFlight', tint: 'effect-flight' },
  trail: { name: 'effects.kindTrail', when: 'effects.whenTrail', tint: 'effect-trail' },
  impact: { name: 'effects.kindImpact', when: 'effects.whenImpact', tint: 'effect-impact' },
  burst: { name: 'effects.kindBurst', when: 'effects.whenBurst', tint: 'effect-burst' },
};

function effect(kind: EffectKind, style: EffectStyle, symbol: EffectSymbol): BallEffect {
  return {
    kind,
    tint: KINDS[kind].tint,
    style,
    symbol,
    nameKey: `effects.${style}`,
    descriptionKey: `effects.${style}Info`,
  };
}

/**
 * What the player will see when throwing a ball, in the order it happens. It is read from
 * the animation, so a new ball describes itself.
 */
export function ballEffects({ flight, impact, burst, particle, trail }: BallAnimation) {
  return [
    effect('flight', flight, drawing(FLIGHT_ICONS[flight])),
    ...(trail ? [effect('trail', 'trail', drawing(faMeteor))] : []),
    effect('impact', impact, drawing(IMPACT_ICONS[impact])),
    effect('burst', burst, particleSymbol(particle)),
  ];
}

/** An effect with an animation that shows it */
export type EffectExample = { effect: BallEffect; animation: BallAnimation };

/** What tells an effect apart from the rest, e.g. `impact.flash` */
export function effectKey({ kind, style }: Pick<BallEffect, 'kind' | 'style'>): string {
  return `${kind}.${style}`;
}

/** The effects every throw shows for now, which the guide always has */
export const DEFAULT_EFFECTS: readonly string[] = ballEffects(DEFAULT_THROW).map(effectKey);

/** Every animation there is: the default throw and those kept in the catalog */
const ALL_ANIMATIONS = [DEFAULT_THROW, ...BALLS.map(({ animation }) => animation)];

/** The keys of every effect there is */
export const KNOWN_EFFECTS: ReadonlySet<string> = new Set(
  ALL_ANIMATIONS.flatMap((animation) => ballEffects(animation).map(effectKey)),
);

/**
 * The effects in `seen`, by kind, each with the first animation that shows it, in the order of
 * the catalog
 */
export function effectGuide(seen: ReadonlySet<string>) {
  const examples = new Map<string, EffectExample>();
  for (const animation of ALL_ANIMATIONS) {
    for (const found of ballEffects(animation)) {
      const key = effectKey(found);
      if (seen.has(key) && !examples.has(key)) {
        examples.set(key, { effect: found, animation });
      }
    }
  }
  return EFFECT_KINDS.map((kind) => ({
    kind,
    ...KINDS[kind],
    examples: [...examples.values()].filter((example) => example.effect.kind === kind),
  })).filter((group) => group.examples.length);
}
