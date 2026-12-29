import FeedConsole from "@/components/feed-console";
import type { Metadata } from "next";
import { Icon } from "@/components/icons";
import SignalExample from "@/components/signal-example";
import { createDemo } from "../../../../examples/news-to-signal.mjs";
import "./developers.css";

export const metadata: Metadata = {
  title: "Feed API",
  description:
    "Read recent U.S. company news as JSON, filter by ticker, and inspect a sample Newsbeat signal.",
  alternates: { canonical: "/developers" },
};

const endpoints = [
  ["/api/feed", "Read the latest snapshot."],
  ["/api/feed?symbol=F", "Filter reports and signals by ticker."],
  ["/api/search?q=Ford", "Look up a company name or ticker."],
  ["/api/health", "Check collection and scoring settings."],
];

const clock = (at: string) => at.slice(11, 16) + " UTC";

export default function Developers() {
  const example = createDemo();
  const [signal] = example.feed.signals;
  return (
    <main id="main" className="developer-docs">
      <header className="shell api-intro">
        <h1>Newsbeat API</h1>
        <p>
          Get U.S. company headlines, publisher links and timestamps in JSON. No API key required.
        </p>
      </header>
      <section className="shell api-section" id="feed" aria-labelledby="request-title">
        <div>
          <h2 id="request-title">Read the feed</h2>
          <p>
            Run a request to preview the latest edition. An editor publishes each batch manually.
          </p>
        </div>
        <FeedConsole />
      </section>
      <section className="shell api-section" aria-labelledby="endpoints-title">
        <div>
          <h2 id="endpoints-title">Endpoints</h2>
          <p>
            Check <code>generated_at</code> for the edition time. Each story expires 12 hours after
            publication.
          </p>
        </div>
        <ul className="api-endpoints">
          {endpoints.map(([url, description]) => (
            <li key={url}>
              <a href={url} target="_blank" rel="noreferrer">
                <span>GET</span>
                <code>{url}</code>
                <Icon name="external" size={14} />
              </a>
              <span>{description}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="shell api-section" id="approach" aria-labelledby="approach-title">
        <div>
          <h2 id="approach-title">Market signals</h2>
          <p>
            Headlines appear in <code>reports</code>. When scoring is on, Newsbeat groups qualifying
            stories by ticker in <code>signals</code> and includes available stock observations.
          </p>
          <a href="/about">
            Read the methodology <Icon name="arrow" size={16} />
          </a>
        </div>
        <SignalExample json={JSON.stringify(example, null, 2)}>
          {signal ? (
            <ol>
              <li>
                <span>01</span>
                <div>
                  <h3>Match the headline</h3>
                  <p>“{signal.headline}”</p>
                  <samp>
                    {clock(signal.published_at)} → {signal.ticker}
                  </samp>
                </div>
              </li>
              <li>
                <span>02</span>
                <div>
                  <h3>Check the evidence</h3>
                  <p>
                    TypeSafe AI measures how closely the story relates to the company and how much
                    new information it adds.
                  </p>
                  <samp>
                    Relevance {signal.judgment.relevance} · Novelty {signal.judgment.novelty}
                  </samp>
                </div>
              </li>
              <li>
                <span>03</span>
                <div>
                  <h3>Measure the reaction</h3>
                  <p>
                    {signal.market.reaction_percent == null ? (
                      "The price reaction can’t be measured from these observations."
                    ) : (
                      <>
                        The stock moved {signal.market.reaction_percent.toFixed(2)}% between
                        observations.
                      </>
                    )}
                  </p>
                  <samp>
                    {clock(example.feed.generated_at!)} →{" "}
                    {
                      {
                        developing: "Developing",
                        market_move: "Measured move",
                        news_watch: "News watch",
                      }[signal.kind]
                    }
                  </samp>
                </div>
              </li>
            </ol>
          ) : (
            <p>No company matched the evidence checks in this example.</p>
          )}
        </SignalExample>
      </section>
    </main>
  );
}
