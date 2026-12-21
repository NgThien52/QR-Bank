/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#090E17',
        surface: '#131B2E',
        inputBg: '#0B111E',
        pillBg: '#162035',
        btnSecondary: '#1E293B',
        border: '#263248',
        primary: '#2563EB',
        goldAccent: '#F59E0B',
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
