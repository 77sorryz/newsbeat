"use client";
import { useEffect, useRef, useState } from "react";
import { FeedSchema, type Feed, type Signal } from "@rarebird/contracts";

const label = { developing: "Developing", market_move: "Measured move", news_watch: "News watch" };
const time = (value: string) =>
  new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }) + " UTC";
const signed = (value: number) => `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
type StockResult = { beat_id: string; ticker: string; label: string };
export default function NewsDesk() {
  const [feed, setFeed] = useState<Feed | null>(null),
    [failed, setFailed] = useState(false),
    [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0),
    [now, setNow] = useState(0),
    [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState<string | null>(null),
    [stock, setStock] = useState<string | null>(null);
  const [query, setQuery] = useState(""),
    [results, setResults] = useState<StockResult[]>([]),
    [searching, setSearching] = useState(false),
    [searchError, setSearchError] = useState("");
  const [copied, setCopied] = useState(false),
    [copyError, setCopyError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null),
    searchController = useRef<AbortController | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const [initialized, setInitialized] = useState(false);
  useEffect(() => {
    const symbol = new URLSearchParams(window.location.search).get("stock");
    if (symbol && /^[A-Z][A-Z0-9.\-]{0,9}$/.test(symbol)) {
      setStock(symbol);
      setQuery(symbol);
    }
    setInitialized(true);
    return () => searchController.current?.abort();
  }, []);
  useEffect(() => {
    if (!initialized) return;
    const controller = new AbortController();
    let alive = true;
    setLoading(true);
    setFailed(false);
    setFeed(null);
    setSelected(null);
    fetch("/api/feed" + (stock ? "?symbol=" + encodeURIComponent(stock) : ""), {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("feed_unavailable");
        return FeedSchema.parse(await response.json());
      })
      .then((data) => {
        if (alive) {
          setFeed(data);
          setNow(Date.now());
        }
      })
      .catch((error) => {
        if (alive && error.name !== "AbortError") setFailed(true);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
      controller.abort();
    };
  }, [revision, stock, initialized]);
  // Expire evidence locally. Page views and expiry never start inference or provider requests.
  useEffect(() => {
    if (!feed) return;
    const deadlines = [
      feed.expires_at,
      feed.generated_at
        ? new Date(Date.parse(feed.generated_at) + 17 * 60_000).toISOString()
        : null,
      ...feed.reports.map((r) =>
        new Date(Date.parse(r.published_at) + 12 * 3600_000).toISOString(),
      ),
      ...feed.signals.map((s) => s.expires_at),
      ...feed.signals.map((s) => new Date(Date.parse(s.published_at) + 3600_000).toISOString()),
      ...feed.signals.map((s) =>
        s.market.quote
          ? new Date(Date.parse(s.market.quote.observed_at) + 17 * 60_000).toISOString()
          : null,
      ),
    ]
      .flatMap((value) => (value ? [Date.parse(value)] : []))
      .filter((at) => at > now);
    const timer = deadlines.length
      ? setTimeout(() => setNow(Date.now()), Math.max(1, Math.min(...deadlines) - Date.now() + 1))
      : undefined;
    const visible = () => {
      if (document.visibilityState === "visible") setNow(Date.now());
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [feed, now]);
  const available =
    feed?.signals
      .filter((s) => Date.parse(s.expires_at) > now)
      .map((s) =>
        s.kind === "developing" &&
        (now - Date.parse(s.published_at) >= 3600_000 ||
          !s.market.quote ||
          now - Date.parse(s.market.quote.observed_at) > 17 * 60_000)
          ? {
              ...s,
              kind: "news_watch" as const,
              context:
                "Material company reporting. The early observation window has ended. Refresh the saved snapshot to check the latest available market context.",
            }
          : s,
      ) ?? [];
  const signals = available.filter((s) => filter === "all" || s.kind === filter);
  const reports =
    feed?.reports.filter((r) => Date.parse(r.published_at) + 12 * 3600_000 > now) ?? [];
  const reportingOnly = !loading && !failed && reports.length > 0 && !available.length;
  const current = available.find((s) => s.id === selected);
  const snapshotCurrent =
    !!feed?.generated_at &&
    Date.parse(feed.generated_at) <= now &&
    now - Date.parse(feed.generated_at) < 17 * 60_000;
  function choose(symbol: string | null) {
    searchController.current?.abort();
    setSearching(false);
    setResults([]);
    setSearchError("");
    setQuery(symbol ?? "");
    setStock(symbol);
    setFilter("all");
    window.history.replaceState(
      null,
      "",
      "/app" + (symbol ? "?stock=" + encodeURIComponent(symbol) : ""),
    );
  }
  async function search(event: React.FormEvent) {
    event.preventDefault();
    searchController.current?.abort();
    if (!query.trim()) {
      choose(null);
      return;
    }
    const controller = new AbortController();
    searchController.current = controller;
    setSearching(true);
    setSearchError("");
    setResults([]);
    try {
      const response = await fetch("/api/search?q=" + encodeURIComponent(query.trim()), {
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("search_unavailable");
      const value = (await response.json()) as { stocks: StockResult[] };
      if (!value.stocks.length) setSearchError("No matching company in the stock catalog.");
      else if (
        value.stocks.length === 1 ||
        value.stocks[0]!.ticker.toLowerCase() === query.trim().toLowerCase()
      )
        choose(value.stocks[0]!.ticker);
      else setResults(value.stocks);
    } catch (error) {
      if ((error as Error).name !== "AbortError")
        setSearchError("Company search is unavailable. Try again.");
    } finally {
      if (searchController.current === controller) setSearching(false);
    }
  }
  function open(signal: Signal, button: HTMLButtonElement) {
    opener.current = button;
    setSelected(signal.id);
    setCopied(false);
    setCopyError("");
    requestAnimationFrame(() => {
      heading.current?.focus();
      heading.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  }
  async function copy(signal: Signal) {
    setCopyError("");
    const url = window.location.origin + "/app?stock=" + encodeURIComponent(signal.ticker);
    const text = `${signal.ticker} · ${signal.headline}\n\n${signal.context}\n\n${signal.evidence[0]?.source} · ${signal.evidence[0]?.url}\nResearch in Newsbeat: ${url}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopyError("Clipboard unavailable. You can copy the source link directly.");
    }
  }
  return (
    <>
      <div className="desk-heading">
        <div>
          <p className="eyebrow">News + market context</p>
          <h1>
            The news desk<span>.</span>
          </h1>
          <p>Developing company stories, with the evidence and market response in view.</p>
        </div>
        <button
          className="secondary-button"
          disabled={loading}
          onClick={() => setRevision((n) => n + 1)}
          aria-label="Refresh saved snapshot"
        >
          {loading ? "Reading…" : "Refresh snapshot"} <span aria-hidden="true">↻</span>
        </button>
      </div>
      <div className="desk-status" role="status">
        <span>
          <i className={snapshotCurrent ? "status-dot" : "status-dot inactive"} />
          {loading
            ? "Reading the saved feed"
            : failed
              ? "Snapshot unavailable"
              : feed?.generated_at
                ? `${snapshotCurrent ? "Latest collection" : "Last collection"} · ${time(feed.generated_at)}`
                : "No collection published"}
        </span>
        <span>
          {feed?.coverage.collection_enabled ? "Collection enabled" : "Collector paused"}
          {feed?.coverage.scoring_enabled ? " · AI scoring enabled" : " · AI scoring off"}
        </span>
      </div>
      <div className="desk-controls">
        <div
          className="filter-tabs"
          hidden={reportingOnly}
          role="group"
          aria-label="Filter signals"
        >
          {[
            ["all", "All signals"],
            ["developing", "Developing"],
            ["market_move", "Measured moves"],
            ["news_watch", "News watches"],
          ].map(([value, name]) => (
            <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value!)}>
              {name}
            </button>
          ))}
        </div>
        <form className="company-search" role="search" onSubmit={search}>
          <label className="visually-hidden" htmlFor="company-query">
            Find a company or ticker
          </label>
          <input
            id="company-query"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Company or ticker"
            maxLength={80}
            autoComplete="off"
          />
          <button disabled={searching} type="submit">
            {searching ? "…" : "Find"}
          </button>
        </form>
      </div>
      {results.length > 0 && (
        <div className="search-results" aria-label="Company results">
          {results.map((s) => (
            <button key={s.beat_id} onClick={() => choose(s.ticker)}>
              <strong>{s.ticker}</strong> {s.label}
            </button>
          ))}
        </div>
      )}
      {searchError && (
        <p role="alert" className="inline-alert">
          {searchError}
        </p>
      )}
      {stock && (
        <div className="stock-scope">
          <span>
            Company focus <strong>{stock}</strong>
          </span>
          <button onClick={() => choose(null)}>Show all companies ×</button>
        </div>
      )}
      <div className="desk-layout" hidden={reportingOnly}>
        <section className="signal-list" aria-labelledby="signals-heading" aria-busy={loading}>
          <div className="list-heading">
            <h2 id="signals-heading">Market attention</h2>
            <span>
              {signals.length} {signals.length === 1 ? "finding" : "findings"}
            </span>
          </div>
          {loading ? (
            <div className="desk-empty">
              <p className="eyebrow">Reading saved evidence</p>
              <h3>One moment.</h3>
              <p>Loading the latest published collection.</p>
            </div>
          ) : failed ? (
            <div className="desk-empty">
              <p className="eyebrow">Feed unavailable</p>
              <h3>The snapshot could not be read.</h3>
              <p>Refresh to try the saved feed again.</p>
            </div>
          ) : signals.length === 0 ? (
            <div className="desk-empty">
              <span className="empty-mark" aria-hidden="true">
                ＋
              </span>
              <p className="eyebrow">Evidence first</p>
              <h3>
                {feed?.generated_at
                  ? "No current signals in this view."
                  : "Ready for the next collection."}
              </h3>
              <p>
                {!feed?.coverage.collection_enabled
                  ? "The collector is paused. Published signals will appear here when the news engine is enabled."
                  : feed.coverage.scoring === "disabled"
                    ? "News is being collected. TypeSafe AI scoring is off, so reports are listed below without an AI signal."
                    : "A signal needs accepted company evidence. Missing scores or market observations are shown as gaps."}
              </p>
              <a href="/#example">See a sample signal →</a>
            </div>
          ) : (
            signals.map((signal) => (
              <button
                className="signal-card"
                key={signal.id}
                aria-pressed={selected === signal.id}
                onClick={(event) => open(signal, event.currentTarget)}
              >
                <div className="signal-top">
                  <span className="company-id">
                    <strong>{signal.ticker}</strong>
                    <span>{signal.company}</span>
                  </span>
                  <span className={`signal-kind ${signal.kind}`}>{label[signal.kind]}</span>
                </div>
                <h3>{signal.headline}</h3>
                <div className="signal-bottom">
                  <span>
                    {signal.catalyst} · {signal.evidence[0]?.source}
                  </span>
                  <time dateTime={signal.published_at}>{time(signal.published_at)}</time>
                </div>
                <div className="signal-foot">
                  <span className={`direction ${signal.direction}`}>
                    {signal.direction === "mixed"
                      ? "Mixed / uncertain"
                      : signal.direction === "favorable"
                        ? "Favorable development"
                        : "Adverse development"}
                  </span>
                  <span>
                    Inspect evidence <span aria-hidden="true">↗</span>
                  </span>
                </div>
              </button>
            ))
          )}
        </section>
        <aside
          className="research-panel"
          data-open={current ? "true" : "false"}
          aria-labelledby="research-title"
        >
          {current ? (
            <>
              <div className="panel-top">
                <span className="eyebrow">Research view</span>
                <button
                  onClick={() => {
                    setSelected(null);
                    opener.current?.focus();
                  }}
                  aria-label="Close research view"
                >
                  ×
                </button>
              </div>
              <h2 id="research-title" ref={heading} tabIndex={-1}>
                {current.ticker}
                <span>{current.company}</span>
              </h2>
              <p className={`signal-kind ${current.kind}`}>{label[current.kind]}</p>
              <h3 className="detail-headline">{current.headline}</h3>
              <p className="detail-context">{current.context}</p>
              <div className="market-observation">
                <p className="eyebrow">Market observation</p>
                {current.market.quote ? (
                  <>
                    <div className="observation-value">
                      <strong>
                        {current.market.quote.price.toLocaleString("en-US", {
                          style: "currency",
                          currency: "USD",
                          maximumFractionDigits: 2,
                        })}
                      </strong>
                      <span>
                        {current.market.quote.change_percent !== null
                          ? signed(current.market.quote.change_percent) + " vs prior close"
                          : "Prior close unavailable"}
                      </span>
                    </div>
                    <p>
                      {now - Date.parse(current.market.quote.observed_at) <= 17 * 60_000
                        ? "Current observation"
                        : "Last available observation"}{" "}
                      · {time(current.market.quote.observed_at)}
                    </p>
                    <p>
                      Alpaca · {current.market.quote.feed.toUpperCase()} ·{" "}
                      {current.market.quote.kind.replaceAll("_", " ")}
                    </p>
                    {current.market.reaction_percent !== null && (
                      <p>
                        Measured reaction {signed(current.market.reaction_percent)}
                        <br />
                        {time(current.market.reaction_start!)} →{" "}
                        {time(current.market.reaction_end!)}
                      </p>
                    )}
                  </>
                ) : (
                  <p>
                    A current stock measurement is unavailable. The news evidence stands on its own.
                  </p>
                )}
              </div>
              <div className="evidence-list">
                <p className="eyebrow">Original reporting</p>
                {current.evidence.map((report) => (
                  <a href={report.url} target="_blank" rel="noreferrer" key={report.id}>
                    <span>
                      {report.source} <span aria-hidden="true">↗</span>
                    </span>
                    <strong>{report.title}</strong>
                    <small>
                      Published {time(report.published_at)}
                      <br />
                      First seen {time(report.first_seen_at)}
                    </small>
                  </a>
                ))}
              </div>
              <details className="score-details">
                <summary>TypeSafe AI judgments</summary>
                <p>Semantic evidence ratings, from 0 to 1.</p>
                <dl>
                  {(
                    [
                      ["identity", "Company identity"],
                      ["relevance", "Relevance"],
                      ["novelty", "Novelty"],
                      ["materiality", "Materiality"],
                      ["favorable", "Favorable development"],
                      ["adverse", "Adverse development"],
                    ] as const
                  ).map(([key, name]) => (
                    <div key={key}>
                      <dt>{name}</dt>
                      <dd>{current.judgment[key].toFixed(2)}</dd>
                    </div>
                  ))}
                </dl>
                <p>
                  {current.judgment.model} · {time(current.judgment.scored_at)}
                </p>
                <small className="request-hash">Request {current.judgment.request_hash}</small>
              </details>
              <button className="secondary-button copy-button" onClick={() => copy(current)}>
                {copied ? "Evidence copied ✓" : "Copy finding & source ↗"}
              </button>
              <p role="status" className="copy-status">
                {copyError || (copied ? "Includes the source and research link." : "")}
              </p>
            </>
          ) : (
            <>
              <p className="eyebrow">Research view</p>
              <h2 id="research-title">
                The evidence
                <br />
                behind the story.
              </h2>
              <p className="panel-intro">
                Open a finding to see the company development, original reporting and available
                market response together.
              </p>
              <ol className="research-checks">
                <li>
                  <span>01</span>What changed?
                </li>
                <li>
                  <span>02</span>Which company is affected?
                </li>
                <li>
                  <span>03</span>Has the market responded?
                </li>
              </ol>
              <a className="text-button" href="/about">
                Method & limits ↗
              </a>
            </>
          )}
        </aside>
      </div>
      <section className="raw-reports" aria-labelledby="reports-heading">
        <div className="list-heading">
          <h2 id="reports-heading">Collected reporting</h2>
          <span>
            {reports.length} recent {reports.length === 1 ? "report" : "reports"}
          </span>
        </div>
        <p className="reports-intro">
          {reportingOnly && "No qualifying signals in this snapshot. "}
          These headlines matched company names in the last 12 hours. Open a headline to check the
          original reporting.
        </p>
        {reports.length ? (
          <ul>
            {reports.map((report) => (
              <li key={report.id}>
                <span className="report-publisher">
                  {report.source}
                  <small>{time(report.published_at)}</small>
                </span>
                <a href={report.url} target="_blank" rel="noreferrer">
                  {report.title} <span aria-hidden="true">↗</span>
                </a>
                <span className="report-state">
                  {Object.keys(report.scores).length ? "Scored" : "Unscored"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="no-report">
            {loading
              ? "Reading the collection…"
              : "No reporting within the current evidence window."}
          </p>
        )}
      </section>
      {feed && (
        <details className="coverage-details">
          <summary>Collection coverage & limits</summary>
          <p>
            {feed.coverage.sources_ok} of {feed.coverage.source_checks} news source checks
            succeeded. {feed.coverage.scored_matches} scored company matches,{" "}
            {feed.coverage.pending_matches} unscored matches, {feed.coverage.quotes} retained stock
            observations. Scoring {feed.coverage.scoring}.
          </p>
          {feed.coverage.notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
          <p>
            Evidence expires after twelve hours. Refresh reads saved data and does not run
            collection or AI analysis.
          </p>
        </details>
      )}
    </>
  );
}
