/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./hooks/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        cream: "#FFF8EC",
        burgundy: "#4E0D16",
        coral: "#F2705B",
        "coral-deep": "#B84330",
        ink: "#2A1015",
        muted: "#6E4A50",
        surface: "#FFFFFF"
      },
      borderRadius: {
        card: "18px",
        field: "12px"
      }
    }
  },
  plugins: []
};
