import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#0b1f2a",
        abyss: "#07141b",
        line: "#dbe4e8",
        mist: "#f4f8f9",
        brand: { DEFAULT: "#0e7c86", dark: "#075e66", soft: "#e3f2f3" },
        alert: { DEFAULT: "#c2261f", soft: "#fdeceb" },
        warn: { DEFAULT: "#b06a00", soft: "#fdf3e3" },
        calm: { DEFAULT: "#1d6b4f", soft: "#e8f4ee" },
      },
      fontFamily: {
        sans: ["ui-sans-serif", "system-ui", "Segoe UI", "Noto Sans Devanagari", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};
export default config;
