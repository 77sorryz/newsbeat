import type { Metadata, Viewport } from "next";
import { SITE_ORIGIN, SITE_TITLE, SITE_DESCRIPTION } from "@/lib/site";
import "./globals.css";
export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: { default: SITE_TITLE, template: "%s | Newsbeat" },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
  icons: {
    icon: [
      { url: "/brand/newsbeat-32.png?v=core1", sizes: "32x32" },
      { url: "/favicon.ico?v=core1" },
    ],
    apple: "/apple-touch-icon.png?v=core1",
  },
  openGraph: {
    type: "website",
    siteName: "Newsbeat",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: SITE_ORIGIN,
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Newsbeat — News meets the market",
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
          href="/fonts/geist-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <header className="site-header">
          <a className="wordmark" href="/" aria-label="Newsbeat home">
            <span className="brand-mark" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
            newsbeat<span className="brand-period">.</span>
          </a>
          <nav aria-label="Main navigation">
            <a href="/#approach">The approach</a>
            <a href="https://github.com/thepeternemec/newsbeat" target="_blank" rel="noreferrer">
              GitHub <span aria-hidden="true">↗</span>
            </a>
            <a href="/app" className="nav-app">
              Open app <span aria-hidden="true">↗</span>
            </a>
          </nav>
        </header>
        {children}
        <footer className="site-footer">
          <div>
            <a className="footer-name" href="/">
              newsbeat.
            </a>
            <span>Company news. Market context. Evidence first.</span>
          </div>
          <div className="footer-links">
            <a href="/about">Method & limits</a>
            <a href="mailto:hello@rarebird.network">Contact</a>
            <a href="https://github.com/thepeternemec/newsbeat" target="_blank" rel="noreferrer">
              Source code ↗
            </a>
          </div>
          <p>
            Research information. Evidence scores describe reporting and do not predict investment
            returns.
          </p>
        </footer>
      </body>
    </html>
  );
}
