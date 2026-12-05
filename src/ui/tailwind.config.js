/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // every color reads a CSS variable from styles/tokens.css (palette switch = swap the variables)
        olive: { DEFAULT: 'rgb(var(--brand) / <alpha-value>)', 700: 'rgb(var(--brand-dark) / <alpha-value>)', 600: 'rgb(var(--brand-light) / <alpha-value>)', 500: 'rgb(var(--brand-500) / <alpha-value>)', 100: 'rgb(var(--brand-100) / <alpha-value>)', 50: 'rgb(var(--brand-50) / <alpha-value>)' },
        herb: { DEFAULT: 'rgb(var(--herb) / <alpha-value>)', 500: 'rgb(var(--herb-500) / <alpha-value>)', 600: 'rgb(var(--herb-600) / <alpha-value>)', 700: 'rgb(var(--herb-700) / <alpha-value>)', 100: 'rgb(var(--herb-100) / <alpha-value>)' },
        tomato: { DEFAULT: 'rgb(var(--tomato) / <alpha-value>)', 500: 'rgb(var(--tomato-500) / <alpha-value>)', 600: 'rgb(var(--tomato-600) / <alpha-value>)', 700: 'rgb(var(--tomato-700) / <alpha-value>)', 100: 'rgb(var(--tomato-100) / <alpha-value>)' },
        golden: { DEFAULT: 'rgb(var(--gold) / <alpha-value>)', 600: 'rgb(var(--gold-600) / <alpha-value>)', 100: 'rgb(var(--gold-100) / <alpha-value>)' },
        // one text colour on every gold surface: near-black, 9.7:1 on #FFB627 (QA 2026-12-05)
        goldink: 'rgb(var(--gold-ink) / <alpha-value>)',
        cream: { DEFAULT: 'rgb(var(--cream) / <alpha-value>)', 200: 'rgb(var(--cream-200) / <alpha-value>)', 300: 'rgb(var(--cream-300) / <alpha-value>)' },
        line: 'rgb(var(--line) / <alpha-value>)',
        surface: 'rgb(var(--surface) / <alpha-value>)',
        ink: { DEFAULT: 'rgb(var(--ink) / <alpha-value>)', soft: 'rgb(var(--soft) / <alpha-value>)' },
        success: '#3F7A4A',
        danger: '#B5402F',
        disabled: '#C9C4B7',
      },
      fontFamily: { sans: ['Alexandria', 'system-ui', 'sans-serif'] },
      borderRadius: { card: '24px' },
      keyframes: {
        spinSlow: { to: { transform: 'rotate(360deg)' } },
        steam: { '0%': { opacity: '0', transform: 'translateY(12px) scaleX(1)' }, '40%': { opacity: '.5' }, '100%': { opacity: '0', transform: 'translateY(-36px) scaleX(1.3)' } },
        pulseOnce: { '0%,100%': { transform: 'scale(1)' }, '50%': { transform: 'scale(1.035)' } },
        shimmer: { '100%': { transform: 'translateX(-100%)' } },
      },
      animation: { spinSlow: 'spinSlow 60s linear infinite', steam: 'steam 2.8s ease-out infinite', pulseOnce: 'pulseOnce 1.2s ease-in-out 2', shimmer: 'shimmer 1.6s infinite' },
    },
  },
  plugins: [],
};
