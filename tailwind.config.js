/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: { ink: "#191c1f", mist: "#f4f4f4", slate: "#717173", card: "#1a1a1a", sol: { purple: "#9945FF", green: "#14F195" } },
      fontFamily: { display: ['"Figtree"', "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};
