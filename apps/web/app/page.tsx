import FeedConsole from "@/components/feed-console";
import Network from "@/components/network";
import { Icon } from "@/components/icons";
import SignalExample from "@/components/signal-example";
import { createDemo } from "../../../examples/news-to-signal.mjs";
import "./home.css";

const clock = (at: string) => at.slice(11, 16) + " UTC";

export default function Home() {
  const example = createDemo();
  const [signal] = example.feed.signals;
  return (
    <main id="main">
      <section className="hero shell" aria-labelledby="headline">
        <div className="intro">
          <p className="eyebrow">
            <span className="scan-bars" aria-hidden="true" />
            Open-source market intelligence
          </p>
          <h1 id="headline">
            News in.
            <br />
            <span>Signals out.</span>
          </h1>
          <p className="hero-copy">
            Newsbeat matches headlines to U.S. stocks, checks the evidence with TypeSafe AI, and
            measures how the market reacts.
          </p>
          <div className="hero-actions">
            <a className="primary-button" href="/app">
              Open news desk <Icon name="arrow" />
            </a>
            <a className="secondary-button" href="#feed">
              <Icon name="code" />
              Get the feed
            </a>
          </div>
        </div>
        <Network />
      </section>
      <FeedConsole />
      <section className="approach shell" id="approach" aria-labelledby="approach-title">
        <div>
          <p className="eyebrow">
            <span className="scan-bars" aria-hidden="true" />
            How it works
          </p>
          <h2 id="approach-title">
            What changed?
            <br />
            Did the stock move?
          </h2>
          <p>
            A new headline can arrive before a stock moves. Newsbeat keeps the original story and
            the price observations together so you can check the timing yourself.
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
                    TypeSafe AI checks if the story concerns this company and whether it adds
                    material information.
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
                        The stock moved {signal.market.reaction_percent.toFixed(2)}% between the
                        observations before and after publication.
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
