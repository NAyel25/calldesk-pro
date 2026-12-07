import localFont from "next/font/local";
import { GeistSans } from "geist/font/sans";

export const fontSans = GeistSans;

export const fontDisplay = localFont({
  src: [
    { path: "../app/fonts/instrument-serif-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../app/fonts/instrument-serif-latin-400-italic.woff2", weight: "400", style: "italic" },
  ],
  variable: "--font-instrument",
  display: "swap",
});
