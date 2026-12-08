import PrimeUI from 'tailwindcss-primeui';

module.exports = {
  content: ['./src/**/*.{html,ts}'],
  theme: {
    extend: {
      colors: {
        // Palette of the game screens: each theme sets these variables (styles.scss)
        dex: {
          sky: 'rgb(var(--dex-sky) / <alpha-value>)',
          bar: 'rgb(var(--dex-bar) / <alpha-value>)',
          ink: 'rgb(var(--dex-ink) / <alpha-value>)',
          pill: 'rgb(var(--dex-pill) / <alpha-value>)',
          cream: 'rgb(var(--dex-cream) / <alpha-value>)',
          frame: 'rgb(var(--dex-frame) / <alpha-value>)',
          orange: 'rgb(var(--dex-orange) / <alpha-value>)',
          'orange-ink': 'rgb(var(--dex-orange-ink) / <alpha-value>)',
          red: 'rgb(var(--dex-red) / <alpha-value>)',
          stripe: 'rgb(var(--dex-stripe) / <alpha-value>)',
          card: 'rgb(var(--dex-card) / <alpha-value>)',
          'card-accent': 'rgb(var(--dex-card-accent) / <alpha-value>)',
          'card-row': 'rgb(var(--dex-card-row) / <alpha-value>)',
          'card-ink': 'rgb(var(--dex-card-ink) / <alpha-value>)',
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
      backgroundImage: {
        'dex-stripes':
          'repeating-linear-gradient(#ffffff 0 12px, rgb(var(--dex-stripe)) 12px 24px)',
      },
      fontFamily: {
        pokefont: ['Pokefont', 'sans-serif'],
        notosans: ['"Noto Sans"', 'sans-serif'],
      },
    },
  },
  plugins: [PrimeUI],
};
