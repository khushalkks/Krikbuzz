/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          bg: '#F4F7FB',
          surface: '#FFFFFF',
          soft: '#EEF3F9',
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
        display: ['Outfit', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        editorial: ['"Instrument Serif"', '"Playfair Display"', 'Georgia', 'serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        soft: '0 10px 30px -10px rgba(15, 23, 42, 0.08)',
        elevated: '0 20px 45px -15px rgba(15, 23, 42, 0.12)',
        glowEmerald: '0 10px 28px -8px rgba(22, 163, 74, 0.28)',
        glowViolet: '0 10px 28px -8px rgba(124, 58, 237, 0.25)',
      },
      backgroundImage: {
        'daylight-mesh':
          'radial-gradient(at 0% 0%, rgba(16, 185, 129, 0.08) 0px, transparent 50%), radial-gradient(at 100% 0%, rgba(124, 58, 237, 0.08) 0px, transparent 50%), radial-gradient(at 50% 100%, rgba(2, 132, 199, 0.07) 0px, transparent 50%)',
      },
    },
  },
  plugins: [],
};
