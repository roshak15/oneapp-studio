/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        cmd: '#3b82f6', // modrá pro příkazy
        op: '#ec4899',  // růžová pro operátory a roury
        arg: '#10b981', // zelená pro argumenty a soubory
        flag: '#f97316' // oranžová pro přepínače
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'Fira Code', 'Menlo', 'monospace'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif']
      }
    },
  },
  plugins: [],
}
