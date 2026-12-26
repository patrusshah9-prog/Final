import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/app/**/*.{ts,tsx}",
    "./src/components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "Montserrat", "system-ui", "sans-serif"],
        display: [
          "var(--font-display)",
          "DM Serif Display",
          "Georgia",
          "serif",
        ],
      },
      boxShadow: {
        "gold-glow":
          "0 0 0 1px rgba(234,184,63,0.25), 0 10px 40px -10px rgba(234,184,63,0.45)",
        "ocean-glow":
          "0 0 0 1px rgba(69,211,242,0.18), 0 18px 50px -18px rgba(69,211,242,0.35)",
        "lux-card":
          "0 24px 60px -28px rgba(2,8,18,0.95), inset 0 1px 0 0 rgba(255,255,255,0.06)",
      },
      colors: {
        // Deep ocean abyss — the app's base dark surface scale for
        // Blue Whale Casino.
        base: {
          950: "#020812",
          900: "#04101f",
          800: "#081b31",
          700: "#0d2a49",
          600: "#16406b",
          500: "#1f5687",
        },
        // Casino gold — used for primary actions, highlights, and the
        // "Casino" half of the brand.
        accent: {
          300: "#ffe6a3",
          400: "#f7d36e",
          500: "#eab83f",
          600: "#c8922b",
        },
        // Lagoon aqua — used for the "Blue Whale" half of the brand and
        // secondary gradient/glow accents.
        ocean: {
          300: "#86e6fc",
          400: "#45d3f2",
          500: "#17b2d6",
          600: "#0e84a9",
          900: "#04293c",
        },
      },
      borderRadius: {
        xl: "1rem",
        "2xl": "1.25rem",
      },
      backgroundImage: {
        "gold-gradient":
          "linear-gradient(135deg, #ffe08a 0%, #eab83f 50%, #c8922b 100%)",
        // Richer gold-foil: bright top-left highlight rolling into deep brass.
        "gold-foil": "linear-gradient(135deg, #fff3c4 0%, #f7d36e 22%, #eab83f 46%, #b97f22 74%, #8a5a16 100%)",
        "ocean-glow":
          "radial-gradient(circle at top, rgba(69,211,242,0.20), transparent 60%)",
      },
      keyframes: {
        "fade-in": {
          "0%": { opacity: "0", transform: "translateY(4px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "slide-in": {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(0)" },
        },
        // Slow, cinematic drift for the whale hero background.
        "whale-drift": {
          "0%": { transform: "scale(1.04) translate3d(0, 0, 0)" },
          "100%": { transform: "scale(1.12) translate3d(-1.5%, -1%, 0)" },
        },
        // Bubbles rising through the hero.
        "bubble-rise": {
          "0%": { transform: "translateY(0) scale(0.7)", opacity: "0" },
          "12%": { opacity: "0.75" },
          "85%": { opacity: "0.45" },
          "100%": {
            transform: "translateY(-560px) scale(1.15)",
            opacity: "0",
          },
        },
        "glow-pulse": {
          "0%, 100%": { opacity: "0.55" },
          "50%": { opacity: "1" },
        },
        // Soft vertical float for premium ambient elements.
        float: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-10px)" },
        },
        // Light sweeping across a gold surface (buttons, dividers).
        sheen: {
          "0%": { transform: "translateX(-150%) skewX(-20deg)" },
          "60%, 100%": { transform: "translateX(250%) skewX(-20deg)" },
        },
        // Slow drift of the ambient background glow.
        "gradient-shift": {
          "0%, 100%": { transform: "translate3d(0,0,0) scale(1)" },
          "50%": { transform: "translate3d(2%, -3%, 0) scale(1.06)" },
        },
        // Gold text sheen for the brand wordmark.
        shimmer: {
          "0%": { backgroundPosition: "-200% center" },
          "100%": { backgroundPosition: "200% center" },
        },
      },
      animation: {
        "fade-in": "fade-in 0.2s ease-out",
        "slide-in": "slide-in 0.25s ease-out",
        "whale-drift": "whale-drift 26s ease-in-out infinite alternate",
        "bubble-rise": "bubble-rise 14s linear infinite",
        "glow-pulse": "glow-pulse 4.5s ease-in-out infinite",
        float: "float 7s ease-in-out infinite",
        sheen: "sheen 5.5s ease-in-out infinite",
        "gradient-shift": "gradient-shift 18s ease-in-out infinite",
        shimmer: "shimmer 6s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;
