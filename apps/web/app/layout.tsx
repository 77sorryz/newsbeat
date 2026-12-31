import type { Metadata, Viewport } from "next";
import { SITE_ORIGIN, SITE_TITLE, SITE_DESCRIPTION } from "@/lib/site";
import Header from "@/components/header";
import "./globals.css";
export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: { default: SITE_TITLE, template: "%s | NewsBeat" },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
  icons: {
    icon: [
      { url: "/favicon.ico?v=pulse1", type: "image/x-icon", sizes: "16x16 32x32 48x48 64x64" },
      { url: "/brand/newsbeat-32.png?v=pulse1", type: "image/png", sizes: "32x32" },
      { url: "/brand/newsbeat.svg?v=pulse1", type: "image/svg+xml", sizes: "any" },
    ],
    apple: { url: "/apple-touch-icon.png?v=pulse1", type: "image/png", sizes: "180x180" },
  },
  openGraph: {
    type: "website",
    siteName: "NewsBeat",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: SITE_ORIGIN,
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: SITE_TITLE,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ["/opengraph-image"],
  },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link
          rel="preload"
          href="/fonts/geist-mono-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <Header />
        {children}
        <footer className="site-footer shell">
          <span>
            NEWSBEAT <b>/</b> U.S. EQUITIES
          </span>
          <div className="footer-links">
            <a href="/about">Methodology</a>
            <a href="/developers">Feed API</a>
            <a href="/playground">Playground</a>
            <a href="mailto:hello@rarebird.network">Contact</a>
            <a href="https://github.com/thepeternemec/newsbeat" target="_blank" rel="noreferrer">
              Source code ↗
            </a>
          </div>
          <p>Times in UTC · Verify matches with the publisher.</p>
        </footer>
      </body>
    </html>
  );
}
