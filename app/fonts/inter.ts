import localFont from "next/font/local";

// Inter 4.001, the font for the whole app (SIL Open Font License, see Inter-OFL.txt).
// Inter-Latin-400-600.woff: variable, Latin only, weights 400 to 600.
// Inter-Bold.woff2: weight 700, from the official v4.1 release (github.com/rsms/inter).
// Local files, so builds never need to download fonts.
// globals.css uses it through --font-inter, with Arial as the fallback.
export const inter = localFont({
  src: [
    { path: "./Inter-Latin-400-600.woff", weight: "400 600", style: "normal" },
    { path: "./Inter-Bold.woff2", weight: "700", style: "normal" }
  ],
  variable: "--font-inter",
  display: "swap",
  fallback: ["Arial", "Helvetica", "sans-serif"]
});
