import type { Metadata } from "next";
export const metadata: Metadata = { title: "Method & limits", alternates: { canonical: "/about" } };
export default function About() {
  return (
    <main id="main" className="shell prose">
      <p className="eyebrow">Method & limits</p>
      <h1>
        The story and
        <br />
        the measurement.
      </h1>
      <p>
        Newsbeat collects recent company headlines, matches them to a preserved catalog of 1,528
        US-listed companies, and connects them to available stock observations.
      </p>
      <h2>Sources come first.</h2>
      <p>
        Google News RSS and direct publisher feeds provide headlines and publication times. Newsbeat
        does not claim to read a complete article when only a headline is available. The publisher
        link remains attached to every report.
      </p>
      <h2>AI scores describe evidence.</h2>
      <p>
        TypeSafe AI checks identity, relevance, novelty, materiality and the direction of a
        development. Signals require at least 0.90 identity, 0.65 relevance and 0.40 materiality.
        These semantic scores are not calibrated probabilities of a price change.
      </p>
      <h2>Early is a measured condition.</h2>
      <p>
        A developing signal needs a novel, material report from the last hour, a stock observation
        from before publication and a current observation collected after discovery. A measured
        change below 0.35% qualifies as a small reaction. Missing observations cannot establish an
        early signal. A move of at least 0.5% is labelled as a measured move.
      </p>
      <h2>Freshness is visible.</h2>
      <p>
        Evidence expires after twelve hours. Current quotes must be no more than seventeen minutes
        old. Older measurements show their original timestamps. The app does not infer a live price
        from an old observation.
      </p>
      <h2>The collector has an explicit switch.</h2>
      <p>
        The core ships with no scheduled jobs. Opening a page reads a saved snapshot and never
        starts collection or inference. Collection and paid AI scoring each require an operator to
        enable them.
      </p>
      <p>
        Collection coverage is bounded. Not every company or publisher is checked on each pass.
        Headlines near price changes may be unrelated, and no signal guarantees a trade outcome.
      </p>
      <a className="primary-button" href="/app">
        Go to the desk ↗
      </a>
    </main>
  );
}
