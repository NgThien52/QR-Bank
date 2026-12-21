/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#141C2B',
        surface: '#1E293B',
        inputBg: '#151F32',
        pillBg: '#26344E',
        btnSecondary: '#26344E',
        border: '#334155',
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
