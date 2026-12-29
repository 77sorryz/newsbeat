"use client";

import { useEffect, useRef, useState } from "react";
import { STOCKS, type Report, type Stock } from "@rarebird/contracts";
import { Icon } from "./icons";
import { usePublishedFeed } from "./use-published-feed";

const catalog = new Map(STOCKS.map((stock) => [stock.beat_id, stock]));
const HOUR = 3600000;
const savedKey = "newsbeat.saved.v1";
const clock = (value: string) => value.slice(11, 16);
const stamp = (value: string) =>
  new Date(value).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" }) +
  " · " +
  clock(value) +
  " UTC";
const companiesFor = (r: Report) => r.candidates.flatMap((id) => catalog.get(id) ?? []);
function illustration(r: Report) {
  const text =
    r.title +
    " " +
    companiesFor(r)
      .map((s) => s.label)
      .join(" ");
  if (
    /\b(Ford|Tesla|General Motors|SUV|automakers?|vehicles?|cars?|auto(motive)?|trucks?)\b/i.test(
      text,
    )
  )
    return "auto";
  if (
    /\b(healthcare|health|FDA|pharma|drug|vaccine|clinical|medical|Abbott|Pfizer|biotech|treatment|cancer)\b/i.test(
      text,
    )
  )
    return "health";
  if (
    /\b(industrial|manufacturing|factory|production|steel|refinery|oil|gas|miner|energy|pipeline)\b/i.test(
      text,
    )
  )
    return "industry";
  return "market";
}

function readSaved() {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(savedKey) ?? "[]");
    if (Array.isArray(ids))
      return ids.filter((id): id is string => typeof id === "string").slice(-500);
  } catch {
    /* Storage may be disabled in a private tab. */
  }
  return [];
}

function CompanyLinks({ report }: { report: Report }) {
  return (
    <div className="wire-tickers">
      {companiesFor(report).map((stock) => (
        <a
          key={stock.beat_id}
          href={"/app?stock=" + encodeURIComponent(stock.ticker)}
          title={"Research " + stock.label}
        >
          {stock.ticker} <span>{stock.label}</span>
        </a>
      ))}
    </div>
  );
}

function Story({
  report,
  lead,
  collected,
  saved,
  toggle,
  signal,
}: {
  report: Report;
  lead: boolean;
  collected?: string | null;
  saved: boolean;
  toggle: () => void;
  signal?: string;
}) {
  const links = { href: report.url, target: "_blank", rel: "noreferrer" };
  const Heading = lead ? "h2" : "h3";
  return (
    <article className={lead ? "lead-story" : "wire-story"}>
      {lead && (
        <a {...links} className={"story-art art-" + illustration(report)} aria-hidden tabIndex={-1}>
          <span>AI illustration</span>
        </a>
      )}
      <div className="story-copy">
        <div className="story-byline">
          {lead && <span className="lead-label">Latest</span>}
          <span className="wire-source">{report.source}</span>
          <span className="byline-dot" aria-hidden>
            ·
          </span>
          <time title={stamp(report.published_at)} dateTime={report.published_at}>
            {report.published_at.slice(0, 10) === collected?.slice(0, 10)
              ? clock(report.published_at) + " UTC"
              : stamp(report.published_at)}
          </time>
        </div>
        <Heading data-long={report.title.length > 115 || undefined}>
          <a {...links}>{report.title}</a>
        </Heading>
        <div className="story-actions">
          <CompanyLinks report={report} />
          {signal && (
            <a href={"/app?stock=" + encodeURIComponent(signal)} className="wire-signal">
              View signal <Icon name="external" size={13} />
            </a>
          )}
          {lead && (
            <a {...links} className="read-story">
              Read story <Icon name="external" size={16} />
            </a>
          )}
          <button
            type="button"
            className="wire-save"
            aria-pressed={saved}
            aria-label={(saved ? "Unsave " : "Save ") + report.title}
            title={saved ? "Remove from saved" : "Save in this browser"}
            onClick={toggle}
          >
            <Icon name="bookmark" size={20} />
          </button>
        </div>
      </div>
    </article>
  );
}

