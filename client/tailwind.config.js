/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#6847E8',
          hover: '#5938D0',
          deep: '#4930B8',
          light: '#9275FF',
          lighter: '#BCA9FF',
        },
        brand: {
          primary: '#6847E8',
          'primary-hover': '#5938D0',
          'deep-purple': '#4930B8',
          violet: '#9275FF',
          'light-violet': '#BCA9FF',
          lavender: '#EDE8FF',
          'pale-lavender': '#F7F5FF',
        },
        'dark-bg': '#151321',
        'dark-surface': '#211D32',
        'dark-border': '#39334D',
        surface: {
          light: '#FFFFFF',
          dark: '#211D32',
          subtle: '#F0EDFA',
          'subtle-dark': '#29243D',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        heading: ['Manrope', 'Inter', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      boxShadow: {
        'cw-sm': '0 1px 2px rgba(25, 23, 42, 0.05)',
        'cw-md': '0 4px 12px rgba(25, 23, 42, 0.08)',
        'cw-lg': '0 12px 28px rgba(104, 71, 232, 0.12)',
        'cw-glow': '0 0 20px rgba(104, 71, 232, 0.25)',
      },
    },
  },
  plugins: [],
};
