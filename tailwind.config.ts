import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      // globals.css owns the values. Existing rounded classes follow the shared
      // card radius, or the control radius inherited by buttons and form fields.
      borderRadius: {
        DEFAULT: "var(--pms-component-radius, var(--pms-card-radius))",
        md: "var(--pms-component-radius, var(--pms-card-radius))",
        lg: "var(--pms-component-radius, var(--pms-card-radius))",
        xl: "var(--pms-component-radius, var(--pms-card-radius))",
        "2xl": "var(--pms-component-radius, var(--pms-card-radius))",
        "3xl": "var(--pms-component-radius, var(--pms-card-radius))",
        card: "var(--pms-card-radius)",
        control: "var(--pms-control-radius)"
      },
      colors: {
        ink: "rgb(var(--theme-ink-rgb) / <alpha-value>)",
        mist: "rgb(var(--theme-mist-rgb) / <alpha-value>)",
        line: "rgb(var(--theme-line-rgb) / <alpha-value>)",
        ocean: "#0ea5e9",
        // DEFAULT keeps the numbered shades (amber-100, violet-700...). A plain string here removes them.
        violet: { DEFAULT: "#6d5dfc" },
        amber: { DEFAULT: "#f59e0b" },
        mint: "#10b981"
      },
      boxShadow: {
        panel: "0 1px 2px rgba(15, 23, 42, 0.08), 0 10px 24px rgba(15, 23, 42, 0.04)"
      }
    }
  },
  plugins: []
};

export default config;
