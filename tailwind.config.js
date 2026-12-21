/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#1B2436',
        surface: '#243046',
        inputBg: '#182030',
        pillBg: '#182030',
        btnSecondary: '#182030',
        border: '#384866',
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