// A volume bucket contains published reports, never a simulated market move.
function Activity({ reports, at }: { reports: Report[]; at: number }) {
  const [hours, setHours] = useState(() =>
    reports.every((r) => at - Date.parse(r.published_at) <= 3 * HOUR) ? 3 : 12,
  );
  const bins = Array<number>(hours === 3 ? 18 : 24).fill(0);
  const step = (hours * HOUR) / bins.length;
  const start = at - hours * HOUR;
  for (const report of reports) {
    const t = Date.parse(report.published_at);
    if (t >= start && t <= at) bins[Math.min(bins.length - 1, Math.floor((t - start) / step))]!++;
  }
  const total = bins.reduce((a, b) => a + b, 0);
  const max = Math.max(...bins, 1);
  const tick = (v: number) => clock(new Date(v).toISOString());
  return (
    <section className="wire-activity" aria-label="News volume">
      <div className="wire-cap">
        <h2>News activity</h2>
        <div className="chart-periods" role="group" aria-label="Activity window">
          {[3, 12].map((h) => (
            <button type="button" key={h} aria-pressed={h === hours} onClick={() => setHours(h)}>
              {h}h
            </button>
          ))}
        </div>
      </div>
      <p className="wire-amount">
        <strong>{total}</strong> {total === 1 ? "story" : "stories"} in {hours} hours
      </p>
      <div
        className="volume-chart"
        aria-label={"Published stories in " + step / 60000 + "-minute intervals, UTC"}
        role="img"
      >
        {bins.map((n, i) => (
          <div
            key={i}
            data-count={n}
            title={
              tick(start + step * i) +
              "–" +
              tick(start + step * (i + 1)) +
              " UTC · " +
              n +
              (n === 1 ? " story" : " stories")
            }
          >
            <i style={{ height: Math.max(3, (100 * n) / max) + "%" }} />
          </div>
        ))}
      </div>
      <div className="volume-axis">
        <span>{tick(start)}</span>
        <span>{tick(start + (bins.length / 2) * step)}</span>
        <span>{tick(at)} UTC</span>
      </div>
    </section>
  );
}

function rankCompanies(reports: Report[]) {
  const counts = new Map<Stock, number>();
  for (const report of reports)
    for (const stock of companiesFor(report)) counts.set(stock, (counts.get(stock) ?? 0) + 1);
  return Array.from(counts).sort((a, b) => b[1] - a[1]);
}

