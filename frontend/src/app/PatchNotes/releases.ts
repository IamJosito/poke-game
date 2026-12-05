import { TranslationKey } from '../i18n/translations';

export type Release = {
  version: string;
  dateKey: TranslationKey;
  summaryKey: TranslationKey;
  sections: { titleKey: TranslationKey; itemKeys: TranslationKey[] }[];
};

/** What each version brought, newest first */
export const RELEASES: Release[] = [
  {
    version: '1.0.0',
    dateKey: 'release100.date',
    summaryKey: 'release100.summary',
    sections: [
      {
        titleKey: 'release100.storyTitle',
        itemKeys: [
          'release100.storyGrass',
          'release100.storyCircle',
          'release100.storyBalls',
          'release100.storyMemory',
          'release100.storyReflex',
          'release100.storyScenery',
        ],
      },
      {
        titleKey: 'release100.pokedexTitle',
        itemKeys: [
          'release100.pokedexList',
          'release100.pokedexDetail',
          'release100.pokedexSprites',
          'release100.pokedexRelease',
        ],
      },
      {
        titleKey: 'release100.customTitle',
        itemKeys: [
          'release100.customCard',
          'release100.customCharacters',
          'release100.customSound',
        ],
      },
      {
        titleKey: 'release100.generalTitle',
        itemKeys: [
          'release100.generalAccount',
          'release100.generalMusic',
          'release100.generalLanguages',
          'release100.generalPhones',
          'release100.generalLoading',
        ],
      },
    ],
  },
];
