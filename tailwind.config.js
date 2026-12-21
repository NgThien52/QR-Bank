/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#263147',
        surface: '#313F5B',
        inputBg: '#222C40',
        pillBg: '#222C40',
        btnSecondary: '#222C40',
        border: '#475A80',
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
