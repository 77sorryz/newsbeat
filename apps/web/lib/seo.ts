import type { Metadata } from "next";

export const SITE_ORIGIN = "https://www.rarebird.network";
export const SITE_TITLE = "Newsbeat | Polymarket & Kalshi Market Research";
export const SITE_DESCRIPTION = "Use Newsbeat to check Polymarket and Kalshi questions against recent news and settlement rules. Review the sources, compare odds and practice with virtual funds.";

/** One directory for the human-readable site map and sitemap.xml.
 * Keep filtered views, redirect aliases, private pages and APIs out of search. */
export const SITE_DIRECTORY = [
  { title: "Markets", pages: [
    ["/dashboard", "Prediction desk"], ["/app", "Discover signals"], ["/app/analyze", "AI market analyzer"], ["/app/markets", "Prediction markets"],
    ["/app/crypto", "Crypto"], ["/app/stocks", "Stocks"],
  ] },
  { title: "Newsbeat", pages: [
    ["/", "Home"], ["/market-checks", "Market checks"],
    ["/pricing", "Pricing"], ["/faq", "Help & FAQ"], ["/status", "Service status"],
  ] },
  { title: "AI agents", pages: [
    ["/for-agents", "Newsbeat for agents"], ["/connect", "Integration options"],
    ["/docs/quickstart", "Connect an agent"], ["/docs/try", "Example questions"], ["/llms", "Agent guide"],
  ] },
  { title: "Developers", pages: [
    ["/docs", "Documentation"], ["/docs/connect", "API & MCP reference"],
    ["/keys", "API access"], ["/docs/data", "Data coverage"], ["/docs/intelligence", "How signals are scored"],
  ] },
  { title: "Legal", pages: [
    ["/legal/privacy", "Privacy"], ["/legal/terms", "Terms"], ["/legal/cookies", "Cookies"],
  ] },
] as const;
export type IndexablePath = typeof SITE_DIRECTORY[number]["pages"][number][0] | "/sitemap";
export const INDEXABLE_PATHS: readonly IndexablePath[] = [
  ...SITE_DIRECTORY.flatMap(group => group.pages.map(([path]) => path)), "/sitemap",
];
export const SOURCE_REPOSITORY = "https://github.com/thepeternemec/rarebird";
export const PROFILES = {
  X: "https://x.com/rarebird___",
  Telegram: "https://t.me/rarebirdnetwork",
} as const;

/** Use the same truthful description and identity in search results and shared links. */
export function pageMetadata(path: IndexablePath, title: string, description: string): Metadata {
  const url = new URL(path, SITE_ORIGIN).href;
  return {
    title, description,
    alternates: { canonical: url },
    openGraph: { type: "website", url, siteName: "Newsbeat", title, description, locale: "en_US",
      images: [{ url: `${SITE_ORIGIN}/brand/newsbeat-social.png`, width: 1200, height: 630, alt: "Newsbeat — Prediction market research" }] },
    twitter: { card: "summary_large_image", site: "@rarebird___", title, description, images: [`${SITE_ORIGIN}/brand/newsbeat-social.png`] },
  };
}

/** Public brand facts only. No invented reviews, investment returns or product offers. */
export const SITE_SCHEMA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization", "@id": `${SITE_ORIGIN}/#organization`,
      name: "Newsbeat", url: SITE_ORIGIN,
      logo: { "@type": "ImageObject", url: `${SITE_ORIGIN}/brand/newsbeat-192.png` },
      sameAs: Object.values(PROFILES),
    },
    {
      "@type": "WebSite", "@id": `${SITE_ORIGIN}/#website`,
      name: "Newsbeat", alternateName: "NEWSBEAT", url: SITE_ORIGIN,
      description: SITE_DESCRIPTION, inLanguage: "en",
      publisher: { "@id": `${SITE_ORIGIN}/#organization` },
    },
  ],
};
export function structuredDataJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
