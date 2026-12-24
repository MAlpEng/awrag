/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  prefix: "",
  theme: {
  	container: {
  		center: true,
  		padding: '2rem',
  		screens: {
  			'2xl': '1400px'
  		}
  	},
  	extend: {
  		colors: {
  			border: 'hsl(var(--border))',
  			input: 'hsl(var(--input))',
  			ring: 'hsl(var(--ring))',
  			background: 'hsl(var(--background))',
  			foreground: 'hsl(var(--foreground))',
  			primary: {
  				DEFAULT: 'hsl(var(--primary))',
  				foreground: 'hsl(var(--primary-foreground))'
  			},
  			secondary: {
  				DEFAULT: 'hsl(var(--secondary))',
  				foreground: 'hsl(var(--secondary-foreground))'
  			},
  			destructive: {
  				DEFAULT: 'hsl(var(--destructive))',
  				foreground: 'hsl(var(--destructive-foreground))'
  			},
  			muted: {
  				DEFAULT: 'hsl(var(--muted))',
  				foreground: 'hsl(var(--muted-foreground))'
  			},
  			accent: {
  				DEFAULT: 'hsl(var(--accent))',
  				foreground: 'hsl(var(--accent-foreground))'
  			},
  			popover: {
  				DEFAULT: 'hsl(var(--popover))',
  				foreground: 'hsl(var(--popover-foreground))'
  			},
  			card: {
  				DEFAULT: 'hsl(var(--card))',
  				foreground: 'hsl(var(--card-foreground))'
  			},
  			chart: {
  				'1': 'hsl(var(--chart-1))',
  				'2': 'hsl(var(--chart-2))',
  				'3': 'hsl(var(--chart-3))',
  				'4': 'hsl(var(--chart-4))',
  				'5': 'hsl(var(--chart-5))'
  			}
  		},
  		borderRadius: {
  			sheet: 'var(--r-xl)',
  			surface: 'var(--r-l)',
  			block: 'var(--r-m)',
  			control: 'var(--r-s)',
  			tick: 'var(--r-xs)',
  			pill: 'var(--r-pill)',
  			/* transitional: noch nicht migrierte Dateien behalten einen sinnvollen Wert */
  			lg: 'var(--r-l)',
  			md: 'var(--r-m)',
  			sm: 'var(--r-s)',
  			DEFAULT: 'var(--r-l)'
  		},
  		keyframes: {
  			'accordion-down': {
  				from: {
  					height: '0'
  				},
  				to: {
  					height: 'var(--radix-accordion-content-height)'
  				}
  			},
  			'accordion-up': {
  				from: {
  					height: 'var(--radix-accordion-content-height)'
  				},
  				to: {
  					height: '0'
  				}
  			},
  			'fade-in': {
  				'0%': {
  					opacity: '0'
  				},
  				'100%': {
  					opacity: '1'
  				}
  			},
  			'slide-in-from-top': {
  				'0%': {
  					transform: 'translateY(-10px)',
  					opacity: '0'
  				},
  				'100%': {
  					transform: 'translateY(0)',
  					opacity: '1'
  				}
  			},
  			'pulse-dot': {
  				'0%, 100%': {
  					opacity: '1'
  				},
  				'50%': {
  					opacity: '0.5'
  				}
  			}
  		},
  		animation: {
  			'accordion-down': 'accordion-down 0.2s ease-out',
  			'accordion-up': 'accordion-up 0.2s ease-out',
  			'fade-in': 'fade-in 0.2s ease-in-out',
  			'slide-in': 'slide-in-from-top 0.3s ease-out',
  			'pulse-dot': 'pulse-dot 1.4s ease-in-out infinite'
  		},
  		fontFamily: {
  			sans: [
  				'var(--font-inter)',
  				'system-ui',
  				'sans-serif'
  			],
  			display: [
  				'var(--font-manrope)',
  				'Noto Sans Arabic',
  				'system-ui',
  				'sans-serif'
  			],
  			/* font-brand zeigt ab hier auf Manrope — Utility-Key bleibt, null Markup-Churn */
  			brand: [
  				'var(--font-manrope)',
  				'Noto Sans Arabic',
  				'system-ui',
  				'sans-serif'
  			],
  			mono: [
  				'var(--font-mono)',
  				'ui-monospace',
  				'monospace'
  			]
  		},
  		boxShadow: {
  			'card': 'var(--inner), var(--shadow-s)',
  			'panel': 'var(--inner), var(--shadow-l)',
  			'pop': 'var(--menu-shadow)'
  		},
  		/* Geometrie-Tokens (Spec v2, 3.3): Werte stehen in globals.css,
  		   hier nur die Keys (p-gutter, gap-grid-gap, max-w-page, h-head). */
  		spacing: {
  			gutter: 'var(--gutter)',
  			'gutter-app': 'var(--gutter-app)',
  			'section-y': 'var(--section-y)',
  			'card-pad': 'var(--card-pad)',
  			'grid-gap': 'var(--grid-gap)',
  			head: 'var(--head-h)',
  			nav: 'var(--nav-w)'
  		},
  		maxWidth: {
  			page: 'var(--w-page)',
  			app: 'var(--w-app)',
  			form: 'var(--w-form)',
  			prose: 'var(--w-prose)'
  		}
  	}
  },
  plugins: [require("tailwindcss-animate")],
}
