import PrimeUI from 'tailwindcss-primeui';

module.exports = {
  content: ['./src/**/*.{html,ts}'],
  theme: {
    extend: {
      colors: {
        // Surfaces and colours of the new style (1.6.0): each theme sets these variables (_pokegame.scss)
        pg: {
          bg: 'var(--bg)',
          side: 'var(--side)',
          panel: 'var(--panel)',
          inner: 'var(--inner)',
          line: 'var(--line)',
          line2: 'var(--line2)',
          card: 'var(--card)',
          card2: 'var(--card2)',
          cline: 'var(--cline)',
          ink: 'var(--ink)',
          ink2: 'var(--ink2)',
          mut: 'var(--mut)',
          navt: 'var(--navt)',
          navb: 'var(--navb)',
          deep: 'var(--deep)',
          track: 'var(--track)',
          cardt: 'var(--cardt)',
          cardb: 'var(--cardb)',
          edge: 'var(--edge)',
          ctrl: 'var(--ctrl)',
          trackl: 'var(--trackl)',
          tagb: 'var(--tagb)',
          tagd: 'var(--tagd)',
          navh: 'var(--navh)',
          soft: 'var(--soft)',
          innerh: 'var(--innerh)',
          avab: 'var(--avab)',
          avat: 'var(--avat)',
          avad: 'var(--avad)',
          scr: 'var(--scr)',
          txt: 'var(--txt)',
          red: 'var(--red)',
          red2: 'var(--red2)',
          gold: 'var(--gold)',
          gold2: 'var(--gold2)',
          green: 'var(--green)',
          green2: 'var(--green2)',
          blue: 'var(--blue)',
          blue2: 'var(--blue2)',
          vio: 'var(--vio)',
        },
        purple: {
          0: '#ffffff',
          50: '#f3f5ff',
          100: '#e7ebff',
          200: '#c4ccff',
          300: '#a0adff',
          400: '#7d8eff',
          500: '#3b4cca', // color base
          600: '#3240ab',
          700: '#29358d',
          800: '#20296e',
          900: '#171e50',
          950: '#0c102d',
        },

        yellow: {
          0: '#ffffff',
          50: '#fffef0',
          100: '#fffce0',
          200: '#fff7b3',
          300: '#fff185',
          400: '#ffeb57',
          500: '#ffde00', // color base
          600: '#d9bd00',
          700: '#b39c00',
          800: '#8c7b00',
          900: '#665a00',
          950: '#3d3600',
        },
      },
      // Ground of the loading screen: it moves in steps, like the pixel art on it
      keyframes: {
        ground: { to: { backgroundPositionX: '-48px' } },
      },
      animation: {
        ground: 'ground 0.8s steps(8) infinite',
      },
      fontFamily: {
        barlow: ['"Barlow Semi Condensed"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [PrimeUI],
};
