import type { Config } from "tailwindcss";

export default {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // These change in dark mode (see globals.css)
        ink: "rgb(var(--ink) / <alpha-value>)",
        paper: "rgb(var(--paper) / <alpha-value>)",
        surface: "rgb(var(--surface) / <alpha-value>)",
        line: "rgb(var(--line) / <alpha-value>)",
        onink: "rgb(var(--onink) / <alpha-value>)",
        // These stay the same
        tape: "#F0B429",
        pine: "#2F6B4F",
      },
    },
  },
  plugins: [],
} satisfies Config;
