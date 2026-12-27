import type { OpenedPrediction, OpeningSubject } from "@rarebird/api";
import type { AttentionAssessmentFeedResponse } from "@rarebird/contracts/attention-assessment";
import { comparableMarket } from "./compare-odds";
import { POLYMARKET_SNAPSHOT_MS } from "./home-polymarket";
import { dedupeEvidence } from "./market-workspace";
import { collectedPredictionEvidence, isXPost, deskCandidates, type PredictionEvidence, predictionMarketHref, type KalshiFeed, type PredictionMarket } from "./prediction-evidence";
import { currentPolymarket, addPolymarketCandidates, predictionEvidence, type OpeningCandidate } from "./prediction-openings";

export type ScanMarket = {
  id: string;
  title: string;
  kind: "polymarket" | "kalshi";
  categoryLabel: "Polymarket" | "Kalshi";
  venueUrl: string;
  subject: string;
  value: string;
  observedAt: string;
  deadline: number;
  yesAsk: number | null;
  yesBid: number | null;
  rules: string;
  endsAt: string | null;
  opening: OpeningSubject | null;
  leads: PredictionEvidence[];
};

type Snapshot = { generated_at?: string; polymarket?: { status?: string; generated_at?: string };
  markets?: PredictionMarket[]; kalshi?: KalshiFeed };

function orderBook(bid: number, ask: number) {
  return 0 < bid && bid < ask && ask < 100
    ? { yesBid: bid, yesAsk: ask } : { yesBid: null, yesAsk: null };
}

