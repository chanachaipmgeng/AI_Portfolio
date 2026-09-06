/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{html,ts}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#0c1218',
          900: '#15202b',
          700: '#3a4a5a',
          500: '#6b7c8f',
          200: '#d5dde6',
          50: '#f3f6f9',
        },
        field: {
          600: '#1f6b5c',
          500: '#2a8f7a',
          100: '#d9f0ea',
        },
        chalk: '#f7f4ef',
      },
      fontFamily: {
        display: ['"Fraunces"', 'Georgia', 'serif'],
        sans: ['"Sora"', '"Noto Sans Thai"', 'ui-sans-serif', 'sans-serif'],
      },
      keyframes: {
        rise: {
          '0%': { opacity: '0', transform: 'translateY(18px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        drift: {
          '0%, 100%': { transform: 'translate3d(0,0,0)' },
          '50%': { transform: 'translate3d(0,-10px,0)' },
        },
        reveal: {
          '0%': { clipPath: 'inset(0 100% 0 0)' },
          '100%': { clipPath: 'inset(0 0 0 0)' },
        },
      },
      animation: {
        rise: 'rise 0.7s ease-out both',
        'rise-delay': 'rise 0.7s ease-out 0.15s both',
        'rise-late': 'rise 0.7s ease-out 0.3s both',
        drift: 'drift 8s ease-in-out infinite',
        reveal: 'reveal 0.9s ease-out both',
      },
    },
  },
  plugins: [],
};
