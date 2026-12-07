import { Rarity } from '../../Minigames/rarity';
import rewards from './rewards.json';

/**
 * What the game pays, to explain it to the trainer. The server has the same amounts and is the
 * one that pays: these are only shown.
 */
export const REWARDS = {
  /** A capture in the story mode, by the rarity of the species */
  storyCapture: rewards.storyCapture satisfies Record<Rarity, number>,
  /** Once per species, the first time it is caught in the story mode */
  firstCaptureBonus: rewards.firstCaptureBonus,
  /** Shiny tokens for a shiny Pokémon, on top of what the capture pays */
  shinyTokens: rewards.shinyTokens,
  release: rewards.release,
  /** Each arcade capture pays this much as it happens, up to the most of a game */
  arcadePerCapture: rewards.arcadePerCapture,
  arcadeMax: rewards.arcadeMax,
} as const;
