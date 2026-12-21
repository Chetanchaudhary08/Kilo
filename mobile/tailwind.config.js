/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        bg: '#000000',
        card: '#111113',
        line: '#262629',
        ink: '#FFFFFF',
        muted: '#8E8E93',
        raised: '#1C1C1F',
        danger: '#FF453A',
      },
      borderRadius: {
        card: '16px',
      },
    },
  },
  plugins: [],
};
