import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { site } from "@/lib/site";
import "./globals.css";

// Chess pieces (U+2654–U+265F) come from the bundled Noto Sans Symbols 2 "symbols" subset
// (@fontsource/noto-sans-symbols-2, SIL OFL 1.1), so they look the same on every OS. Next emits
// the file under /_next/static/media with a root-relative URL, which also works in the static
// export served from app://game/. Used through the `font-chess` utility (globals.css).
const chessFont = localFont({
  src: "./fonts/NotoSansSymbols2-symbols.woff2",
  weight: "400",
  style: "normal",
  display: "block",
  variable: "--font-chess-face",
  adjustFontFallback: false,
});

// The UI typeface: Tiny5 (@fontsource/tiny5, SIL OFL 1.1), latin subset. A pixel font whose
// capitals stay distinct in heavy headings (C, O, G, D and Q; Pixelify Sans, used before, closed
// its bold "C" into an "O"). One weight: headings get the browser's synthesized bold. Bundled the
// same way as the chess font: no network, root-relative URLs that the app:// protocol serves.
// globals.css maps `--font-sans` and `--font-serif` to it.
const pixelFont = localFont({
  src: "./fonts/Tiny5-latin-400.woff2",
  weight: "400",
  style: "normal",
  display: "block",
  variable: "--font-pixel-face",
  adjustFontFallback: false,
});

// Digits only (U+0030-0039): VT323 (@fontsource/vt323, SIL OFL 1.1), latin subset. Its digits are
// unmistakable (5 vs S, 8 vs B, 1 vs l, 0 narrower than O) and monospaced (tabular); Tiny5's "8"
// reads like "$". Its own family is listed before Tiny5 in `--font-sans`, so the browser takes the
// digits from it and everything else from Tiny5; `size-adjust` matches the cap height, bold
// weights are synthesized.
const digitFont = localFont({
  src: "./fonts/VT323-latin-400.woff2",
  weight: "400",
  style: "normal",
  display: "block",
  variable: "--font-digits-face",
  adjustFontFallback: false,
  declarations: [
    { prop: "unicode-range", value: "U+0030-0039" },
    { prop: "size-adjust", value: "114%" },
  ],
});

export const metadata: Metadata = {
  title: site.name,
  description: site.description,
  applicationName: site.name,
};

export const viewport: Viewport = {
  themeColor: "#1a1423",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`h-full antialiased ${chessFont.variable} ${digitFont.variable} ${pixelFont.variable}`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
