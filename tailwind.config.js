/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./src/**/*.{html,ts,tsx}', './content/**/*.json'],
  theme: {
    extend: {
      colors: {
        // Semantic theme tokens backed by RGB-channel CSS variables
        canvas: 'rgb(var(--bg-canvas) / <alpha-value>)',
        subtle: 'rgb(var(--bg-subtle) / <alpha-value>)',
        surface: 'rgb(var(--bg-surface) / <alpha-value>)',
        card: 'rgb(var(--bg-card) / <alpha-value>)',
        elevated: 'rgb(var(--bg-elevated) / <alpha-value>)',
        line: {
          subtle: 'rgb(var(--border-subtle) / <alpha-value>)',
          DEFAULT: 'rgb(var(--border-default) / <alpha-value>)',
          strong: 'rgb(var(--border-strong) / <alpha-value>)'
        },
        ink: {
          DEFAULT: 'rgb(var(--text-primary) / <alpha-value>)',
          secondary: 'rgb(var(--text-secondary) / <alpha-value>)',
          muted: 'rgb(var(--text-muted) / <alpha-value>)',
          inverse: 'rgb(var(--text-inverse) / <alpha-value>)'
        },
        brand: {
          DEFAULT: 'rgb(var(--accent-brand) / <alpha-value>)',
          text: 'rgb(var(--accent-brand-text) / <alpha-value>)'
        },
        axiom: 'rgb(var(--accent-axiom) / <alpha-value>)',
        catalyst: 'rgb(var(--accent-catalyst) / <alpha-value>)',
        theorem: 'rgb(var(--accent-theorem) / <alpha-value>)',
        auxiliary: 'rgb(var(--accent-auxiliary) / <alpha-value>)',
        danger: 'rgb(var(--accent-danger) / <alpha-value>)',
        success: 'rgb(var(--accent-success) / <alpha-value>)',
        // Backwards-compatible atelier aliases mapped to tokens
        atelier: {
          bg: 'rgb(var(--bg-canvas) / <alpha-value>)',
          surface: 'rgb(var(--bg-surface) / <alpha-value>)',
          card: 'rgb(var(--bg-card) / <alpha-value>)',
          elevated: 'rgb(var(--bg-elevated) / <alpha-value>)',
          border: 'rgb(var(--border-default) / <alpha-value>)',
          chalk: 'rgb(var(--text-primary) / <alpha-value>)',
          muted: 'rgb(var(--text-muted) / <alpha-value>)'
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
