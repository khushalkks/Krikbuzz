/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          bg: '#F6F9FE',
          surface: '#FFFFFF',
          soft: '#EFF4FB',
          primary: '#16A34A',
          secondary: '#7C3AED',
          ocean: '#0284C7',
          amber: '#D97706',
          coral: '#E11D48',
          text: '#0F172A',
          muted: '#475569',
          border: '#E2E8F0',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Bricolage Grotesque"', 'Outfit', '"Plus Jakarta Sans"', 'sans-serif'],
        editorial: ['"Instrument Serif"', 'Georgia', 'serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        soft: '0 12px 32px -12px rgba(15, 23, 42, 0.08)',
        elevated: '0 24px 54px -16px rgba(15, 23, 42, 0.13)',
        glowEmerald: '0 12px 30px -8px rgba(22, 163, 74, 0.28)',
        glowViolet: '0 12px 30px -8px rgba(124, 58, 237, 0.24)',
        prism: '0 24px 60px -18px rgba(2, 132, 199, 0.16), 0 12px 32px -12px rgba(16, 185, 129, 0.12)',
      },
      backgroundImage: {
        'daylight-mesh':
          'radial-gradient(at 4% 4%, rgba(16, 185, 129, 0.11) 0px, transparent 48%), radial-gradient(at 96% 8%, rgba(56, 189, 248, 0.13) 0px, transparent 46%), radial-gradient(at 88% 85%, rgba(139, 92, 246, 0.10) 0px, transparent 50%), radial-gradient(at 15% 88%, rgba(251, 191, 36, 0.08) 0px, transparent 45%)',
      },
    },
  },
  plugins: [],
};
