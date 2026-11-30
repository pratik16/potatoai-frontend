/** @type {import('tailwindcss').Config} */

/**
 * A colour from a CSS variable that still honours Tailwind's opacity modifier
 * (`bg-potato-500/10`): without this, `/10` on a plain var() generates no CSS at all.
 */
const token = (name) => ({ opacityValue }) =>
  opacityValue === undefined || opacityValue === '1'
    ? `var(${name})`
    : `color-mix(in srgb, var(${name}) calc(${opacityValue} * 100%), transparent)`;

module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Values live in src/styles/tokens.css (per colour scheme and mode).
        potato: {
          400: token('--color-text-link-hover'),
          500: token('--color-brand-accent'),
          600: token('--color-brand-primary'),
          700: token('--color-brand-primary-pressed'),
        },
        surface: {
          0: token('--color-bg-0'),
          1: token('--color-bg-1'),
          2: token('--color-bg-2'),
          3: token('--color-bg-3'),
          4: token('--color-bg-4'),
        },
        raised:       token('--color-raised'),
        tip:          token('--color-tip-bg'),
        bubble:       token('--color-user-bubble'),
        selected:     token('--color-selected'),
        'credits-row': token('--color-credits-row'),
        toggled:      token('--color-toggled-bg'),
        'toggled-fg': token('--color-toggled-fg'),
        starred: token('--color-starred'),
        'on-primary': token('--color-brand-on-primary'),
        accent:       token('--color-accent'),
        'on-accent':  token('--color-on-accent'),
        link:         token('--color-text-link'),
        'link-hover': token('--color-text-link-hover'),
        fg: {
          DEFAULT:   token('--color-text-primary'),
          secondary: token('--color-text-secondary'),
          muted:     token('--color-text-tertiary'),
        },
        line: {
          DEFAULT: 'var(--color-border-subtle)',
          strong:  'var(--color-border-strong)',
        },
        danger: {
          DEFAULT: token('--color-danger-bg'),
          hover:   token('--color-danger-bg-hover'),
        },
        'code-body':   token('--color-code-body'),
        'code-header': token('--color-code-header'),
      },
      boxShadow: {
        raised: 'var(--color-raised-shadow)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
    },
  },
  plugins: [require('@tailwindcss/typography')],
};
