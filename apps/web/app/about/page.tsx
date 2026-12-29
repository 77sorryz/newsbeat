import type { Metadata } from "next";
import { Icon } from "@/components/icons";
import "./about.css";

export const metadata: Metadata = {
  title: "How Newsbeat works",
  description:
    "How Newsbeat matches company headlines to U.S. stocks and measures market reactions.",
  alternates: { canonical: "/about" },
};

export default function About() {
  return (
    <main id="main" className="shell method">
      <header className="method-lead">
        <div>
          <p className="eyebrow">Methodology</p>
          <h1>How Newsbeat works</h1>
          <p className="method-deck">
            Follow a company from the first headline to the market’s response. Newsbeat brings the
            original reporting and available stock data together by ticker.
          </p>
          <a href="/">
            Read market news <Icon name="arrow" size={20} />
          </a>
        </div>
        <figure>
          <div className="method-art" />
          <figcaption>Financial district · AI illustration</figcaption>
        </figure>
      </header>
      <div className="method-columns">
        <div className="method-copy">
          <section>
            <h2>Where the news comes from</h2>
            <p>
              Newsbeat collects headlines from Google News and publishers’ RSS feeds. It checks
              company names and tickers against a list of 1,528 U.S.-listed companies and groups
              duplicate reports.
            </p>
            <p>
              Each headline links to its publisher. The time beside it is when the publisher
              released the story. Coverage varies by edition, and a name match can be wrong.
            </p>
          </section>
          <section>
            <h2>How to read a signal</h2>
            <p>
              When scoring is enabled, TypeSafe AI assesses how closely a report relates to a
              company, what’s new and how much it could matter. A report needs scores of at least
              0.90 for company identity, 0.65 for relevance and 0.40 for materiality to qualify.
            </p>
            <dl>
              <div>
                <dt>Developing</dt>
                <dd>
                  A report less than an hour old scores at least 0.65 for novelty and the stock has
                  moved less than 0.35% in either direction.
                </dd>
              </div>
              <div>
                <dt>Market move</dt>
                <dd>
                  The stock has risen or fallen by at least 0.5% since the observation before
                  publication.
                </dd>
              </div>
              <div>
                <dt>News watch</dt>
                <dd>
                  The report qualifies, but the available price data places it in neither category.
                  That includes stories without a comparable pair of quotes.
                </dd>
              </div>
            </dl>
          </section>
          <section>
            <h2>What the price change tells you</h2>
            <p>
              Newsbeat compares a quote taken within 30 minutes before publication with a quote
              recorded at or after discovery. The second quote must be no more than 17 minutes old.
            </p>
            <p>
              Timing alone can’t establish that a headline caused a move. The scores describe the
              reporting and don’t predict returns.
            </p>
          </section>
        </div>
        <aside>
          <h2>Edition guide</h2>
          <dl>
            <div>
              <dt>Coverage</dt>
              <dd>U.S. stocks</dd>
            </div>
            <div>
              <dt>Company directory</dt>
              <dd>1,528</dd>
            </div>
            <div>
              <dt>Story window</dt>
              <dd>12 hours</dd>
            </div>
            <div>
              <dt>All times</dt>
              <dd>UTC</dd>
            </div>
            <div>
              <dt>Updates</dt>
              <dd>Manual</dd>
            </div>
          </dl>
          <p>
            Refresh checks for a newer edition. Saved stories stay in this browser until 12 hours
            after publication.
          </p>
          <p>Industry illustrations are AI-generated and don’t depict the events reported.</p>
          <a href="/app">
            Company research <Icon name="arrow" />
          </a>
          <a href="/developers">
            Feed API <Icon name="arrow" />
          </a>
        </aside>
      </div>
    </main>
  );
}
