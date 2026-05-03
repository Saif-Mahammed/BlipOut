import tailwindAnimate from "tailwind-animate";

/** @type {import('tailwindcss').Config} */
const config = {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'system-ui', 'sans-serif'],
        mono: ['DM Mono', 'monospace'],
      },
      colors: {
        background: "#f8f6f0",
        primary: "#060808",
        accent: "#2b3939",
        secondary1: "#fdd6fd",
        secondary2: "#bce5ff",
      },
      borderRadius: {
        xl: "1rem",
        "2xl": "1.5rem",
      },
    },
  },
  plugins: [tailwindAnimate],
};

export default config;
