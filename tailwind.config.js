/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
    "./index.html",
  ],
  theme: {
    extend: {
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      fontFamily: {
        display: ["Source Sans 3", "Noto Sans Devanagari", "Noto Nastaliq Urdu", "ui-sans-serif", "system-ui", "sans-serif"],
        sans: ["Source Sans 3", "Noto Sans Telugu", "Noto Sans Devanagari", "Noto Sans Tamil", "Noto Sans Kannada", "Noto Sans Malayalam", "Noto Sans Bengali", "Noto Nastaliq Urdu", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        slate: { 50: "#E8ECEB", 100: "#DDE3E1", 200: "#CFD6D4", 300: "#BCC5C2", 400: "#8A9390", 500: "#5C6567", 600: "#474F52", 700: "#353B3E", 800: "#282C31", 900: "#22252A", 950: "#171A1E" },
        indigo: { 50: "#FDF3DC", 100: "#F9E5B5", 200: "#F0CE86", 300: "#EBB74F", 400: "#EAA626", 500: "#E59500", 600: "#C98200", 700: "#A36900", 800: "#7A4E00", 900: "#573700", 950: "#362200" },
        terracotta: { 50: "#FDF3DC", 100: "#F9E5B5", 200: "#F0CE86", 300: "#EBB74F", 400: "#EAA626", 500: "#E59500", 600: "#C98200", 700: "#A36900", 800: "#7A4E00", 900: "#573700", 950: "#362200" },
        turmeric: { 50: "#FDF3DC", 100: "#F9E5B5", 200: "#F0CE86", 300: "#EBB74F", 400: "#EAA626", 500: "#E59500", 600: "#C98200", 700: "#A36900", 800: "#7A4E00", 900: "#573700" },
        sage: { 50: "#E8ECEB", 100: "#DDE3E1", 200: "#CFD6D4", 300: "#BCC5C2", 400: "#8A9390", 500: "#5C6567", 600: "#2E7D4F", 700: "#256640", 800: "#1D4F32", 900: "#163B26" },
        cocoa: { 50: "#E8ECEB", 100: "#DDE3E1", 200: "#CFD6D4", 300: "#BCC5C2", 400: "#8A9390", 500: "#5C6567", 600: "#474F52", 700: "#353B3E", 800: "#282C31", 900: "#22252A", 950: "#171A1E" },
        blue: { 50: "#FDF3DC", 100: "#F9E5B5", 200: "#F0CE86", 300: "#EBB74F", 400: "#EAA626", 500: "#E59500", 600: "#C98200", 700: "#A36900", 800: "#7A4E00", 900: "#573700", 950: "#362200" },
        sky: { 50: "#E8ECEB", 100: "#DDE3E1", 200: "#CFD6D4", 300: "#BCC5C2", 400: "#8A9390", 500: "#5C6567", 600: "#474F52", 700: "#353B3E", 800: "#282C31", 900: "#22252A", 950: "#171A1E" },
        white: "#F7F8F7",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        chart: {
          1: "hsl(var(--chart-1))",
          2: "hsl(var(--chart-2))",
          3: "hsl(var(--chart-3))",
          4: "hsl(var(--chart-4))",
          5: "hsl(var(--chart-5))",
        },
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
};
