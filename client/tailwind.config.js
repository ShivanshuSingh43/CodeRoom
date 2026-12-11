/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        card: "hsl(var(--card))",
        muted: { DEFAULT: "hsl(var(--muted))", foreground: "hsl(var(--muted-foreground))" },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        primary: { DEFAULT: "hsl(var(--primary))", foreground: "hsl(var(--primary-foreground))" },
        danger: "hsl(var(--danger))",
        success: "hsl(var(--success))",
        warn: "hsl(var(--warn))",
      },
      borderRadius: { md: "6px", lg: "8px" },
      fontFamily: {
        sans: ["Plus Jakarta Sans", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        display: ["Space Grotesk", "Plus Jakarta Sans", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["Fira Code", "ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      keyframes: {
        "auth-enter": {
          from: { opacity: "0", transform: "translateY(12px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "auth-fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "auth-shake": {
          "0%, 100%": { transform: "translateX(0)" },
          "16%": { transform: "translateX(-6px)" },
          "33%": { transform: "translateX(6px)" },
          "50%": { transform: "translateX(-5px)" },
          "66%": { transform: "translateX(5px)" },
          "83%": { transform: "translateX(-3px)" },
        },
        "auth-caret": {
          "0%, 49%": { opacity: "1" },
          "50%, 100%": { opacity: "0" },
        },
      },
      animation: {
        "auth-enter": "auth-enter 350ms ease-out both",
        "auth-fade-in": "auth-fade-in 200ms ease-out both",
        "auth-shake": "auth-shake 350ms ease-in-out",
        "auth-caret": "auth-caret 1.1s steps(1, end) infinite",
      },
    },
  },
  plugins: [],
};
