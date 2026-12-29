/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#f2f7f2',
          100: '#dfece0',
          200: '#c0d9c2',
          300: '#94be98',
          400: '#659d6b',
          500: '#4a814f',
          600: '#39673e',
          700: '#2d5232',
          800: '#214025',
          900: '#18351c',
          950: '#0d1e10',
        },
      },
    },
  },
  plugins: [],
};
