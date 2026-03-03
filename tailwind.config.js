/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: "#2447D5",
          700: "#1F3C88",
        },
        secondary: {
          DEFAULT: "#4C6FFF",
        },
        success: {
          DEFAULT: "#16A34A",
        },
        warning: {
          DEFAULT: "#F59E0B",
        },
        danger: {
          DEFAULT: "#DC2626",
        },
        neutral: {
          bg: "#F7F9FC",
          card: "#FFFFFF",
          border: "#E6EAF2",
          text: "#6B7280",
          title: "#1F2937",
        },
      },
    },
  },
  plugins: [],
};
