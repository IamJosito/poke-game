import summaries from './item-summaries.json';

type Texts = { es: string; en: string };

/** What each thing to hold on sale does, in few words; `long` where there is room for a sentence */
const SUMMARIES = summaries as Record<string, Texts & { long?: Texts }>;

/** What an item to hold does, short enough for a card, or `null` when it is not on sale */
export function itemSummary(id: string, language: keyof Texts, short = false): string | null {
  const summary = SUMMARIES[id];
  return summary ? (short ? summary : (summary.long ?? summary))[language] : null;
}
