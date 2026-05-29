/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['DM Sans', 'system-ui', 'sans-serif'],
      },
      colors: {
        surface: {
          DEFAULT: '#f8f7f4',
          card: '#ffffff',
          border: '#e8e6e1',
        },
        ink: {
          DEFAULT: '#1c1917',
          muted: '#57534e',
        },
        accent: {
          DEFAULT: '#0d9488',
          hover: '#0f766e',
        },
      },
    },
  },
  plugins: [],
};
