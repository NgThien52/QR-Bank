/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        surface: '#FFFFFF',
        canvas: '#F4F6F9',
        card: '#FFFFFF',
        subtle: '#F8FAFC',
        border: '#E2E8F0',
        primary: '#064E3B',
        emeraldAccent: '#059669',
        goldAccent: '#D97706',
        ink: '#0F172A',
        muted: '#475569',
      },
      boxShadow: {
        card: '0 1px 2px rgba(15, 23, 42, 0.04), 0 8px 24px -6px rgba(15, 23, 42, 0.06)',
        'emerald-glow': '0 8px 20px -4px rgba(5, 150, 105, 0.35)',
        'floating-nav': '0 12px 32px -8px rgba(15, 23, 42, 0.14), 0 2px 6px rgba(15, 23, 42, 0.05)',
      },
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
};
