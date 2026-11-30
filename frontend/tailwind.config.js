/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        slate: { 50: '#f7f8fa', 100: '#f2f4f7', 200: '#e4e7ec', 300: '#c5cbd6', 400: '#747c8b', 500: '#626977', 600: '#515866', 700: '#363c49', 800: '#292e39', 900: '#20232d' },
        gray: { 50: '#f7f8fa', 100: '#f2f4f7', 200: '#e4e7ec', 300: '#c5cbd6', 400: '#747c8b', 500: '#626977', 600: '#515866', 700: '#363c49', 800: '#292e39', 900: '#20232d' },
        primary: {
          50: '#eef2ff',
          100: '#e0e7ff',
          200: '#c7d2fe',
          300: '#a5b4fc',
          400: '#818cf8',
          500: '#6366f1',
          600: '#4f46e5',
          700: '#4338ca',
          800: '#3730a3',
          900: '#312e81',
        },
      },
      fontFamily: {
        sans: ['var(--fp-font)'],
      },
      borderRadius: { lg: 'var(--fp-radius)', xl: 'var(--fp-radius)', '2xl': 'var(--fp-radius-lg)', '3xl': 'var(--fp-radius-lg)' },
      boxShadow: { sm: 'var(--fp-shadow-xs)', DEFAULT: 'var(--fp-shadow-sm)', md: 'var(--fp-shadow-md)', lg: 'var(--fp-shadow-md)', xl: 'var(--fp-shadow-lg)', '2xl': 'var(--fp-shadow-lg)' },
      transitionDuration: { DEFAULT: 'var(--fp-duration-hover)', 200: 'var(--fp-duration)', 300: 'var(--fp-duration-overlay)', 500: 'var(--fp-duration)' },
      transitionTimingFunction: { DEFAULT: 'var(--fp-ease)', out: 'var(--fp-ease)' },
      animation: {
        'fade-in': 'fpFade var(--fp-duration) var(--fp-ease) both',
        'fade-in-up': 'fpPageIn var(--fp-duration-overlay) var(--fp-ease) both',
        'scale-in': 'fpPageIn var(--fp-duration) var(--fp-ease) both',
        'slide-in-right': 'fpSlideRight var(--fp-duration-overlay) var(--fp-ease) both',
        'slide-in-down': 'fpDropIn var(--fp-duration) var(--fp-ease) both',
      },
    },
  },
  plugins: [],
}
