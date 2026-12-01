/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        olive: { DEFAULT: '#354B35', 700: '#2B3E2B', 600: '#415A41', 500: '#4C694C', 100: '#E4EADF', 50: '#F0F3EC' },
        herb: { DEFAULT: '#6E8658', 700: '#5A7147', 100: '#E3EAD9' },
        tomato: { DEFAULT: '#C9664B', 700: '#A9503A', 100: '#F7E2DB' },
        golden: { DEFAULT: '#E7B85E', 600: '#D4A247', 100: '#FAF0D7' },
        cream: { DEFAULT: '#F8F5EC', 200: '#F1ECDD', 300: '#EAE4D2' },
        line: '#E8E2D8',
        surface: '#FFFDF8',
        ink: { DEFAULT: '#292820', soft: '#6B655A' },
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
