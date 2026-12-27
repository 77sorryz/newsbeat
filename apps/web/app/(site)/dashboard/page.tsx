import MarketAnalyzer from "@/components/site/market-analyzer";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/dashboard", "Prediction desk | Rarebird",
  "Analyze a screenshot, explore prediction markets linked to recent news and practice with virtual positions.");

export default function PredictionDesk() {
  return <MarketAnalyzer initial="home" />;
}
