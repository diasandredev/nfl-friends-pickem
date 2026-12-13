/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        stadium: {
          base: '#070B12',
          card: '#0E1522',
          surface: '#162033',
          border: '#22304A',
        },
        turf: {
          DEFAULT: '#10B981',
          dark: '#059669',
        },
        gold: {
          DEFAULT: '#F5B82E',
          soft: '#FCD34D',
        },
        redzone: '#EF4444',
      },
      fontFamily: {
        display: ['"Barlow Condensed"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['"DM Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};
