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
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Display"',
          '"SF Pro Text"',
          '"Plus Jakarta Sans"',
          'Inter',
          'system-ui',
          'sans-serif',
        ],
        mono: ['"SF Mono"', '"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        glass:
          '0 18px 42px -16px var(--glass-shadow), inset 0 1px 1px 0 var(--glass-highlight)',
        'ios-glow':
          '0 10px 28px -6px rgba(10, 132, 255, 0.5), inset 0 1px 1px rgba(255, 255, 255, 0.5)',
        'ios-crimson':
          '0 10px 26px -6px rgba(255, 59, 48, 0.5), inset 0 1px 1px rgba(255, 255, 255, 0.4)',
        'p3-glow':
          '0 10px 28px -6px rgba(10, 132, 255, 0.45), inset 0 1px 1px rgba(255, 255, 255, 0.45)',
        'p3-crimson':
          '0 10px 26px -6px rgba(255, 59, 48, 0.45), inset 0 1px 1px rgba(255, 255, 255, 0.35)',
      },
    },
  },
  plugins: [],
};

export default config;
