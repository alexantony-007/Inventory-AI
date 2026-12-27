import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#1C2530",
        paper: "#F4F5F2",
        tape: "#F0B429",
        line: "#D9DBD3",
        pine: "#2F6B4F",
      },
    },
  },
  plugins: [],
} satisfies Config;
