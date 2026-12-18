/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
    "./client/index.html",
    "./client/src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        'powder-blue': {
          DEFAULT: '#8DB9F0',
          50: '#f2f7fd',
          100: '#e5f0fb',
          200: '#cbe0f8',
          300: '#b0d1f4',
          400: '#8DB9F0', // Exact Powder Blue
          500: '#72a5e8',
          600: '#5690df',
          700: '#3d79cc',
          800: '#2b5ea3',
          900: '#1e4477',
        },
        'soft-lavender': {
          DEFAULT: '#E9E8F8',
          50: '#fbfbfe',
          100: '#f5f4fc',
          200: '#E9E8F8', // Exact Soft Lavender
          300: '#dcd9f4',
          400: '#cbc7ed',
          500: '#b4afe3',
          600: '#9b94d6',
          700: '#7f76c5',
          800: '#645ba8',
          900: '#48407f',
        },
        'warm-peach': {
          DEFAULT: '#F5B69E',
          50: '#fef8f6',
          100: '#fdf1eb',
          200: '#fbe2d7',
          300: '#f8d2c3',
          400: '#F5B69E', // Exact Warm Sunset Peach
          500: '#ee9b7c',
          600: '#e47a54',
          700: '#c75932',
          800: '#9e4222',
          900: '#77331a',
        },
        brand: {
          50: '#f2f7fd',
          100: '#e5f0fb',
          200: '#cbe0f8',
          300: '#b0d1f4',
          400: '#8DB9F0',
          500: '#8DB9F0', // Powder Blue as Primary Brand
          600: '#72a5e8',
          700: '#5690df',
          800: '#3d79cc',
          900: '#1e4477',
          accent: '#F5B69E', // Warm Sunset Peach as Accent
        },
        dark: {
          bg: '#090d16',
          surface: '#0f1524',
          card: '#141c2e',
          border: 'rgba(233, 232, 248, 0.12)',
          hover: '#1b243b',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      borderRadius: {
        'sm': '6px',
        'DEFAULT': '10px',
        'md': '10px',
        'lg': '16px',
        'xl': '24px',
        '2xl': '32px',
      },
      boxShadow: {
        'glass': '0 8px 32px 0 rgba(0, 0, 0, 0.28)',
        'glow': '0 0 25px -5px rgba(141, 185, 240, 0.45)',
        'glow-accent': '0 0 25px -5px rgba(245, 182, 158, 0.45)',
        'glow-peach': '0 0 25px -5px rgba(245, 182, 158, 0.45)',
        'card-dark': '0 10px 30px -10px rgba(0, 0, 0, 0.5)',
      }
    },
  },
  plugins: [],
}
