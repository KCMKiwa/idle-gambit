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

// The UI typeface: Pixelify Sans (@fontsource/pixelify-sans, SIL OFL 1.1), latin subset, the four
// static weights the design uses (SPEC §9: body 400–500, headings 600–700). Bundled the same
// way as the chess font: no network, root-relative URLs that the app:// protocol serves.
// globals.css maps `--font-sans` and `--font-serif` to it.
const pixelFont = localFont({
  src: [
    { path: "./fonts/PixelifySans-latin-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/PixelifySans-latin-500.woff2", weight: "500", style: "normal" },
    { path: "./fonts/PixelifySans-latin-600.woff2", weight: "600", style: "normal" },
    { path: "./fonts/PixelifySans-latin-700.woff2", weight: "700", style: "normal" },
  ],
  display: "block",
  variable: "--font-pixel-face",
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
    <html lang="en" className={`h-full antialiased ${chessFont.variable} ${pixelFont.variable}`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