function Companies({
  companies,
  chosen,
  select,
}: {
  companies: [Stock, number][];
  chosen: string;
  select: (s: string) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  return (
    <section className="wire-companies">
      <div className="wire-cap">
        <h2>Companies in the news</h2>
      </div>
      <div className="company-columns" aria-hidden="true">
        <span>Ticker</span>
        <span>Company</span>
        <span>Stories</span>
      </div>
      {companies.slice(0, showAll ? undefined : 7).map(([stock, count]) => (
        <button
          type="button"
          key={stock.beat_id}
          className="wire-company"
          aria-pressed={stock.ticker === chosen}
          onClick={() => select(stock.ticker === chosen ? "" : stock.ticker)}
        >
          <strong>{stock.ticker}</strong>
          <span className="company-name">{stock.label}</span>
          <span className="company-count">{count}</span>
        </button>
      ))}
      {companies.length > 7 && (
        <button className="more-companies" onClick={() => setShowAll(!showAll)}>
          {showAll ? "Show fewer" : "View all " + companies.length + " companies"}
        </button>
      )}
    </section>
  );
}

export default function MarketFeed() {
  const { feed, loading, failed, now, refresh } = usePublishedFeed();
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("");
  const [ticker, setTicker] = useState("");
  const [savedView, setSavedView] = useState(false);
  const [saved, setSaved] = useState<string[]>([]);
  const [sessionOnly, setSessionOnly] = useState(false);
  const [limit, setLimit] = useState(20);
  const search = useRef<HTMLInputElement>(null);
  function reset() {
    setQuery("");
    setTicker("");
    setSource("");
    setLimit(20);
  }
  useEffect(() => {
    function navigate() {
      setSavedView(location.hash === "#saved");
      reset();
      if (location.hash === "#saved" || !location.hash) window.scrollTo({ top: 0 });
    }
    function shortcut(e: KeyboardEvent) {
      if (
        e.key !== "/" ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        (e.target instanceof HTMLElement &&
          e.target.matches("input,textarea,select,[contenteditable]"))
      )
        return;
      e.preventDefault();
      search.current?.focus();
    }
    function sync() {
      setSaved(readSaved());
    }
    sync();
    navigate();
    window.addEventListener("hashchange", navigate);
    window.addEventListener("storage", sync);
    window.addEventListener("keydown", shortcut);
    return () => {
      window.removeEventListener("hashchange", navigate);
      window.removeEventListener("storage", sync);
      window.removeEventListener("keydown", shortcut);
    };
  }, []);
  function toggle(id: string) {
    const next = saved.includes(id) ? saved.filter((v) => v !== id) : [...saved, id].slice(-500);
    setSaved(next);
    try {
      localStorage.setItem(savedKey, JSON.stringify(next));
    } catch {
      setSessionOnly(true);
    }
  }
  const reports = (feed?.reports ?? [])
    .filter((r) => Date.parse(r.published_at) + 12 * HOUR > now)
    .sort((a, b) => b.published_at.localeCompare(a.published_at));
  const scope = savedView ? reports.filter((r) => saved.includes(r.id)) : reports;
  const companies = rankCompanies(scope);
  const sources = [...new Set(scope.map((r) => r.source))].sort();
  const term = query.trim().toLowerCase();
  const selected = scope.filter((r) => {
    if (source && r.source !== source) return false;
    const matched = companiesFor(r);
    if (ticker && !matched.some((s) => s.ticker === ticker)) return false;
    if (!term) return true;
    if (term.startsWith("$") || term.length === 1)
      return matched.some((s) => s.ticker.toLowerCase() === term.replace(/^\$/, ""));
    return [r.title, r.source, ...matched.flatMap((s) => [s.label, s.ticker])].some((v) =>
      v.toLowerCase().includes(term),
    );
  });
  const filtering = !!(term || source || ticker);
  const lead = !filtering && !savedView ? selected[0] : undefined;
  const list = lead ? selected.slice(1) : selected;
  const frontPage = !!lead && list.length >= 3;
  const renderStory = (r: Report) => (
    <Story
      key={r.id}
      report={r}
      lead={r === lead}
      collected={feed?.generated_at}
      saved={saved.includes(r.id)}
      toggle={() => toggle(r.id)}
      signal={
        feed?.signals.find(
          (s) => Date.parse(s.expires_at) > now && s.evidence.some((e) => e.id === r.id),
        )?.ticker
      }
    />
  );
  const coverage = feed?.coverage;
  const failedChecks = coverage && coverage.source_checks > coverage.sources_ok;
  const collected = feed?.generated_at;
  const publishedAt = collected ? Date.parse(collected) : 0;
  const expired = feed?.expires_at && Date.parse(feed.expires_at) <= now;

  return (
    <div className={savedView ? "saved-view" : "all-view"}>
      <div className="wire-head">
        <div className="wire-title">
          <h1>{savedView ? "Saved stories" : "Market news"}</h1>
          <div className="wire-status" role="status">
            <span>
              {loading
                ? "Reading feed…"
                : failed
                  ? "Feed unavailable"
                  : collected
                    ? "Updated " + stamp(collected)
                    : "Awaiting reports"}
            </span>
            <button
              type="button"
              title="Check for a newer published feed"
              aria-label="Refresh news feed"
              disabled={loading}
              onClick={refresh}
            >
              <Icon name="refresh" size={17} />
            </button>
          </div>
        </div>
        <label className="wire-search">
          <Icon name="search" size={20} />
          <input
            ref={search}
            value={query}
            aria-label="Search stories, companies or tickers"
            placeholder="Search news or ticker"
            maxLength={100}
            onChange={(e) => {
              setQuery(e.currentTarget.value);
              setLimit(20);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") setQuery("");
            }}
          />
          {query ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery("");
                search.current?.focus();
              }}
            >
              <Icon name="close" />
            </button>
          ) : (
            <kbd>/</kbd>
          )}
        </label>
      </div>
      {failedChecks && (
        <p className="wire-notice">
          {coverage.sources_ok} of {coverage.source_checks} RSS requests succeeded. Some news may be
          missing.
        </p>
      )}
      {sessionOnly && (
        <p role="status" className="wire-notice">
          Browser storage is off. Bookmarks will last for this visit.
        </p>
      )}
      {loading ? (
        <div className="wire-loading" aria-hidden>
          <i />
          <i />
          <i />
        </div>
      ) : failed || !reports.length || !scope.length ? (
        <section className="wire-empty">
          <div className="story-art art-market" aria-hidden>
            <span>AI illustration</span>
          </div>
          <div>
            <h2>
              {failed
                ? "The feed couldn’t load."
                : !reports.length
                  ? expired
                    ? "This edition has expired."
                    : "No recent reports."
                  : "No saved stories yet."}
            </h2>
            <p>
              {failed
                ? "Check your connection and try the published feed again."
                : !reports.length
                  ? "Headlines stay on the feed for 12 hours. " +
                    (coverage?.collection_enabled
                      ? "Check back for the next update."
                      : "An editor publishes each edition manually.")
                  : "Use the bookmark beside a headline to save it in this browser for the rest of its 12-hour window."}
            </p>
            {savedView && !failed ? (
              <a href="/#">
                Back to news feed <Icon name="arrow" />
              </a>
            ) : (
              <button type="button" onClick={refresh}>
                <Icon name="refresh" />
                {failed ? "Try again" : "Check for updates"}
              </button>
            )}
          </div>
        </section>
      ) : (
        <div className="wire-grid">
          <div className={frontPage ? "story-column front-page" : "story-column"}>
            {lead && renderStory(lead)}
            {(list.length > 0 || !lead) && (
              <section className="wire-list">
                <div className="wire-toolbar">
                  <h2>
                    {filtering ? "Results" : savedView ? "Bookmarks" : "More headlines"}{" "}
                    {!frontPage && <span>{list.length}</span>}
                  </h2>
                  <div className="wire-options">
                    <label className="company-option">
                      {ticker || "Companies"}
                      <Icon name="down" size={15} />
                      <select
                        aria-label="Filter by company"
                        value={ticker}
                        onChange={(e) => {
                          setTicker(e.target.value);
                          setLimit(20);
                        }}
                      >
                        <option value="">All companies</option>
                        {companies.map(([s]) => (
                          <option key={s.beat_id} value={s.ticker}>
                            {s.ticker} · {s.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <Icon name="filter" size={16} />
                      <span>{source || "All sources"}</span>
                      <Icon name="down" size={15} />
                      <select
                        aria-label="Filter by source"
                        value={source}
                        onChange={(e) => {
                          setSource(e.target.value);
                          setLimit(20);
                        }}
                      >
                        <option value="">All sources</option>
                        {sources.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
                {filtering && (
                  <div className="wire-filters">
                    <span>{[ticker, source, query.trim()].filter(Boolean).join(" · ")}</span>
                    <button type="button" onClick={reset}>
                      Clear filters <Icon name="close" size={14} />
                    </button>
                  </div>
                )}
                {list.slice(0, frontPage ? 4 : limit).map(renderStory)}
                {!list.length && (
                  <p className="wire-missing" role="status">
                    No headlines match these filters. Try another company or source.
                  </p>
                )}
              </section>
            )}
            {frontPage && list.length > 4 && (
              <section className="earlier wire-list">
                <h2>Earlier headlines</h2>
                {list.slice(4, limit).map(renderStory)}
              </section>
            )}
            {list.length > limit && (
              <button
                type="button"
                className="more-stories"
                onClick={() => setLimit((n) => n + 20)}
              >
                Show more headlines <Icon name="down" />
              </button>
            )}
          </div>
          <aside className="wire-side" aria-label="Edition overview">
            {companies.length > 0 && (
              <Companies
                companies={companies}
                chosen={ticker}
                select={(s) => {
                  setTicker(s);
                  setLimit(20);
                  if (window.matchMedia("(max-width: 1000px)").matches) window.scrollTo({ top: 0 });
                }}
              />
            )}
            <Activity reports={scope} at={publishedAt} key={savedView ? "saved" : "all"} />
            <p className="wire-notes">
              {savedView
                ? "Saved in this browser until each story expires."
                : coverage?.collection_enabled
                  ? "Coverage refreshes when a new batch is published."
                  : "Manually updated."}{" "}
              Stories expire after 12 hours.{" "}
              {feed &&
                feed.coverage.reports > feed.reports.length &&
                "Showing the 100 most recent reports. "}
              <a href="/about">How it works</a>
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}
