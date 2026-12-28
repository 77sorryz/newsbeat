import { ArrowRight, ArrowUpRight, AudioLines, Check, FileSearch, ScanLine, Wallet } from "lucide-react";
import { PublicPage, PageFAQ } from "@/components/site/public-page";
import { APP_MONTHLY_PRICE } from "@/lib/pricing";
import { pageMetadata } from "@/lib/seo";
import HomeSignals from "@/components/site/home-signals";
import "./newsbeat-home.css";

const home = pageMetadata("/", "Newsbeat | AI for Prediction Markets",
  "Analyze a Polymarket or Kalshi screenshot or link. Check recent news against the settlement rules with TypeSafe AI and try a paper trade.");
const share = { url: "/brand/newsbeat-social.png", width: 1200, height: 630, alt: "Newsbeat — Read beyond the odds." };
export const metadata = { ...home,
  openGraph: { ...home.openGraph, images: [share] },
  twitter: { ...home.twitter, images: [share] },
};

const questions = [
  { question: "Can I paste a Polymarket or Kalshi link?", answer: "Yes. Paste the market link or type a question in the analyzer. Newsbeat looks for a match in the current feed. If an event has several outcomes, choose the exact contract you want to check." },
  { question: "Where does my screenshot go?", answer: "Your browser reads the English text on your device. The image stays there. When you request an analysis, Newsbeat sends the selected market and report IDs to check the latest evidence." },
  { question: "What if the news doesn’t point to Yes or No?", answer: "You’ll see “No clear lean.” You can still check the rules and current quote. When there’s no matching reporting, Newsbeat skips the AI call." },
  { question: "What makes a signal early?", answer: "Newsbeat looks for a fresh report with small changes in price and odds between observations before and after publication. Prices can move between checks." },
  { question: "Does 60¢ mean Newsbeat gives Yes a 60% chance?", answer: "No. That price comes from the market. The analyzer checks whether reporting supports a particular outcome. It doesn’t estimate your chance of winning." },
  { question: "How do I compare odds across venues?", answer: "Newsbeat pairs matching Polymarket and Kalshi contracts automatically when both quotes are available. For an unmatched market, you can enter the Kalshi Yes price in cents. Check settlement rules and deadlines before comparing." },
  { question: "Can I practice without connecting a wallet?", answer: "Yes. Choose an outcome and enter a virtual stake. Paper positions stay in this browser. Newsbeat never places orders or holds your funds." },
];

export default function Home() {
  return <div className="flight">
    <PublicPage active="/" strip={false} className="flight-main" skipTo="home-title">
      <section className="nb-hero flight-width" aria-labelledby="home-title" data-page-hero>
        <div className="nb-intro">
          <a className="nb-label" href="#prediction-engine"><AudioLines size={21} strokeWidth={2.6} aria-hidden="true" />AI for prediction markets</a>
          <h1 id="home-title" tabIndex={-1}>Read beyond<br /><em>the odds.</em></h1>
          <p>Scan a Polymarket or Kalshi screenshot or paste a link. See which side the news supports and what could change the outcome.</p>
          <div className="nb-actions">
            <a className="nb-primary" href="/app/analyze"><ScanLine size={20} aria-hidden="true" />Analyze a market</a>
            <a className="nb-secondary" href="/app">Explore signals <ArrowRight size={18} aria-hidden="true" /></a>
          </div>
          <div className="nb-assurances"><Check size={16}/> Free early access <Check size={16}/> No wallet needed</div>
        </div>
        <div className="nb-art" aria-hidden="true">
          <img width="680" height="600" src="/brand/newsbeat-layers.svg" fetchPriority="high" alt=""/>
        </div>
      </section>

      <HomeSignals />
      <noscript><p className="flight-width">Enable JavaScript to see the latest signals or visit <a href="https://polymarket.com">Polymarket</a> directly.</p></noscript>
      <section className="flight-method" id="prediction-engine" aria-labelledby="attention-process-title">
        <div className="flight-width">
          <div id="how-attention-works" data-reveal>
            <span className="flight-kicker">How it works</span>
            <h2 id="attention-process-title">What would settle the bet?</h2>
            <p>A listing announcement lands today. Will trading actually start by Friday? That distinction can decide the outcome.</p>
          </div>
          <ol>
            <li data-reveal><ScanLine aria-hidden="true"/><h3>Choose a contract</h3><p>Drop in a screenshot or link. Check the exact question, outcome and deadline before you run the analysis.</p><a className="flight-text" href="/app/analyze">Open analyzer <ArrowRight size={17}/></a></li>
            <li data-reveal><FileSearch aria-hidden="true"/><h3>Check the evidence</h3><p>Jev by TypeSafe AI compares the reporting with the rules. See what backs Yes, what backs No and what’s missing.</p><a className="flight-text" href="/dashboard#picks">See news picks <ArrowRight size={17}/></a></li>
            <li data-reveal><Wallet aria-hidden="true"/><h3>Try a paper trade</h3><p>Take a virtual position at the quoted price. Track it in this browser without putting real funds at risk.</p><a className="flight-text" href="/dashboard#paper">Try paper trading <ArrowRight size={17}/></a></li>
          </ol>
        </div>
      </section>
      <section className="flight-width flight-plan" id="pricing" aria-labelledby="plan-heading" data-reveal>
        <div>
          <div className="flight-kicker">Pricing</div>
          <h2 id="plan-heading">Free during early access.</h2>
          <p>Explore the feed without an account. AI briefs currently have a shared daily limit.</p>
          <a href="/pricing" className="flight-text">See pricing <ArrowUpRight size={17} aria-hidden="true" /></a>
        </div>
        <div>
          <h3>{APP_MONTHLY_PRICE}<small> / month</small></h3>
          <p>Unlimited app usage starting in 2027.</p>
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
