/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    "./src/**/*.{html,ts}",
  ],
  theme: {
    extend: {
      colors: {
        /* Semantic Editorial Palette backed by CSS variables (Light + Dark) */
        canvas: 'var(--clr-bg-base)',
        surface: 'var(--clr-bg-elevated)',
        elevated: 'var(--clr-bg-surface)',
        subtle: 'var(--clr-bg-subtle)',
        frame: 'var(--clr-img-frame)',
        line: {
          DEFAULT: 'var(--clr-border)',
          strong: 'var(--clr-border-strong)',
        },
        ink: {
          DEFAULT: 'var(--clr-text-primary)',
          secondary: 'var(--clr-text-secondary)',
          muted: 'var(--clr-text-muted)',
        },
        brand: {
          DEFAULT: 'var(--clr-accent)',
          hover: 'var(--clr-accent-hover)',
          active: 'var(--clr-accent-active)',
          ink: 'var(--clr-accent-hover)',
          muted: 'var(--clr-accent-muted)',
        },
        /* Backward-compatible semantic remapping */
        ocean: {
          950: 'var(--clr-bg-base)',
          900: 'var(--clr-bg-elevated)',
          800: 'var(--clr-bg-elevated)',
          700: 'var(--clr-bg-surface)',
          600: 'var(--clr-bg-subtle)',
          500: 'var(--clr-border-strong)',
          400: 'var(--clr-text-muted)',
          300: 'var(--clr-text-secondary)',
          200: 'var(--clr-text-primary)',
          100: 'var(--clr-text-primary)',
        },
        blue: {
          DEFAULT: 'var(--clr-accent)',
          hover: 'var(--clr-accent-hover)',
          light: 'var(--clr-accent-light)',
          muted: 'var(--clr-accent-muted)',
          glow: 'var(--clr-accent-soft)',
        },
        cyan: {
          DEFAULT: 'var(--clr-accent-hover)',
          hover: 'var(--clr-accent-active)',
          muted: 'var(--clr-accent-muted)',
        },
      },
      fontFamily: {
        sans: ['Manrope', 'Cairo', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Bricolage Grotesque', 'Cairo', 'Manrope', 'system-ui', 'sans-serif'],
      },
      backdropBlur: {
        xs: '2px',
      },
      boxShadow: {
        'blue': '0 1px 2px rgba(22, 24, 29, 0.08)',
        'brand': '0 1px 2px rgba(22, 24, 29, 0.08)',
        'cyan': '0 1px 2px rgba(22, 24, 29, 0.06)',
        'card': '0 1px 2px rgba(22, 24, 29, 0.05)',
        'card-hover': '0 6px 18px rgba(22, 24, 29, 0.09)',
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
