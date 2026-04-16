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
        night: {
          50: '#f0f0ff',
          100: '#e0e0ff',
          500: '#6366f1',
          600: '#4f46e5',
          700: '#4338ca',
          800: '#1e1b4b',
          900: '#1a1a2e',
          950: '#0d0d1a',
        },
        club: {
          red:     '#e62233',
          'red-dark':  '#c01a28',
          'red-glow':  '#ff3348',
          dark:    '#0a0a0a',
          card:    '#161616',
          surface: '#1e1e1e',
          border:  '#2a2a2a',
          muted:   '#3a3a3a',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'red-glow': '0 0 20px rgba(230, 34, 51, 0.25)',
        'red-sm':   '0 0 8px rgba(230, 34, 51, 0.15)',
      },
    },
  },
  plugins: [],
};

export default config;
