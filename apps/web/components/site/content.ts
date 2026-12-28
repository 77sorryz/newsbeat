/** Public market reads and help content for Newsbeat. */
export const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "/api";

export const FEATURES = [
  { title: "Analyze a market", description: "Paste a Polymarket or Kalshi link, type a question or scan a screenshot. Confirm the contract and check the sources behind the brief." },
  { title: "Follow a story", description: "See which stocks or coins a report mentions and compare its timing with available prices and odds." },
  { title: "Compare odds", description: "Look at the same outcome across supported markets. Check both deadlines and settlement rules before comparing prices." },
  { title: "Practice a trade", description: "Try a position with virtual funds. Paper trades stay in this browser and never send orders to an exchange." },
];

export const FAQ = [
  { q: "What does Newsbeat do?", a: "Newsbeat helps you check a prediction market against recent reporting. Open a question, review the outcome and deadline, then see which sources might affect the answer. You can also follow stock and crypto news." },
  { q: "Can I use the app without an account?", a: "Yes. During early access you can browse signals, compare odds and practice with virtual funds without an account or card. AI briefs share a daily allowance." },
  { q: "Where does my screenshot go?", a: "Your browser reads the screenshot on your device and looks for a matching contract. If you request an AI brief, the analyzer sends the contract and report IDs. The image stays on your device." },
  { q: "Why is there no clear answer for a market?", a: "A story can mention the right asset without confirming the outcome. Check the market’s deadline and resolution source. Missing rules or reports can leave the question open." },
  { q: "What does TypeSafe AI check?", a: "Jev assesses exact asset identity, relevance, novelty and materiality using structured questions and validated outputs. Accepted agent evidence requires identity of at least 0.90, relevance of at least 0.65 and materiality of at least 0.40. A valid schema does not make a judgment automatically correct." },
  { q: "Can news appear before a price move?", a: "News discoveries can surface novel, material reporting without requiring a measured price move. This is a reason to investigate. It does not establish that news is unpriced, or that a price will move next." },
  { q: "How recent is the evidence?", a: "Collection runs every ten minutes. Evidence is served within a rolling twelve-hour window. Each price, report and judgment retains its original timestamp. A delayed or missing source is labeled, and coverage is partial." },
  { q: "Why might a stock price be older?", a: "Newsbeat displays the latest saved provider measurement with its original observation time, including outside trading hours. An older measurement is not relabeled as current. When a quote is unavailable, the response says so." },
  { q: "How do I connect an agent?", a: "Add https://www.rarebird.network/api/mcp as a remote Streamable HTTP MCP server in a compatible assistant. Its five tools cover search, attention, asset details, the evidence feed and research. You can also use them over REST." },
  { q: "What can I ask?", a: "Try “What deserves attention in crypto right now?”, “What changed with NVIDIA?” or “Explain the evidence for this Apple finding.” Research answers start with a short explanation. Ask for the sources and scores if you need them. A supported asset may have limited coverage." },
  { q: "Does reading a finding call a model?", a: "Browsing a saved finding or reading it through MCP or REST uses existing data. Requesting an AI brief runs a separate check against the available evidence and uses the shared allowance." },
  { q: "Which assets are supported?", a: "The identity catalog includes 1,528 US-listed equities, 502 crypto assets and 86 other market topics. Catalog membership is not a promise of price or news coverage. Resolve the exact asset before reading, especially when symbols collide." },
  { q: "Where do the answers come from?", a: "Reporting comes from Google News RSS and selected crypto publishers, with original headlines, publisher links and timestamps. Market measurements come from Alpaca and CoinGecko. Full article text is not collected. Source delays, missing scores and rejected matches remain visible as coverage limitations." },
  { q: "Are the scores price forecasts?", a: "No. Identity, relevance and materiality are semantic judgments. Attention prioritizes investigation, not profit. The service does not provide calibrated probabilities that a price will rise by a stated amount in the next hour." },
  { q: "Will my agent keep watching when I close the chat?", a: "Newsbeat answers tool calls. Recurring checks require a schedule in your assistant or another workflow you configure. A public lookup does not subscribe you to notifications or start a personal background worker." },
  { q: "Can I share a discovery?", a: "Yes. A discovery card offers X, Telegram and copy options with its asset, explanation and source context. You choose and send the post yourself. Shared evidence retains its original expiry; sharing does not renew it." },
];

export function hhmm(iso: string | null): string {
  if (!iso) return "\u2014";
  return `${iso.slice(11, 16)}Z`;
}

