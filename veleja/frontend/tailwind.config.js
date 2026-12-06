/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        forest: 'var(--color-forest)',
        water: 'var(--color-water)',
        terracotta: 'var(--color-terracotta)',
        sand: 'var(--color-sand)',
        surface: 'var(--color-surface)',
        ink: 'var(--color-text-primary)',
        muted: 'var(--color-text-secondary)',
        borderline: 'var(--color-border)',
      },
    },
  },
  plugins: [],
};
