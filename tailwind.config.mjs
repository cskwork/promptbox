/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}'],
  darkMode: [
    'variant',
    [
      '@media (prefers-color-scheme: dark) { html:not(:has(> head > meta[name="color-scheme"][content="light"])) & }',
      'html:has(> head > meta[name="color-scheme"][content="dark"]) &',
    ],
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Geist Variable',
          'Geist',
          'Pretendard Variable',
          'Pretendard',
          '-apple-system',
          'BlinkMacSystemFont',
          'Apple SD Gothic Neo',
          'Noto Sans KR',
          'ui-sans-serif',
          'system-ui',
          'sans-serif',
        ],
        mono: [
          'JetBrains Mono Variable',
          'JetBrains Mono',
          'SF Mono',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'monospace',
        ],
      },
      colors: {
        ink: {
          50: '#f6f7f9',
          100: '#eceef2',
          200: '#d5d9e0',
          300: '#b1b8c4',
          400: '#8f99ad',
          500: '#525c70',
          600: '#3a4358',
          700: '#2a3145',
          800: '#1a1f30',
          900: '#0e111c',
          950: '#070912',
        },
        // Signature brand color: emerald. Ties into the copy-success green —
        // the whole site is about "copy → use", so the brand IS the success state.
        accent: {
          300: '#6ee7b7',
          400: '#34d399',
          500: '#10b981',
          600: '#059669',
          700: '#047857',
          800: '#065f46',
        },
      },
      maxWidth: {
        '8xl': '88rem',
      },
      keyframes: {
        'caret-blink': {
          '0%, 49%': { opacity: '1' },
          '50%, 100%': { opacity: '0' },
        },
      },
      animation: {
        'caret-blink': 'caret-blink 1.1s steps(1) infinite',
      },
    },
  },
  plugins: [],
};
