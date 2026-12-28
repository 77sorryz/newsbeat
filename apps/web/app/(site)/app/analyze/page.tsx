import MarketAnalyzer from "@/components/site/market-analyzer";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/app/analyze", "AI prediction market analyzer | Newsbeat",
  "Scan a Polymarket or Kalshi screenshot on your device. Check the rules, compare recent news and simulate a trade.");

export default function AnalyzePage() {
  return <MarketAnalyzer />;
}
