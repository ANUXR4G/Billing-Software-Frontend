import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './src/**/*.{js,ts,jsx,tsx,mdx}',
    './shared/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        ink: 'hsl(var(--ink))',
        body: {
          DEFAULT: 'hsl(var(--body))',
          strong: 'hsl(var(--body-strong))',
        },
        canvas: 'hsl(var(--canvas))',
        'surface-soft': 'hsl(var(--surface-soft))',
        'surface-card': 'hsl(var(--surface-card))',
        'surface-strong': 'hsl(var(--surface-strong))',
        'surface-dark': 'hsl(var(--surface-dark))',
        'surface-dark-elevated': 'hsl(var(--surface-dark-elevated))',
        'on-dark': '#ffffff',
        'muted-soft': 'hsl(var(--muted-soft))',
        pink: 'hsl(var(--brand-pink))',
        teal: 'hsl(var(--brand-teal))',
        lavender: 'hsl(var(--brand-lavender))',
        peach: 'hsl(var(--brand-peach))',
        ochre: 'hsl(var(--brand-ochre))',
        mint: 'hsl(var(--brand-mint))',
        coral: 'hsl(var(--brand-coral))',
      },
      borderRadius: {
        xs: '6px',
        sm: '8px',
        md: '12px',
        lg: '16px',
        xl: '24px',
        '2.5xl': '24px',
        '3xl': '24px',
      },
      boxShadow: {
        soft: 'none',
        'soft-lg': 'none',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        'display-xl': ['4.5rem', { lineHeight: '1', letterSpacing: '-0.05em', fontWeight: '500' }],
        'display-lg': ['3.5rem', { lineHeight: '1.05', letterSpacing: '-0.04em', fontWeight: '500' }],
        'display-md': ['2.5rem', { lineHeight: '1.1', letterSpacing: '-0.03em', fontWeight: '500' }],
        'display-sm': ['2rem', { lineHeight: '1.15', letterSpacing: '-0.02em', fontWeight: '500' }],
        'title-lg': ['1.5rem', { lineHeight: '1.3', letterSpacing: '-0.02em', fontWeight: '600' }],
        'title-md': ['1.125rem', { lineHeight: '1.4', letterSpacing: '0', fontWeight: '600' }],
        'title-sm': ['1rem', { lineHeight: '1.4', letterSpacing: '0', fontWeight: '600' }],
        'body-md': ['1rem', { lineHeight: '1.55', letterSpacing: '0', fontWeight: '400' }],
        'body-sm': ['0.875rem', { lineHeight: '1.55', letterSpacing: '0', fontWeight: '400' }],
        caption: ['0.8125rem', { lineHeight: '1.4', letterSpacing: '0', fontWeight: '500' }],
      },
      spacing: {
        section: '6rem',
      },
    },
  },
  plugins: [require('tailwindcss-animate'), require('@tailwindcss/typography')],
};

export default config;
