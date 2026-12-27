import { ArrowRight, ArrowUpRight, ChartNoAxesCombined, Newspaper, ScanLine, Sparkles } from "lucide-react";
import { PublicPage, PageFAQ } from "@/components/site/public-page";
import { APP_MONTHLY_PRICE } from "@/lib/pricing";
import { pageMetadata } from "@/lib/seo";
import FlightSky from "@/components/site/flight-sky";
import HomeSignals from "@/components/site/home-signals";
import "./rarebird-home.css";

const home = pageMetadata("/", "Rarebird | AI Analyzer for Prediction Markets",
  "Scan a Polymarket or Kalshi screenshot, check recent news against the settlement rules with TypeSafe AI and try a paper trade.");

const share = { url: "/brand/rarebird-signals.jpg", width: 1200, height: 630, alt: "Rarebird — News signals for prediction markets" };
export const metadata = { ...home,
  openGraph: { ...home.openGraph, images: [share] },
  twitter: { ...home.twitter, images: [share] },
};

const questions = [
  { question: "Can I paste a market link instead?", answer: "Yes. Paste a Polymarket or Kalshi link, type a question or choose a contract from the market browser. Rarebird can match contracts in the current feed. If the event has several outcomes, choose the exact one." },
  { question: "Where does my screenshot go?", answer: "Rarebird reads the English text on your device. The image stays in your browser. When you ask for a brief, Rarebird sends the selected market and report IDs to its server to check the latest evidence." },
  { question: "What happens if the evidence is weak?", answer: "Rarebird shows no clear lean. You can still read the settlement rules and look at the current quote. The app skips the AI call when it has no relevant reporting." },
  { question: "What makes a signal early?", answer: "Rarebird looks for a recent, relevant report with price and odds samples on both sides of publication. If the measured moves are small, it flags the story for a closer look. Odds are sampled periodically, so a move between checks can be missed." },
  { question: "Does 60¢ mean Rarebird gives it a 60% chance?", answer: "No. That price comes from the market. TypeSafe AI evaluates the evidence separately. A highly relevant story can still leave the outcome uncertain." },
  { question: "Can I trade on Rarebird?", answer: "Rarebird helps you research a trade. Check the original source, the contract rules and the latest quote on the trading venue before making a decision." },
  { question: "How do I compare prices with Kalshi?", answer: "Rarebird pairs supported outcomes automatically and compares the best Yes asks before fees. Open a comparison to see quote times and how each market settles. If there’s no match, you can still enter the Kalshi Yes price in cents." },
  { question: "Where can I follow the token announcement?", answer: <span id="airdrop">Follow Rarebird on <a href="https://x.com/rarebird___">X</a> or <a href="https://t.me/rarebirdnetwork">Telegram</a> for updates on the Christmas 2026 token drop and airdrops. There’s no claim form here.</span> },
];

export default function Home() {
  return <div className="flight">
    <PublicPage active="/" strip={false} className="flight-main" skipTo="home-title">
      <section className="flight-hero" aria-labelledby="home-title" data-page-hero>
        <FlightSky />
        <div className="flight-intro">
          <a className="flight-powered" href="/docs/intelligence">
            <Sparkles size={16} aria-hidden="true" /> Powered by TypeSafe AI <ArrowUpRight size={14} aria-hidden="true" />
          </a>
          <h1 id="home-title" tabIndex={-1}>Your AI analyst for<br /> <em>prediction markets.</em></h1>
          <p>Scan a Polymarket or Kalshi screenshot. See which side the news supports and what could change the call.</p>
          <a className="flight-button" href="/app/analyze"><ScanLine size={21} aria-hidden="true" />Analyze a market <ArrowRight size={19} aria-hidden="true" /></a>
          <span className="flight-free">Free early access <i /> No wallet needed</span>
          <div className="flight-explore"><a href="/app">Explore signals <ArrowUpRight size={15}/></a><a href="/dashboard#paper">Try paper trading <ArrowUpRight size={15}/></a></div>
        </div>
      </section>

      <HomeSignals />
      <noscript><p className="flight-width">Enable JavaScript to see the latest signals or visit <a href="https://polymarket.com">Polymarket</a> directly.</p></noscript>

      <section className="flight-width flight-method" id="prediction-engine" aria-labelledby="attention-process-title">
        <div id="how-attention-works" data-reveal>
          <span className="flight-kicker">How it works</span>
          <h2 id="attention-process-title">One question. <em>Three checks.</em></h2>
          <p>A listing announcement lands today. Will trading actually start by Friday? The distinction can decide the outcome.</p>
        </div>
        <ol>
          <li data-reveal><ScanLine aria-hidden="true" /><h3>Find your market</h3><p>Upload a screenshot or paste a link. Confirm the outcome and deadline, especially if several questions look alike.</p></li>
          <li data-reveal><Newspaper aria-hidden="true" /><h3>Check market fit</h3><p>Jev by TypeSafe AI checks the reporting against the rules. An exchange may have announced a listing without setting a start time.</p></li>
          <li data-reveal><ChartNoAxesCombined aria-hidden="true" /><h3>Test your view</h3><p>See what supports Yes or No, what’s missing and what to watch. Try a virtual trade to see the potential gain and loss before fees.</p></li>
        </ol>
        <a className="flight-text" href="/app/markets?venue=polymarket">Explore Polymarket <ArrowUpRight size={17} aria-hidden="true" /></a>
      </section>
      <section className="flight-width flight-plan" id="pricing" aria-labelledby="plan-heading" data-reveal>
        <div>
          <div className="flight-kicker">Pricing</div>
          <h2 id="plan-heading">Free during early access.</h2>
          <p>Explore the feed without an account or wallet. AI briefs currently have a shared daily limit.</p>
        </div>
        <div>
          <h3>{APP_MONTHLY_PRICE}<small> / month</small></h3>
          <p>Unlimited app usage starting in 2027.</p>
          <a href="/pricing" className="flight-text">See pricing <ArrowUpRight size={17} aria-hidden="true" /></a>
        </div>
      </section>
      <section className="flight-width flight-faq" id="faq" aria-labelledby="questions-title">
        <div data-reveal>
          <h2 id="questions-title">Common questions</h2>
          <a className="flight-text" href="/docs">Read the guide <ArrowUpRight size={16} aria-hidden="true" /></a>
        </div>
        <PageFAQ items={questions} />
      </section>
    </PublicPage>
  </div>;
}
