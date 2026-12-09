/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{html,ts}",
  ],
  theme: {
    extend: {
      colors: {
        /* Semantic Light Editorial Palette */
        canvas: '#F6F5F1',
        surface: '#FFFFFF',
        elevated: '#EFECE5',
        subtle: '#E8E4DB',
        frame: '#EFEDE7',
        line: {
          DEFAULT: '#E4E0D7',
          strong: '#CFC9BC',
        },
        ink: {
          DEFAULT: '#16181D',
          secondary: '#4D525E',
          muted: '#646A76',
        },
        brand: {
          DEFAULT: '#0F6B50',
          hover: '#0C5841',
          active: '#094533',
          ink: '#0C5841',
          muted: '#E6F2EE',
        },
        /* Backward-compatible semantic remapping for existing ocean/blue/cyan utilities */
        ocean: {
          950: '#F6F5F1',
          900: '#FFFFFF',
          800: '#FFFFFF',
          700: '#EFECE5',
          600: '#E8E4DB',
          500: '#CFC9BC',
          400: '#646A76',
          300: '#4D525E',
          200: '#2E323B',
          100: '#16181D',
        },
        blue: {
          DEFAULT: '#0F6B50',
          hover: '#0C5841',
          light: '#148060',
          muted: '#E6F2EE',
          glow: 'rgba(15, 107, 80, 0.14)',
        },
        cyan: {
          DEFAULT: '#0C5841',
          hover: '#094533',
          muted: '#E6F2EE',
        },
      },
      fontFamily: {
        sans: ['Manrope', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Bricolage Grotesque', 'Manrope', 'system-ui', 'sans-serif'],
      },
      backdropBlur: {
        xs: '2px',
      },
      boxShadow: {
        'blue': '0 1px 2px rgba(22, 24, 29, 0.08)',
        'brand': '0 1px 2px rgba(22, 24, 29, 0.08)',
        'cyan': '0 1px 2px rgba(22, 24, 29, 0.06)',
        'card': '0 1px 2px rgba(22, 24, 29, 0.04)',
        'card-hover': '0 6px 18px rgba(22, 24, 29, 0.07)',
        'glow': '0 0 0 2px rgba(15, 107, 80, 0.20)',
      },
      animation: {
        'slide-down': 'slideDown 0.18s cubic-bezier(0.16,1,0.3,1)',
        'fade-in': 'fadeIn 0.25s ease-out',
        'slide-up': 'slideUp 0.35s cubic-bezier(0.16,1,0.3,1)',
      },
      keyframes: {
        slideDown: {
          '0%': { opacity: '0', transform: 'translateY(-8px) scale(0.98)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        }
      }
    },
  },
  plugins: [],
};
