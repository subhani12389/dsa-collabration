/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        darkBg: '#1e1e2e',
        darkSurface: '#2a2a3e',
        darkBorder: '#3e3e56',
        accentPurple: '#7c6af7',
        accentPurpleHover: '#6955e0',
        textPrimary: '#f8f8f2',
        textSecondary: '#a78bfa',
        textMuted: '#9ca3af',
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
        sans: ['Inter', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
