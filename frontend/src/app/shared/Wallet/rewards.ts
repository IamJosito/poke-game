import rewards from './rewards.json';

/**
 * What the game pays, to explain it to the trainer. The server has the same amounts and is the
 * one that pays: these are only shown.
 */
export const REWARDS = {
  release: rewards.release,
  /** Each arcade capture pays this much as it happens, up to the most of a game */
  arcadePerCapture: rewards.arcadePerCapture,
  arcadeMax: rewards.arcadeMax,
} as const;
