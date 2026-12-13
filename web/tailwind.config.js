/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        ztc: {
          bg: "#f4f5f7",
          panel: "#ffffff",
          card: "#ffffff",
          elev: "#eef0f3",
          border: "#d8dce3",
          muted: "#5c6570",
          text: "#1a1d21",
          blue: "#2563eb",
          "blue-hover": "#1d4ed8",
          green: "#15803d",
          amber: "#b45309",
          red: "#dc2626",
        },
        ink: {
          950: "#0f1216",
          900: "#1a1d21",
          800: "#2a3038",
          700: "#d8dce3",
          555: "#5c6570",
        },
        brand: {
          400: "#60a5fa",
          500: "#2563eb",
          600: "#1d4ed8",
          700: "#1e40af",
        },
        accent: {
          400: "#60a5fa",
          500: "#2563eb",
          600: "#1d4ed8",
          700: "#1e40af",
        },
        surface: {
          DEFAULT: "#ffffff",
          soft: "#eef0f3",
          border: "#d8dce3",
        },
        body: {
          DEFAULT: "#5c6570",
          muted: "#7a8490",
        },
        danger: {
          50: "#fef2f2",
          500: "#dc2626",
          600: "#b91c1c",
        },
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(16,24,40,0.06)",
      },
    },
  },
  plugins: [],
};
