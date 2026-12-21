/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          bg: '#080E19',
          surface: '#111B2B',
          elevated: '#17243A',
          primary: '#22C55E',
          secondary: '#8B5CF6',
          text: '#F8FAFC',
          muted: '#94A3B8',
          danger: '#EF4444',
          warning: '#F59E0B',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Space Grotesk', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        broadcast: '0 20px 50px -12px rgba(0, 0, 0, 0.55)',
        glowPrimary: '0 0 28px -6px rgba(34, 197, 94, 0.38)',
        glowSecondary: '0 0 28px -6px rgba(139, 92, 246, 0.38)',
      },
      backgroundImage: {
        'broadcast-grid':
          'radial-gradient(circle at 1px 1px, rgba(148, 163, 184, 0.08) 1px, transparent 0)',
      },
    },
  },
  plugins: [],
};
