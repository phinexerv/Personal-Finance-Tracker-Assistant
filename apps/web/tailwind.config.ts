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
        obsidian: 'var(--obsidian)',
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
          '0 18px 44px -18px var(--glass-shadow), inset 0 1px 1px 0 var(--glass-highlight)',
        'ios-glow':
          '0 12px 28px -8px rgba(37, 40, 208, 0.42), inset 0 1px 1px rgba(255, 255, 255, 0.35)',
        'ios-obsidian':
          '0 12px 26px -8px rgba(11, 13, 20, 0.42), inset 0 1px 1px rgba(255, 255, 255, 0.22)',
        'ios-crimson':
          '0 10px 26px -6px rgba(239, 68, 68, 0.42), inset 0 1px 1px rgba(255, 255, 255, 0.35)',
        'p3-glow':
          '0 12px 28px -8px rgba(37, 40, 208, 0.38), inset 0 1px 1px rgba(255, 255, 255, 0.35)',
        'p3-crimson':
          '0 10px 26px -6px rgba(239, 68, 68, 0.42), inset 0 1px 1px rgba(255, 255, 255, 0.35)',
      },
    },
  },
  plugins: [],
};

export default config;
