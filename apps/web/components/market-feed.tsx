"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  FRESH_MS,
  REFRESH_MS,
  STOCKS,
  type Report,
  type Stock,
  type Signal,
} from "@rarebird/contracts";
import { companiesFor } from "@/lib/report-companies";
import { Icon } from "./icons";
import Activity from "./terminal-activity";
import HeadlineTape from "./headline-tape";
import { usePublishedFeed } from "./use-published-feed";

const HOUR = 3600000;
const savedKey = "newsbeat.saved.v1";
const clock = (value: string) => value.slice(11, 19);
const stamp = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", { timeZone: "UTC", day: "2-digit", month: "short" }) +
  " " +
  clock(value) +
  " UTC";
const desk = (symbol: string) => "/app?stock=" + encodeURIComponent(symbol);
const pad = (n: number) => String(n).padStart(2, "0");

function DirectoryMatches({ term }: { term: string }) {
  const value = term.replace(/^\$/, "");
  if (!value) return null;
  const matches = STOCKS.filter(
    (s) =>
      s.ticker.toLowerCase() === value ||
      (!term.startsWith("$") && s.label.toLowerCase().includes(value)),
  )
    .sort(
      (a, b) => Number(b.ticker.toLowerCase() === value) - Number(a.ticker.toLowerCase() === value),
    )
    .slice(0, 6);
  if (!matches.length) return null;
  return (
    <section className="wire-directory" aria-label="Company directory">
      <h3>Company directory</h3>
      {matches.map((s) => (
        <a key={s.beat_id} href={desk(s.ticker)}>
          <strong>{s.ticker}</strong>
          {s.label}
          <Icon name="right" size={14} />
        </a>
      ))}
    </section>
  );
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

function rankCompanies(reports: Report[]) {
  const ranks = new Map<Stock, { count: number; last: string }>();
  for (const r of reports)
    for (const stock of companiesFor(r)) {
      const existing = ranks.get(stock);
      if (existing) existing.count++;
      else ranks.set(stock, { count: 1, last: r.published_at });
    }
  return Array.from(ranks).sort((a, b) => b[1].count - a[1].count);
}

function Companies({
  companies,
  ticker,
  select,
}: {
  companies: ReturnType<typeof rankCompanies>;
  ticker: string;
  select: (ticker: string) => void;
}) {
  const max = companies[0]?.[1].count || 1;
  return (
    <section className="term-panel company-monitor">
      <div className="term-bar">
        <span className="pane-id" aria-hidden>
          02
        </span>
        <h2>Company monitor</h2>
        <span className="panel-count">{pad(companies.length)}</span>
        {ticker && (
          <button className="all-tickers" onClick={() => select("")}>
            Show all
          </button>
        )}
      </div>
      <div className="company-scroll">
        <div className="issuer-row terminal-labels" aria-hidden="true">
          <span>Ticker</span>
          <span>Company</span>
          <span>Stories</span>
          <span>Last UTC</span>
        </div>
        {companies.map(([s, { count, last }]) => (
          <button
            type="button"
            className="issuer-row"
            key={s.beat_id}
            aria-pressed={ticker === s.ticker}
            onClick={() => select(ticker === s.ticker ? "" : s.ticker)}
            title={ticker === s.ticker ? "Clear company filter" : "Filter headlines to " + s.label}
          >
            <strong>{s.ticker}</strong>
            <span>{s.label}</span>
            <span className="issue-count">
              <i aria-hidden>
                <i style={{ width: (100 * count) / max + "%" }} />
              </i>
              {count}
            </span>
            <span title={stamp(last)}>{last.slice(11, 16)}</span>
          </button>
        ))}
      </div>
      <div className="company-hint">Select a ticker to filter the wire</div>
    </section>
  );
}

type HeadlineProps = {
  report: Report;
  index: number;
  current: boolean;
  saved: boolean;
  signal?: Signal;
  select: () => void;
  toggle: () => void;
};
function Headline({ report, index, current, saved, signal, select, toggle }: HeadlineProps) {
  const issuers = companiesFor(report);
  return (
    <article
      className="headline-row"
      data-report={report.id}
      data-current={current}
      data-index={index}
    >
      <span className="row-index" aria-hidden>
        {pad(index + 1)}
      </span>
      <time title={stamp(report.published_at)} dateTime={report.published_at}>
        {clock(report.published_at)}
      </time>
      <div className="row-symbols">
        {issuers.map((s) => (
          <a
            key={s.beat_id}
            href={desk(s.ticker)}
            title={"Research " + s.label}
            aria-label={s.ticker + " " + s.label}
          >
            {s.ticker}
          </a>
        ))}
        {!issuers.length && "—"}
      </div>
      <div className="row-title">
        <button className="select-story" type="button" aria-pressed={current} onClick={select}>
          {report.title}
        </button>
        {signal && (
          <a className="row-signal" href={desk(signal.ticker)}>
            View signal <Icon name="right" size={12} />
          </a>
        )}
      </div>
      <a
        className="publisher"
        href={report.url}
        aria-label={"Read " + report.title + " at " + report.source}
        target="_blank"
        rel="noreferrer"
        title={"Open " + report.source}
      >
        <span>{report.source}</span>
        <Icon name="external" size={13} />
      </a>
      <button
        className="wire-save"
        type="button"
        aria-pressed={saved}
        aria-label={(saved ? "Unsave " : "Save ") + report.title}
        title={saved ? "Remove from saved" : "Save in this browser"}
        onClick={toggle}
      >
        <Icon name="bookmark" size={17} />
      </button>
    </article>
  );
}

type DetailProps = {
  report: Report;
  reports: Report[];
  index: number;
  total: number;
  saved: boolean;
  selectIndex: (index: number) => void;
  selectRelated: (r: Report) => void;
  toggle: () => void;
  close?: () => void;
};
function Detail({
  report,
  reports,
  index,
  total,
  saved,
  selectIndex,
  selectRelated,
  toggle,
  close,
}: DetailProps) {
  const [copy, setCopy] = useState<"Copy link" | "Copied" | "Copy failed">("Copy link");
  const tickers = companiesFor(report);
  const related = reports
    .filter((r) => r.id !== report.id && r.candidates.some((id) => report.candidates.includes(id)))
    .slice(0, 3);
  async function copyStory() {
    try {
      await navigator.clipboard.writeText(report.url);
      setCopy("Copied");
    } catch {
      setCopy("Copy failed");
    }
  }
  return (
    <section className="term-panel story-detail" aria-label="Story details">
      <div className="term-bar">
        <span className="pane-id" aria-hidden>
          03
        </span>
        <h2>Story detail</h2>
        <div className="detail-paging">
          <span>
            {pad(index + 1)} / {pad(total)}
          </span>
          <button
            type="button"
            aria-label="Previous story"
            disabled={index <= 0}
            onClick={() => selectIndex(index - 1)}
          >
            <Icon name="left" size={17} />
          </button>
          <button
            type="button"
            aria-label="Next story"
            disabled={index >= total - 1}
            onClick={() => selectIndex(index + 1)}
          >
            <Icon name="right" size={17} />
          </button>
          {close && (
            <button type="button" aria-label="Close story" onClick={close}>
              <Icon name="close" />
            </button>
          )}
        </div>
      </div>
      <div className="story-view">
        <div className="story-issuers">
          {tickers.map((s) => (
            <a href={desk(s.ticker)} key={s.beat_id}>
              <b>{s.ticker} US</b> {s.label}
            </a>
          ))}
          <span>{report.source}</span>
        </div>
        <h3>{report.title}</h3>
        <div className="pub-times">
          <span>
            Published <b>{stamp(report.published_at)}</b>
          </span>
          <span>
            First seen <b>{stamp(report.first_seen_at)}</b>
          </span>
        </div>
        <div className="story-tools">
          <a className="read-source" target="_blank" rel="noreferrer" href={report.url}>
            Open source <Icon name="external" size={15} />
          </a>
          {tickers[0] && (
            <a href={desk(tickers[0].ticker)}>
              Research {tickers[0].ticker} <Icon name="right" size={15} />
            </a>
          )}
          <button type="button" onClick={toggle} aria-pressed={saved}>
            <Icon name="bookmark" size={15} />
            {saved ? "Saved" : "Save"}
          </button>
          <button type="button" onClick={copyStory} aria-live="polite">
            <Icon name={copy === "Copied" ? "check" : "copy"} size={15} />
            {copy}
          </button>
        </div>
        {related.length > 0 && (
          <div className="related-stories">
            <h4>Related headlines</h4>
            {related.map((r) => (
              <button key={r.id} onClick={() => selectRelated(r)}>
                <span>{clock(r.published_at)}</span>
                <span>{r.title}</span>
                <Icon name="right" size={14} />
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default function MarketFeed() {
  const { feed, loading, failed, limited, now, refresh } = usePublishedFeed(null, true, true);
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("");
  const [ticker, setTicker] = useState("");
  const [savedView, setSavedView] = useState(false);
  const [saved, setSaved] = useState<string[]>([]);
  const [sessionOnly, setSessionOnly] = useState(false);
  const [limit, setLimit] = useState(21);
  const [choice, setChoice] = useState("");
  const [ascending, setAscending] = useState(false);
  const [sheet, setSheet] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const sheetRef = useRef<HTMLDialogElement>(null);
  const rows = useRef<HTMLDivElement>(null);

  const lastEdition = useRef<{ ids: Set<string>; cutoff: number } | null>(null);
  const [updateNote, setUpdateNote] = useState("");

  // Compare editions only. Filtering, sorting, and saving never announce old stories as arrivals.
  useLayoutEffect(() => {
    if (!feed) return;
    const previous = lastEdition.current;
    // Older headlines can return to the visible window when its mix of companies changes.
    const additions = new Set(
      feed.reports
        .filter(
          (r) =>
            !previous?.ids.has(r.id) &&
            (!previous || Date.parse(r.first_seen_at) > previous.cutoff),
        )
        .map((r) => r.id),
    );
    lastEdition.current = {
      ids: new Set(feed.reports.map((r) => r.id)),
      cutoff:
        feed.generated_at && feed.coverage.reports > feed.reports.length
          ? Date.parse(feed.generated_at)
          : -Infinity,
    };
    if (previous) {
      setUpdateNote(
        additions.size === 0
          ? "No new headlines"
          : additions.size + (additions.size === 1 ? " new headline" : " new headlines"),
      );
    }
    if (window.matchMedia("(prefers-reduced-motion: no-preference)").matches) {
      let position = 0;
      rows.current?.querySelectorAll<HTMLElement>("article[data-report]").forEach((row) => {
        if (!additions.has(row.dataset.report!)) return;
        const from = previous
          ? { backgroundColor: "#885000" }
          : { opacity: 0.1, transform: "translateY(-4px)" };
        row.animate?.([from, {}], {
          duration: previous ? 950 : 270,
          delay: Math.min(position++, 8) * 52,
          easing: "ease-out",
          fill: "backwards",
        });
      });
    }
    if (!previous) return;
    const timer = window.setTimeout(() => setUpdateNote(""), 3800);
    return () => window.clearTimeout(timer);
  }, [feed]);

  function reset() {
    setQuery("");
    setTicker("");
    setSource("");
    setChoice("");
    setLimit(21);
    if (rows.current) rows.current.scrollTop = 0;
  }
  function changeFilter() {
    setChoice("");
    setLimit(20);
    if (rows.current) rows.current.scrollTop = 0;
  }
  function toggle(id: string) {
    const next = saved.includes(id) ? saved.filter((v) => v !== id) : [...saved, id].slice(-500);
    setSaved(next);
    try {
      localStorage.setItem(savedKey, JSON.stringify(next));
    } catch {
      setSessionOnly(true);
    }
  }
  useEffect(() => {
    function navigate() {
      setSavedView(location.hash === "#saved");
      reset();
      setSheet(false);
      window.scrollTo({ top: 0 });
    }
    function sync() {
      setSaved(readSaved());
    }
    sync();
    navigate();
    window.addEventListener("hashchange", navigate);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("hashchange", navigate);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const reports = (feed?.reports ?? [])
    .filter((r) => Date.parse(r.published_at) + 12 * HOUR > now)
    .sort((a, b) => b.published_at.localeCompare(a.published_at));
  const scope = savedView ? reports.filter((r) => saved.includes(r.id)) : reports;
  const companies = rankCompanies(scope);
  const sources = [...new Set(scope.map((r) => r.source))].sort();
  const term = query.trim().toLowerCase();
  const filtered = scope.filter((r) => {
    if (source && r.source !== source) return false;
    const stocks = companiesFor(r);
    if (ticker && !stocks.some((s) => s.ticker === ticker)) return false;
    if (!term) return true;
    if (term.startsWith("$") || term.length === 1)
      return stocks.some((s) => s.ticker.toLowerCase() === term.replace(/^\$/, ""));
    return [r.title, r.source, ...stocks.flatMap((s) => [s.label, s.ticker])].some((v) =>
      v.toLowerCase().includes(term),
    );
  });
  if (ascending) filtered.reverse();
  const index = Math.max(
    0,
    filtered.findIndex((r) => r.id === choice),
  );
  const active = filtered[index];
  const filtering = !!(term || source || ticker);
  const collected = feed?.generated_at;
  const expired = !!feed?.expires_at && Date.parse(feed.expires_at) <= now;
  const coverage = feed?.coverage;
  const failedChecks = coverage && coverage.source_checks > coverage.sources_ok;
  const snapshotOld = collected && now - Date.parse(collected) >= FRESH_MS;
  const canBrowse = !!scope.length;
  const initialLoad = loading && !feed;
  const viewSheet = sheet && !!active;
  function selectIndex(i: number, focus = false) {
    const item = filtered[i];
    if (!item) return;
    setChoice(item.id);
    if (i >= limit) setLimit(i + 20);
    if (sheet) sheetRef.current?.scrollTo(0, 0);
    else
      requestAnimationFrame(() => {
        const row = rows.current?.querySelector<HTMLButtonElement>(
          '[data-index="' + i + '"] .select-story',
        );
        if (focus) row?.focus({ preventScroll: true });
        row?.closest("article")?.scrollIntoView({ block: "nearest" });
      });
  }
  function choose(i: number) {
    const mobile = window.matchMedia("(max-width: 720px)").matches;
    if (mobile) {
      setChoice(filtered[i]!.id);
      setSheet(true);
    } else selectIndex(i);
  }
  function selectRelated(r: Report) {
    const i = filtered.indexOf(r);
    if (i !== -1) selectIndex(i);
    else {
      reset();
      setChoice(r.id);
      setLimit(scope.length);
      requestAnimationFrame(() =>
        rows.current
          ?.querySelector("[aria-pressed=true].select-story")
          ?.scrollIntoView({ block: "nearest" }),
      );
    }
  }
  useEffect(() => {
    const dialog = sheetRef.current;
    if (!viewSheet || !dialog) {
      setSheet(false);
      return;
    }
    dialog.showModal();
    const mobile = window.matchMedia("(max-width: 720px)");
    function resize() {
      if (!mobile.matches) setSheet(false);
    }
    mobile.addEventListener("change", resize);
    return () => {
      mobile.removeEventListener("change", resize);
      dialog.close();
    };
  }, [viewSheet]);

  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        document.querySelector(".site-header nav[data-open=true]") ||
        (event.target instanceof HTMLElement &&
          event.target.closest("input,textarea,select,[contenteditable]"))
      )
        return;
      const key = event.key.toLowerCase();
      if (!sheet && key === "/") {
        event.preventDefault();
        search.current?.focus();
        search.current?.select();
      } else if (!sheet && key === "escape") {
        reset();
      } else if (!sheet && key === "r" && !event.repeat && !loading) {
        event.preventDefault();
        refresh();
      } else if (active) {
        if (key === "arrowdown" || key === "arrowup") {
          event.preventDefault();
          selectIndex(index + (key === "arrowdown" ? 1 : -1), true);
        } else if (key === "s" && !event.repeat) {
          event.preventDefault();
          toggle(active.id);
        } else if (
          key === "enter" &&
          !event.repeat &&
          event.target instanceof HTMLElement &&
          (event.target === document.body ||
            event.target.matches(".select-story[aria-pressed=true]"))
        ) {
          event.preventDefault();
          rows.current
            ?.querySelector<HTMLAnchorElement>("article[data-current=true] .publisher")
            ?.click();
        }
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const details = active && (
    <Detail
      key={active.id}
      report={active}
      reports={scope}
      index={index}
      total={filtered.length}
      saved={saved.includes(active.id)}
      selectIndex={selectIndex}
      selectRelated={selectRelated}
      toggle={() => toggle(active.id)}
      close={viewSheet ? () => setSheet(false) : undefined}
    />
  );
  return (
    <>
      <div className="command-strip">
        <form
          className="command"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            if (active) {
              search.current?.blur();
              selectIndex(0, true);
              if (window.matchMedia("(max-width:720px)").matches) setSheet(true);
            } else {
              const match = rows.current?.querySelector<HTMLAnchorElement>(".wire-directory a");
              if (match) match.focus();
              else search.current?.focus();
            }
          }}
        >
          <span className="prompt" aria-hidden>
            &gt;
          </span>
          <input
            ref={search}
            value={query}
            onChange={(e) => {
              setQuery(e.currentTarget.value);
              changeFilter();
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                reset();
                search.current?.blur();
              }
            }}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Search stories, companies or tickers"
            placeholder={
              canBrowse || loading
                ? "Search ticker, company or headline"
                : "Look up a company or ticker"
            }
            maxLength={100}
          />
          {query ? (
            <button
              type="button"
              className="erase"
              onClick={() => {
                setQuery("");
                changeFilter();
                search.current?.focus();
              }}
              aria-label="Clear search"
            >
              <Icon name="close" />
            </button>
          ) : (
            <kbd>/</kbd>
          )}
          <button className="go" type="submit">
            GO <span aria-hidden>↵</span>
          </button>
        </form>
        <div className="edition-info" data-loading={loading}>
          {coverage && (
            <span className="check-count">
              RSS{" "}
              <b data-alert={!!failedChecks}>
                {coverage.sources_ok}/{coverage.source_checks}
              </b>
            </span>
          )}
          <span className="snapshot" role="status">
            <b>
              {loading
                ? feed
                  ? "Checking…"
                  : "Reading feed…"
                : failed
                  ? "Feed unavailable"
                  : expired
                    ? "Expired"
                    : !collected
                      ? "No edition"
                      : updateNote || (snapshotOld ? "Last batch" : "Snapshot")}
            </b>
            {collected && (!loading || !canBrowse) && (
              <time dateTime={collected}>{stamp(collected)}</time>
            )}
          </span>
          <button
            type="button"
            title="Check for a newer published edition (R)"
            aria-label="Refresh news feed"
            aria-keyshortcuts="R"
            onClick={refresh}
            disabled={loading}
          >
            <Icon name="refresh" size={16} /> <span>Refresh</span>
          </button>
        </div>
      </div>
      {initialLoad ? (
        <div className="tape-loading" aria-hidden="true">
          <Icon name="activity" size={16} /> Reading news wire…
        </div>
      ) : canBrowse && filtered.length > 0 ? (
        <HeadlineTape reports={filtered} />
      ) : null}
      {failedChecks && (
        <p className="wire-notice">
          Some news may be missing. {coverage.sources_ok} of {coverage.source_checks} RSS requests
          succeeded.
        </p>
      )}
      {sessionOnly && (
        <p className="wire-notice">Browser storage is off. Bookmarks will last for this visit.</p>
      )}
      <div className={"terminal-grid" + (canBrowse ? "" : " unpopulated")}>
        <section className="term-panel news-wire" aria-labelledby="market-heading">
          <div className="term-bar">
            <span className="pane-id" aria-hidden>
              01
            </span>
            <h1 id="market-heading">{savedView ? "Saved stories" : "Market news"}</h1>
            {canBrowse && (
              <>
                <span className="panel-count">{pad(filtered.length)}</span>
                <div className="wire-options">
                  <select
                    value={ticker}
                    aria-label="Filter by company"
                    onChange={(e) => {
                      setTicker(e.currentTarget.value);
                      changeFilter();
                    }}
                  >
                    <option value="">All tickers</option>
                    {companies.map(([s]) => (
                      <option key={s.beat_id} value={s.ticker}>
                        {s.ticker} · {s.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={source}
                    aria-label="Filter by source"
                    onChange={(e) => {
                      setSource(e.currentTarget.value);
                      changeFilter();
                    }}
                  >
                    <option value="">All sources</option>
                    {sources.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>
          {filtering && canBrowse && (
            <div className="wire-filters">
              <span>{[ticker, source, query.trim()].filter(Boolean).join(" · ")}</span>
              <button onClick={reset}>
                Clear filters <Icon name="close" size={14} />
              </button>
            </div>
          )}
          <div className="headline-scroll" ref={rows} aria-busy={loading}>
            <div className="headline-row terminal-labels">
              <span className="row-index">#</span>
              <button
                className="sort-time"
                onClick={() => {
                  setAscending(!ascending);
                  changeFilter();
                }}
                title={ascending ? "Show newest first" : "Show oldest first"}
              >
                UTC {ascending ? "▲" : "▼"}
              </button>
              <span>Ticker</span>
              <span>Headline</span>
              <span>Source</span>
              <Icon name="bookmark" size={14} />
            </div>
            {initialLoad ? (
              <div className="wire-placeholder" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={i}>
                    <i />
                    <i />
                    <i />
                  </div>
                ))}
              </div>
            ) : !canBrowse ? (
              <div className="wire-empty">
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
                    ? limited
                      ? "The host limited this request. Wait a moment, then try again."
                      : "Check your connection and try the published feed again."
                    : !reports.length
                      ? "The wire covers 12 hours. " +
                        (coverage?.collection_enabled
                          ? `Newsbeat checks sources every ${REFRESH_MS / 60_000} minutes. Refresh to see the latest edition.`
                          : "New headlines appear when an editor publishes a batch.")
                      : "Bookmark a headline to keep it here until it expires."}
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
            ) : (
              <>
                {filtered.slice(0, limit).map((r, i) => (
                  <Headline
                    key={r.id}
                    report={r}
                    index={i}
                    current={index === i}
                    saved={saved.includes(r.id)}
                    select={() => choose(i)}
                    toggle={() => toggle(r.id)}
                    signal={feed?.signals.find(
                      (s) =>
                        Date.parse(s.expires_at) > now && s.evidence.some((e) => e.id === r.id),
                    )}
                  />
                ))}
                {!filtered.length && (
                  <p role="status" className="wire-empty">
                    No headlines match these filters. Try another company or source.
                  </p>
                )}
                {filtered.length > limit && (
                  <button className="more-stories" onClick={() => setLimit((n) => n + 20)}>
                    Show more headlines <Icon name="down" />
                  </button>
                )}
              </>
            )}
            {!loading && !filtered.length && term && <DirectoryMatches term={term} />}
          </div>
        </section>
        {canBrowse && (
          <>
            <aside className="terminal-sidebar" aria-label="Edition overview">
              <Companies
                companies={companies}
                ticker={ticker}
                select={(s) => {
                  setTicker(s);
                  changeFilter();
                  if (window.matchMedia("(max-width:980px)").matches) window.scrollTo({ top: 0 });
                }}
              />
              {collected && (
                <Activity
                  reports={scope}
                  at={Date.parse(collected)}
                  key={savedView ? "saved" : "all"}
                />
              )}
            </aside>
            {viewSheet ? (
              <dialog
                className="story-sheet"
                ref={sheetRef}
                aria-label="Selected story"
                onCancel={() => setSheet(false)}
              >
                {details}
              </dialog>
            ) : (
              <div className="details-slot">
                {details || (
                  <section className="term-panel wire-empty">
                    Select a headline to see the details.
                  </section>
                )}
              </div>
            )}
          </>
        )}
      </div>
      <div className="key-strip">
        <div>
          <kbd>/</kbd> Search <kbd>↑</kbd>
          <kbd>↓</kbd> Select <kbd>Enter</kbd> Open source <kbd>S</kbd> Save <kbd>R</kbd> Refresh{" "}
          <kbd>Esc</kbd> Reset
        </div>
        <span>
          {coverage
            ? (coverage.collection_enabled
                ? `Source checks every ${REFRESH_MS / 60_000} min`
                : "Manual updates") + " · 12h window"
            : ""}
        </span>
      </div>
      {coverage && coverage.reports > feed.reports.length && (
        <p className="wire-notice">
          This edition includes {feed.reports.length} of {coverage.reports} reports. The first 21
          are the newest. The rest prioritize a wider range of companies.
        </p>
      )}
    </>
  );
}
