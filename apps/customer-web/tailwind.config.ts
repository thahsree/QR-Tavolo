import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        tavolo: {
          red: '#E11D23',
          'red-hover': '#C5161B',
          'red-light': '#FEE2E2',
          black: '#111111',
          surface: '#F8F9FA',
          border: '#E4E4E7',
        },
      },
      borderRadius: {
        'tavolo-q': '10px',
      },
    },
  },
  plugins: [],
};

export default config;
