/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#0b1220",
          900: "#111827",
          800: "#1f2937",
          700: "#334155",
        },
        accent: {
          400: "#38bdf8",
          500: "#0ea5e9",
          600: "#0284c7",
        },
      },
      fontFamily: {
        sans: ["\"IBM Plex Sans\"", "Segoe UI", "sans-serif"],
        display: ["\"Space Grotesk\"", "Segoe UI", "sans-serif"],
      },
    },
  },
  plugins: [],
};
