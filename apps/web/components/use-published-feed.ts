"use client";
import { useEffect, useState } from "react";
import { FeedSchema, type Feed } from "@rarebird/contracts";

export function usePublishedFeed(stock: string | null = null, initialized = true) {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!initialized) return;
    const controller = new AbortController();
    let alive = true;
    setLoading(true);
    setFailed(false);
    setFeed(null);
    const timeout = window.setTimeout(() => controller.abort(), 12000);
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
      .catch(() => {
        if (alive) setFailed(true);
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

  return { feed, loading, failed, now, refresh: () => setRevision((n) => n + 1) };
}
