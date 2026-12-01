import localFont from "next/font/local";

// Inter (SIL Open Font License, see fonts/Inter-OFL.txt), Latin only, weights 400 to 600.
// A local file, so builds never need to download fonts.
export const authFont = localFont({
  src: "./fonts/Inter-Latin-400-600.woff",
  weight: "400 600",
  display: "swap",
  fallback: ["Arial", "Helvetica", "sans-serif"]
});
