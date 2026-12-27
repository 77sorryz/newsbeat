"use client";

import { useEffect, useRef, useState } from "react";
import { AttentionAssessmentFeedResponseSchema, type AttentionAssessmentFeedResponse } from "@rarebird/contracts/attention-assessment";
import { publicSnapshotUrl } from "@/lib/public-snapshot-url";
import type { venueSnapshot } from "./home-polymarket-feed";
import type { PredictionMarket } from "@/lib/prediction-evidence";

// Preserve the server's cooldown across navigation in this tab. The timer
// only re-enables manual refresh. It never schedules a network request.
function retryAfter(response: Response, now: number) {
  const wait = response.headers.get("Retry-After")?.trim() ?? "";
  const until = /^\d+$/.test(wait) ? now + Number(wait) * 1000 : Date.parse(wait);
  return Number.isFinite(until) && until > now && until <= 8.64e15 ? until : now + 60_000;
}

/** A single pair of anonymous snapshot reads per page, also shared by the landing tabs. */
export function useOpeningSnapshot(revision: number, analyzer = false) {
  const [sources, setSources] = useState<{ attention: AttentionAssessmentFeedResponse | null; markets: Parameters<typeof venueSnapshot<PredictionMarket>>[0] } | null>(null);
  const [loading, setLoading] = useState(true), [failed, setFailed] = useState(false), [now, setNow] = useState(0);
  const [retryAt, setRetryAt] = useState(0);
  useEffect(() => {
    if (!retryAt) return;
    let timer: ReturnType<typeof setTimeout>;
    function release() {
      const ms = retryAt - Date.now();
      if (ms > 0) timer = setTimeout(release, Math.min(ms, 2_147_483_647));
      else setRetryAt(0);
    }
    release();
    return () => clearTimeout(timer);
  }, [retryAt]);
  useInitialFeedAnchor(revision === 0 && loading);
  useEffect(() => {
    const controller = new AbortController();
    let alive = true;
    setLoading(true); setFailed(false);
    let blockedUntil = 0;
    const get = async (url: string) => {
      const key = "rarebird:retry:" + url.split("?")[0];
      let until = 0;
      try { until = Number(sessionStorage.getItem(key)); } catch { /* private browsing */ }
      if (Number.isFinite(until) && until <= 8.64e15 && until > Date.now()) {
        blockedUntil = Math.max(until, blockedUntil);
        throw new Error("cooldown");
      }
      // Preserve this visit's same-origin firewall verification. The public
      // snapshot adapter forwards only the Accept header to the data service.
      const response = await fetch(url, { signal: controller.signal, credentials: "same-origin", headers: { Accept: "application/json" } });
      if (response.status === 429) {
        until = retryAfter(response, Date.now());
        blockedUntil = Math.max(until, blockedUntil);
        try { sessionStorage.setItem(key, String(until)); } catch { /* use in-memory deadline */ }
      }
      return response;
    };
    void Promise.allSettled([
      get(analyzer ? "/api/markets?view=analyzer" : "/api/markets?include=hyperliquid").then(async response => { if (!response.ok) throw new Error("markets"); return response.json(); }),
      get(publicSnapshotUrl("/api", "/v2/attention?limit=50")).then(async response => { if (!response.ok) throw new Error("attention"); return response.json(); }),
    ]).then(([marketResult, attentionResult]) => {
      if (!alive) return;
      let attention: AttentionAssessmentFeedResponse | null = null;
      if (attentionResult.status === "fulfilled") {
        const parsed = AttentionAssessmentFeedResponseSchema.safeParse(attentionResult.value);
        if (parsed.success) attention = parsed.data;
      }
      const markets = marketResult.status === "fulfilled" ? marketResult.value : null;
      setRetryAt(blockedUntil);
      setSources({ attention, markets }); setNow(Date.now()); setLoading(false);
      setFailed(!attention && !markets);
    }).catch(() => { if (alive) { setLoading(false); setFailed(true); } });
    return () => { alive = false; controller.abort(); };
  }, [revision, analyzer]);
  const cooldown = retryAt ? "Feed requests are limited. Refresh after " +
    new Date(retryAt).toLocaleTimeString("en-US", {hour:"numeric", minute:"2-digit", second:"2-digit"}) + "." : "";
  return { sources, loading, failed, now, setNow, cooldown };
}

// A browser follows the fragment while the feed still contains placeholders.
// Restore its position once, unless the visitor has already taken control.
function useInitialFeedAnchor(pending: boolean) {
  const anchor = useRef("");
  useEffect(() => {
    if (!pending) {
      if (anchor.current && (location.hash === anchor.current || (anchor.current === "#perps" && !location.hash))) {
        document.getElementById(anchor.current.slice(1))?.scrollIntoView({ behavior: "instant" });
      }
      anchor.current = "";
      return;
    }
    const targets = location.pathname === "/app"
      ? ["#signals", "#openings", "#watching"]
      : ["#prediction-engine", "#how-attention-works", "#pricing", "#airdrop"];
    const chart = location.pathname === "/app" && !location.hash && new URLSearchParams(location.search).has("perp");
    if (chart) targets.push("");
    if (!targets.includes(location.hash) && location.hash !== "#perps") return;
    anchor.current = chart ? "#perps" : location.hash;
    const cancel = () => { anchor.current = ""; };
    const events = ["wheel", "touchmove", "pointerdown", "keydown", "hashchange"];
    for (const event of events) window.addEventListener(event, cancel, { passive: true });
    return () => { for (const event of events) window.removeEventListener(event, cancel); };
  }, [pending]);
}
