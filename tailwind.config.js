/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./src/**/*.{html,ts,tsx}', './content/**/*.json'],
  theme: {
    extend: {
      colors: {
        atelier: {
          bg: '#090d16',
          surface: '#111827',
          card: '#161f30',
          elevated: '#1d283d',
          border: '#2a3752',
          chalk: '#eef2f7',
          muted: '#94a3b8'
        }
      },
      fontFamily: {
        display: ['Georgia', 'Cambria', 'Times New Roman', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace']
      }
    }
  },
  plugins: []
};
