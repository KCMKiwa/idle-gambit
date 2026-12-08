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

// The UI typefaces (SPEC §15.9): Jersey 20 for all text and Jersey 25 for display text
// (@fontsource/jersey-20 and @fontsource/jersey-25, SIL OFL 1.1), latin subsets. Pixel fonts
// drawn for 20 px and 25 px, with large x-height, open counters and clear digits (5 vs S, 0 vs O,
// 8 vs B), so no separate digit face is needed. One weight each: never synthesize bold, it smears
// the pixels (`font-synthesis: none` in globals.css). Bundled the same way as the chess font: no
// network, root-relative URLs that the app:// protocol serves. globals.css maps `--font-sans` and
// `--font-serif` to Jersey 20 and `--font-display` to Jersey 25.
const pixelFont = localFont({
  src: "./fonts/Jersey20-latin-400.woff2",
  weight: "400",
  style: "normal",
  display: "block",
  variable: "--font-pixel-face",
  adjustFontFallback: false,
});

const displayFont = localFont({
  src: "./fonts/Jersey25-latin-400.woff2",
  weight: "400",
  style: "normal",
  display: "block",
  variable: "--font-display-face",
  adjustFontFallback: false,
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
    <html lang="en" className={`h-full antialiased ${chessFont.variable} ${pixelFont.variable} ${displayFont.variable}`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
