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

export const metadata: Metadata = {
  title: site.name,
  description: site.description,
  applicationName: site.name,
};

export const viewport: Viewport = {
  themeColor: "#0e1412",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`h-full antialiased ${chessFont.variable}`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
