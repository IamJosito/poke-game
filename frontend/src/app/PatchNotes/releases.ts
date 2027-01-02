import { TranslationKey } from '../i18n/translations';

export type Release = {
  version: string;
  dateKey: TranslationKey;
  sections: { titleKey: TranslationKey; itemKeys: TranslationKey[] }[];
};

/** What each version brought, newest first */
export const RELEASES: Release[] = [
  {
    version: '1.8.0',
    dateKey: 'release180.date',
    sections: [
      {
        titleKey: 'release180.tokensTitle',
        itemKeys: ['release180.tokensShop', 'release180.tokensEarn'],
      },
      {
        titleKey: 'release180.daycareTitle',
        itemKeys: ['release180.daycareBreed'],
      },
      {
        titleKey: 'release180.teamTitle',
        itemKeys: ['release180.teamItems', 'release180.teamExp', 'release180.teamStreak'],
      },
      {
        titleKey: 'release180.generalTitle',
        itemKeys: [
          'release180.generalGift',
          'release180.generalCandy',
          'release180.generalTeams',
          'release180.generalUpgrades',
        ],
      },
    ],
  },
  {
    version: '1.7.0',
    dateKey: 'release170.date',
    sections: [
      {
        titleKey: 'release170.pokemonTitle',
        itemKeys: [
          'release170.pokemonGenerations',
          'release170.pokemonPokedex',
          'release170.pokemonStarter',
        ],
      },
      {
        titleKey: 'release170.battlesTitle',
        itemKeys: [
          'release170.battlesZones',
          'release170.battlesCatch',
          'release170.battlesTournament',
        ],
      },
      {
        titleKey: 'release170.gymsTitle',
        itemKeys: ['release170.gymsLeaders', 'release170.gymsLeague', 'release170.gymsHard'],
      },
      {
        titleKey: 'release170.generalTitle',
        itemKeys: ['release170.generalGuests', 'release170.generalLast'],
      },
    ],
  },
  {
    version: '1.6.1',
    dateKey: 'release161.date',
    sections: [{ titleKey: 'release161.fixesTitle', itemKeys: ['release161.fixesBoxKeys'] }],
  },
  {
    version: '1.6.0',
    dateKey: 'release160.date',
    sections: [
      {
        titleKey: 'release160.battleTitle',
        itemKeys: [
          'release160.battleMoves',
          'release160.battleAnimations',
          'release160.battleTactics',
        ],
      },
      {
        titleKey: 'release160.itemsTitle',
        itemKeys: ['release160.itemsEquip', 'release160.itemsGet', 'release160.itemsRivals'],
      },
      {
        titleKey: 'release160.friendsTitle',
        itemKeys: [
          'release160.friendsPanel',
          'release160.friendsTrades',
          'release160.friendsBattles',
        ],
      },
      {
        titleKey: 'release160.lookTitle',
        itemKeys: ['release160.lookStyle', 'release160.lookSound'],
      },
      {
        titleKey: 'release160.generalTitle',
        itemKeys: ['release160.generalMasterBall', 'release160.generalAdmin'],
      },
    ],
  },
  {
    version: '1.5.0',
    dateKey: 'release150.date',
    sections: [
      {
        titleKey: 'release150.battleTitle',
        itemKeys: [
          'release150.battleStory',
          'release150.battleMoves',
          'release150.battleAbilities',
        ],
      },
      {
        titleKey: 'release150.teamTitle',
        itemKeys: ['release150.teamBox', 'release150.teamStats', 'release150.teamTraining'],
      },
      {
        titleKey: 'release150.reputationTitle',
        itemKeys: ['release150.reputationLevels', 'release150.reputationRewards'],
      },
      {
        titleKey: 'release150.minigameTitle',
        itemKeys: [
          'release150.minigameRounds',
          'release150.minigameEffects',
          'release150.minigameArcade',
        ],
      },
      {
        titleKey: 'release150.generalTitle',
        itemKeys: ['release150.generalAdmin', 'release150.generalPhones'],
      },
    ],
  },
  {
    version: '1.4.0',
    dateKey: 'release140.date',
    sections: [
      {
        titleKey: 'release140.gatherTitle',
        itemKeys: ['release140.gatherFarm', 'release140.gatherMine'],
      },
      {
        titleKey: 'release140.craftTitle',
        itemKeys: ['release140.craftBag', 'release140.craftWorkshop', 'release140.craftBook'],
      },
      {
        titleKey: 'release140.lookTitle',
        itemKeys: ['release140.lookMusic', 'release140.lookSettings', 'release140.lookStyle'],
      },
      {
        titleKey: 'release140.adminTitle',
        itemKeys: ['release140.adminBatch', 'release140.adminPrices', 'release140.adminTesters'],
      },
      {
        titleKey: 'release140.generalTitle',
        itemKeys: ['release140.generalPhones'],
      },
    ],
  },
  {
    version: '1.3.0',
    dateKey: 'release130.date',
    sections: [
      {
        titleKey: 'release130.signupTitle',
        itemKeys: ['release130.signupCode', 'release130.signupForms', 'release130.signupPassword'],
      },
      {
        titleKey: 'release130.accountTitle',
        itemKeys: [
          'release130.accountForgot',
          'release130.accountChange',
          'release130.accountSecurity',
        ],
      },
      {
        titleKey: 'release130.lookTitle',
        itemKeys: ['release130.lookThemes', 'release130.lookCards', 'release130.lookShop'],
      },
      {
        titleKey: 'release130.adminTitle',
        itemKeys: ['release130.adminAccess', 'release130.adminResources'],
      },
      {
        titleKey: 'release130.noticesTitle',
        itemKeys: ['release130.noticesGift', 'release130.noticesReset'],
      },
      {
        titleKey: 'release130.generalTitle',
        itemKeys: ['release130.generalAdmin'],
      },
    ],
  },
  {
    version: '1.2.0',
    dateKey: 'release120.date',
    sections: [
      {
        titleKey: 'release120.moneyTitle',
        itemKeys: [
          'release120.moneyWallet',
          'release120.moneyBalls',
          'release120.moneyShop',
          'release120.moneySame',
        ],
      },
      {
        titleKey: 'release120.berryTitle',
        itemKeys: ['release120.berryUse', 'release120.berryEffects'],
      },
      {
        titleKey: 'release120.boxTitle',
        itemKeys: ['release120.boxProtect', 'release120.boxSelect', 'release120.boxTrash'],
      },
      {
        titleKey: 'release120.generalTitle',
        itemKeys: ['release120.generalLanguage'],
      },
    ],
  },
  {
    version: '1.1.0',
    dateKey: 'release110.date',
    sections: [
      {
        titleKey: 'release110.boxTitle',
        itemKeys: [
          'release110.boxCopies',
          'release110.boxSlots',
          'release110.boxSort',
          'release110.boxRelease',
        ],
      },
      {
        titleKey: 'release110.menuTitle',
        itemKeys: [
          'release110.menuSidebar',
          'release110.menuDrawer',
          'release110.menuSound',
          'release110.menuBack',
        ],
      },
      {
        titleKey: 'release110.generalTitle',
        itemKeys: ['release110.generalLinks', 'release110.generalPatchNotes'],
      },
    ],
  },
  {
    version: '1.0.0',
    dateKey: 'release100.date',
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
