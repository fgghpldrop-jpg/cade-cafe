/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        cade: {
          ink: '#0e1116',
          mist: '#e6eaef',
          fog: '#f4f6f8',
          line: '#d5d8e0',
          mute: '#5c6775',
          accent: '#0b6e4f',
          'accent-hot': '#095c42',
          ember: '#c45c26',
          glow: '#1a9b72',
        },
        primary: '#0b6e4f',
      },
      fontFamily: {
        display: ['var(--font-display)', 'system-ui', 'sans-serif'],
        sans: ['var(--font-body)', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 1px 0 rgba(14,17,22,0.04), 0 10px 30px -12px rgba(14,17,22,0.12)',
        lift: '0 18px 40px -20px rgba(14,17,22,0.28)',
        inset: 'inset 0 1px 0 rgba(255,255,255,0.6)',
      },
      backgroundImage: {
        'cade-mesh':
          'radial-gradient(ellipse 80% 60% at 10% -10%, rgba(11,110,79,0.18), transparent 55%), radial-gradient(ellipse 60% 50% at 100% 0%, rgba(196,92,38,0.12), transparent 50%), radial-gradient(ellipse 50% 40% at 80% 100%, rgba(11,110,79,0.08), transparent 45%)',
        'cade-grain':
          'url("data:image/svg+xml,%3Csvg viewBox=\'0 0 200 200\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cfilter id=\'n\'%3E%3CfeTurbulence type=\'fractalNoise\' baseFrequency=\'0.85\' numOctaves=\'3\' stitchTiles=\'stitch\'/%3E%3C/filter%3E%3Crect width=\'100%25\' height=\'100%25\' filter=\'url(%23n)\' opacity=\'0.045\'/%3E%3C/svg%3E")',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'soft-pulse': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.55' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.45s ease-out both',
        'soft-pulse': 'soft-pulse 1.6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
