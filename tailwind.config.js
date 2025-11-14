/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Sidereal Cog Brand Colors
        'sc-navy': '#1a1f3a',
        'sc-blue': '#4a9eff',
        'sc-silver': '#c0c8d8',

        // Background Colors
        'sc-white': '#ffffff',
        'sc-void': '#0a0e1a',
        'sc-midnight': '#0f1229',

        // Text Colors - Light Mode
        'sc-text-primary': '#1a1f3a',
        'sc-text-secondary': '#6a7489',
        'sc-text-tertiary': '#8a94a9',

        // Text Colors - Dark Mode
        'sc-text-dark-primary': '#c0c8d8',
        'sc-text-dark-secondary': '#7a8499',
        'sc-text-dark-tertiary': '#5a6479',

        // Semantic Colors
        'sc-success': '#10b981',
        'sc-warning': '#f59e0b',
        'sc-error': '#ef4444',
        'sc-info': '#3b82f6',
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'Oxygen', 'Ubuntu', 'Cantarell', 'sans-serif'],
        mono: ['Fira Code', 'Courier New', 'monospace'],
      },
      fontSize: {
        'xs': '0.75rem',
        'sm': '0.875rem',
        'base': '1rem',
        'lg': '1.125rem',
        'xl': '1.25rem',
        '2xl': '1.5rem',
        '3xl': '2rem',
        '4xl': '2.5rem',
      },
      spacing: {
        'xs': '4px',
        'sm': '8px',
        'md': '16px',
        'lg': '24px',
        'xl': '32px',
        '2xl': '48px',
        '3xl': '64px',
      },
      borderRadius: {
        'sm': '6px',
        'md': '8px',
        'lg': '12px',
      },
      boxShadow: {
        'sm': '0 1px 3px rgba(26, 31, 58, 0.12)',
        'md': '0 4px 6px rgba(26, 31, 58, 0.15)',
        'lg': '0 10px 25px rgba(26, 31, 58, 0.20)',
        'xl': '0 20px 40px rgba(26, 31, 58, 0.25)',
        'focus': '0 0 0 3px rgba(74, 158, 255, 0.3)',
      },
      transitionDuration: {
        'fast': '150ms',
        'base': '200ms',
        'slow': '300ms',
      },
    },
  },
  plugins: [],
}
