export default function Home() {
  return (
    <main id="main">
      <section className="hero shell">
        <p className="eyebrow">
          <span className="status-dot" /> The news and market research engine
        </p>
        <h1>
          Know what changed.
          <br />
          <span>See what follows.</span>
        </h1>
        <p className="hero-copy">
          Find the company stories worth your attention. Newsbeat connects developing news to
          stocks, checks the market response and keeps the original evidence one click away.
        </p>
        <div className="hero-actions">
          <a className="primary-button" href="/app">
            Explore the news desk <span aria-hidden="true">↗</span>
          </a>
          <a className="text-button" href="#approach">
            How it works <span aria-hidden="true">↓</span>
          </a>
        </div>
        <div className="hero-bottom">
          <span>Google News + publisher feeds</span>
          <span>Stock market observations</span>
          <span>TypeSafe AI evidence filtering</span>
        </div>
      </section>
      <section className="approach shell" id="approach" aria-labelledby="approach-title">
        <div className="section-heading">
          <p className="eyebrow">A simple research loop</p>
          <h2 id="approach-title">
            From a headline
            <br />
            to a clearer picture.
          </h2>
          <p>Start with the event. Use market data to understand what happened around it.</p>
        </div>
        <div className="steps">
          <article>
            <span className="step-number">01 / COLLECT</span>
            <h3>Find the development.</h3>
            <p>
              Collect recent company reporting from Google News and direct publisher feeds. Remove
              repeat headlines and unrelated matches before analysis.
            </p>
          </article>
          <article>
            <span className="step-number">02 / CHECK</span>
            <h3>Establish relevance.</h3>
            <p>
              TypeSafe AI checks the company identity, relevance, novelty and materiality. Accepted
              evidence retains its publisher, timestamp and original judgment.
            </p>
          </article>
          <article>
            <span className="step-number">03 / CONNECT</span>
            <h3>Watch the response.</h3>
            <p>
              Connect the report to stock observations. Distinguish developing news with a small
              measured reaction, a confirmed move and reporting that still needs a market
              measurement.
            </p>
          </article>
        </div>
      </section>
      <section className="closing shell">
        <p className="eyebrow">Built around the original idea</p>
        <h2>
          A small engine.
          <br />A useful question.
        </h2>
        <p>What is happening to this company, and has the market responded?</p>
        <a className="primary-button" href="/app">
          Open Newsbeat <span aria-hidden="true">↗</span>
        </a>
      </section>
    </main>
  );
}
