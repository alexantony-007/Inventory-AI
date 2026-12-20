import type { Config } from "tailwindcss";

export default {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "rgb(var(--ink) / <alpha-value>)",
        paper: "rgb(var(--paper) / <alpha-value>)",
        surface: "rgb(var(--surface) / <alpha-value>)",
        tape: "rgb(var(--tape) / <alpha-value>)",
        line: "rgb(var(--line) / <alpha-value>)",
        pine: "rgb(var(--pine) / <alpha-value>)",
      },
    },
  },
  plugins: [],
} satisfies Config;
