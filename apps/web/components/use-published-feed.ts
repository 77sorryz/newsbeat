"use client";
import { useEffect, useMemo, useState } from "react";
import { FeedSchema, FRESH_MS, DEVELOPING_NEWS_MS, type Feed } from "@rarebird/contracts";
import { currentQuote } from "./stock-observation";

export function usePublishedFeed(
  stock: string | null = null,
  initialized = true,
  keepEdition = false,
) {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState<"limited" | "unavailable" | null>(null);
  const [revision, setRevision] = useState(0);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!initialized) return;
    const controller = new AbortController();
    let alive = true;
    setLoading(true);
    setProblem(null);
    // The main wire stays readable during a manual check. Scoped research must clear on symbol changes.
    if (!keepEdition || stock) setFeed(null);
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    fetch("/api/feed" + (stock ? "?symbol=" + encodeURIComponent(stock) : ""), {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (response.status === 429) throw new Error("feed_limited");
        if (!response.ok) throw new Error("feed_unavailable");
        return FeedSchema.parse(await response.json());
      })
      .then((data) => {
        if (alive) {
          setFeed(data);
          setNow(Date.now());
        }
      })
      .catch((error: unknown) => {
        if (!alive) return;
        setFeed(null);
        setProblem(
          error instanceof Error && error.message === "feed_limited" ? "limited" : "unavailable",
        );
      })
      .finally(() => {
        window.clearTimeout(timeout);
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [revision, stock, initialized, keepEdition]);
  // Expire evidence locally. Page views and expiry never start inference or provider requests.
  useEffect(() => {
    if (!feed) return;
    const deadlines = [
      feed.expires_at,
      feed.coverage.price_check
        ? new Date(Date.parse(feed.coverage.price_check.checked_at) + 12 * 3600_000).toISOString()
        : null,
      feed.generated_at ? new Date(Date.parse(feed.generated_at) + FRESH_MS).toISOString() : null,
      ...feed.reports.flatMap((r) => [
        ...(r.developing_news
          ? [new Date(Date.parse(r.published_at) + DEVELOPING_NEWS_MS).toISOString()]
          : []),
        ...[r, ...(r.also_reported_by ?? [])].map((item) =>
          new Date(Date.parse(item.published_at) + 12 * 3600_000).toISOString(),
        ),
      ]),
      ...feed.signals.map((s) => s.expires_at),
      ...feed.signals.map((s) => new Date(Date.parse(s.published_at) + 3600_000).toISOString()),
      ...[...(feed.quotes ?? []), ...feed.signals.map((s) => s.market.quote)].flatMap((q) =>
        q
          ? [FRESH_MS, 12 * 3600_000].map((age) =>
              new Date(Date.parse(q.observed_at) + age).toISOString(),
            )
          : [],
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

  // A lead ages into the ordinary wire locally, without another feed read.
  const edition = useMemo(() => {
    if (!feed) return null;
    let changed = false;
    const reports = feed.reports.map((r) => {
      const expired = r.developing_news && now - Date.parse(r.published_at) >= DEVELOPING_NEWS_MS;
      const others = r.also_reported_by?.filter(
        (item) => now - Date.parse(item.published_at) < 12 * 3600_000,
      );
      if (!expired && others?.length === r.also_reported_by?.length) return r;
      changed = true;
      return {
        ...r,
        developing_news: expired ? false : r.developing_news,
        also_reported_by: others,
      };
    });
    if (!changed) return feed;
    reports.sort(
      (a, b) =>
        Number(!!b.developing_news) - Number(!!a.developing_news) ||
        b.published_at.localeCompare(a.published_at),
    );
    return { ...feed, reports };
  }, [feed, now]);
  const available = useMemo(
    () =>
      feed?.signals
        .filter((s) => Date.parse(s.expires_at) > now)
        .map((s) => {
          const quote = s.market.quote;
          if (!quote && s.kind === "news_watch") return s;
          const valid =
            quote &&
            quote.beat_id === s.beat_id &&
            quote.symbol === s.ticker &&
            Date.parse(quote.observed_at) <= now &&
            now - Date.parse(quote.observed_at) < 12 * 3600_000
              ? quote
              : null;
          const current = valid && currentQuote(valid, now) && s.market.status === "current";
          const expired = s.kind === "developing" && now - Date.parse(s.published_at) >= 3600_000;
          const paired =
            s.market.reaction_percent !== null &&
            s.market.reaction_start &&
            s.market.reaction_end &&
            Date.parse(s.market.reaction_start) <= Date.parse(s.published_at) &&
            Date.parse(s.market.reaction_end) >= Date.parse(s.published_at) &&
            s.market.reaction_end === quote?.observed_at;
          if (current && !expired && (s.kind === "news_watch" || paired)) return s;
          return {
            ...s,
            kind: "news_watch" as const,
            context: expired
              ? "The early observation window has ended."
              : "A current price comparison is unavailable.",
            market: {
              ...s.market,
              quote: valid,
              status: current
                ? ("current" as const)
                : valid
                  ? ("last_observation" as const)
                  : ("unavailable" as const),
              reaction_percent: null,
              reaction_start: null,
              reaction_end: null,
            },
          };
        }) ?? [],
    [feed, now],
  );
  return {
    available,
    feed: edition,
    published: feed,
    loading,
    failed: problem !== null,
    limited: problem === "limited",
    now,
    refresh: () => setRevision((n) => n + 1),
  };
}
