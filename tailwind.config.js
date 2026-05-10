import tailwindAnimate from "tailwind-animate";

/** @type {import('tailwindcss').Config} */
const config = {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'Plus Jakarta Sans', 'system-ui', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['DM Mono', 'monospace'],
      },
      colors: {
        background: "#f8f9fd",
        surface: "#ffffff",
        primary: "#5341cd",
        accent: "#6c5ce7",
        secondary1: "#e4d7fe",
        secondary2: "#dfe0ff",
        midnight: "#1e1633",
        slate: "#4f5270",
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