// Reused on the server. Screenshot text is only a local search hint and can
// never supply odds, settlement rules or evidence for a model judgment.
export function scanDesk(attention: AttentionAssessmentFeedResponse | null, raw: unknown, now: number) {
  const snapshot = (raw ?? {}) as Snapshot;
  const current = attention && Date.parse(attention.generated_at ?? "") <= now && Date.parse(attention.valid_until) > now
    && attention.status !== "empty" && attention.status !== "unavailable";
  const collected = current ? collectedPredictionEvidence(attention, now) : [];
  const evidence: PredictionEvidence[] = [], posts: PredictionEvidence[] = [];
  for (const row of collected) {
    if (!isXPost(row)) evidence.push(row);
    else {
      const expires = Math.min(Date.parse(row.expires_at), Date.parse(row.published_at) + 3600000);
      if (expires > now) posts.push({ ...row, expires_at: new Date(expires).toISOString() });
    }
  }
  posts.sort((a,b) => Date.parse(b.published_at) - Date.parse(a.published_at));
  // Match only the question or named outcome. The oracle in the rules
  // (e.g. Chainlink for a Bitcoin contract) is not the event being traded.
  const leadsFor = (question: string) => posts.length
    ? dedupeEvidence(deskCandidates({ question }, posts))
      .sort((a,b) => Date.parse(b.published_at) - Date.parse(a.published_at)) : [];
  const rows: ScanMarket[] = [];
  const { open, timestamp } = currentPolymarket(snapshot, now);
  if (open.length) {
    const candidates: OpeningCandidate[] = [];
    if (evidence.length) addPolymarketCandidates(candidates, evidence, open, timestamp, deskCandidates);
    const byId = new Map(candidates.map(row => [row.id, row]));
    const validUntil = Date.parse(timestamp) + POLYMARKET_SNAPSHOT_MS;
    for (const m of open) {
      const observedAt = m.poly_observed_at ?? snapshot.polymarket?.generated_at ?? snapshot.generated_at ?? "";
      const at = Date.parse(observedAt);
      const deadline = Math.min(validUntil, at + POLYMARKET_SNAPSHOT_MS, m.end_date ? Date.parse(m.end_date) : Infinity);
      if (!(at <= now && now < deadline)) continue;
      const id = "polymarket:" + m.id, candidate = byId.get(id);
      const side = m.outcomes[0]!;
      const rules = m.description?.trim() ?? "";
      const book = comparableMarket(m) && m.best_bid != null && m.best_ask != null
        ? orderBook(Math.round(m.best_bid * 10000) / 100, Math.round(m.best_ask * 10000) / 100)
        : orderBook(0, 0);
      rows.push({ id, title: m.question, kind: "polymarket", categoryLabel: "Polymarket",
        venueUrl: predictionMarketHref(m)!, leads: leadsFor(m.question), subject: side.name, value: (side.price * 100).toFixed(1) + "¢",
        observedAt, deadline, ...book, rules, endsAt: m.end_date,
        opening: candidate && rules ? { ...candidate, observedAt,
          expiresAt: new Date(Math.min(deadline, Date.parse(candidate.expiresAt!))).toISOString() } : null });
    }
  }

  const k = snapshot.kalshi;
  if (k?.status === "partial" && Array.isArray(k.markets) && Date.parse(k.generated_at ?? "") <= now) {
    const validUntil = Date.parse(k.valid_until ?? "");
    for (const m of k.markets) {
      const at = Date.parse(m.observed_at);
      const deadline = Math.min(validUntil, Date.parse(m.valid_until), Date.parse(m.close_time), at + 12 * 60_000);
      const book = orderBook(m.yes_bid, m.yes_ask);
      if (!(at <= now && now < deadline) || book.yesAsk == null || !m.title || !m.ticker || !m.yes_sub_title
        || !/^https:\/\/(?:www\.)?kalshi\.com\/markets\//i.test(m.href)) continue;
      const id = "kalshi:" + m.ticker, title = m.title + " · " + m.yes_sub_title;
      const rules = [m.rules_primary, m.rules_secondary].filter(Boolean).join("\n");
      const reports = dedupeEvidence(deskCandidates({ question: title }, evidence)).slice(0, 3);
      const value = m.yes_ask + "¢";
      const opening: OpeningSubject | null = !reports.length || !rules ? null : {
        id, kind: "kalshi", title, subject: "Yes", subjectName: m.yes_sub_title, marketValue: value,
        marketCaption: "Kalshi Yes ask before fees", change: null, observedAt: m.observed_at,
        expiresAt: new Date(Math.min(deadline, ...reports.map(r => Date.parse(r.expires_at)))).toISOString(),
        href: m.href, positiveCase: "Yes on " + title, jevModel: reports[0]!.model,
        resolution: { rules: rules.slice(0, 1200), truncated: rules.length > 1200, source: null, endsAt: m.close_time },
        evidence: predictionEvidence(reports),
        guidance: { verdict: "Check the rules", headline: title, why: "The reporting mentions the underlying subject.",
          nextCheck: "Check the specified settlement source and deadline in the Kalshi rules.",
          risk: "The report may concern a different threshold or time period.", quality: "unverified",
          qualityLabel: "Contract fit unverified", evidenceNote: "Matched by subject only." },
      };
      rows.push({ id, kind: "kalshi", title, categoryLabel: "Kalshi", subject: "Yes", value,
        observedAt: m.observed_at, deadline, ...book, rules, endsAt: m.close_time, venueUrl: m.href, leads: leadsFor(title), opening });
    }
  }
  const latest = (row: ScanMarket) => Math.max(0, ...[...(row.opening?.evidence ?? []), ...row.leads]
    .map(report => Date.parse(report.published_at)));
  // One card per report. Break ties with complete rules and a tighter book
  // so venue input order doesn't decide which contract the user sees first.
  const spread = (row: ScanMarket) => row.yesAsk != null && row.yesBid != null ? row.yesAsk - row.yesBid : 100;
  rows.sort((a,b) => latest(b) - latest(a)
    || Number(!!a.opening?.resolution?.truncated) - Number(!!b.opening?.resolution?.truncated)
    || spread(a) - spread(b));
  const status = current ? attention.coverage.notes?.find(note => note.startsWith("Agent Reach · ")) : undefined;
  return { markets: rows, posts: dedupeEvidence(posts), status, validUntil: current ? Date.parse(attention.valid_until) : Infinity };
}

export function scanMarkets(attention: AttentionAssessmentFeedResponse | null, raw: unknown, now: number) {
  return scanDesk(attention, raw, now).markets;
}

export function confirmedOpening(row: ScanMarket | undefined, reports: string[], now: number) {
  const candidate = row?.opening;
  if (!row || !candidate || candidate.evidence.some(isXPost) || candidate.resolution?.truncated || !reports.length || !(row.deadline > now && Date.parse(candidate.expiresAt ?? "") > now)
    || reports.length !== candidate.evidence.length || !reports.every((id,i) => candidate.evidence[i]?.report_id === id)) return null;
  return candidate;
}

export function evidenceVerdict(result: OpenedPrediction) {
  const { jev, astra, resolution } = result;
  const direction = jev.direction.value;
  if (!result.evidence.length || result.evidence.some(isXPost) || !resolution?.rules || resolution.truncated ||
    !((jev.candidateFit ?? 0) >= .65 && jev.strength.index >= 2)) return "unclear";
  if (result.synthesis === "astra" && astra?.stance !== (direction === "supports" ? "constructive" : "cautious")) return "unclear";
  return direction;
}
