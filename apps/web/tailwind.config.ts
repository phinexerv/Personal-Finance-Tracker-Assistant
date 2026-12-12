import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        background: 'var(--bg)',
        surface: 'var(--surface)',
        'surface-strong': 'var(--surface-strong)',
        'surface-muted': 'var(--surface-muted)',
        border: 'var(--border)',
        primary: {
          DEFAULT: 'var(--primary)',
          hover: 'var(--primary-hover)',
          foreground: 'var(--primary-fg)',
        },
        accent: 'var(--accent)',
        income: 'var(--income)',
        expense: 'var(--expense)',
        transfer: 'var(--transfer)',
        warning: 'var(--warning)',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        glass: '0 10px 36px -8px var(--glass-shadow), inset 0 1px 0 0 var(--glass-highlight)',
        'p3-glow': '0 0 24px -4px rgba(0, 216, 255, 0.45)',
        'p3-crimson': '0 0 22px -4px rgba(255, 31, 83, 0.5)',
      },
    },
  },
  plugins: [],
};

export default config;
