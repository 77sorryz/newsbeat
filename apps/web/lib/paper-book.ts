import type { ScanMarket } from "./scan-markets";

type Market = Pick<ScanMarket, "id" | "title" | "categoryLabel" | "observedAt" | "deadline" | "yesBid" | "yesAsk">;
export type PaperSide = "Yes" | "No";
export type PaperPosition = {
  id: string;
  marketId: string;
  venue: Market["categoryLabel"];
  title: string;
  side: PaperSide;
  stakeCents: number;
  entryCents: number;
  observedAt: number;
  openedAt: number;
  exit?: { at: number; bidCents: number };
};
export const PAPER_BOOK_KEY = "rarebird:paper-book:v1";

// Quotes can have hundredths of a cent. Carry the entire fractional position
// through the calculation and round the dollar proceeds only once.
const ticks = (price: number) => Math.round(price * 100);
const validPrice = (v: unknown): v is number => typeof v === "number" && ticks(v) > 0 && ticks(v) < 10_000;
const proceeds = (stake: number, entry: number, bid: number) => Math.round(stake * ticks(bid) / ticks(entry));

export function paperQuote(market: Market | null | undefined, side: PaperSide, now: number) {
  if (!market || !market.id || !market.title || (side !== "Yes" && side !== "No")) return null;
  const { yesBid, yesAsk, deadline } = market;
  const observedAt = Date.parse(market.observedAt);
  if (!Number.isFinite(deadline) || !(observedAt <= now && now < deadline) || !validPrice(yesAsk) || !validPrice(yesBid)) return null;
  const bid = ticks(yesBid), ask = ticks(yesAsk);
  if (bid >= ask) return null;
  // For a binary pair, buying No takes the complement of the Yes bid.
  return side === "Yes" ? { askCents: ask / 100, bidCents: bid / 100, observedAt }
    : { askCents: (10_000 - bid) / 100, bidCents: (10_000 - ask) / 100, observedAt };
}

export function paperEstimate(market: Market, side: PaperSide, stake: string, now: number) {
  const quote = paperQuote(market, side, now);
  const dollars = stake.trim().replace(",", ".");
  if (!quote || !/^(?:\d{1,6}(?:\.\d{0,2})?|\.\d{1,2})$/.test(dollars)) return null;
  const stakeCents = Math.round(Number(dollars) * 100);
  if (stakeCents < 1) return null;
  const entryCents = quote.askCents;
  return { entryCents, stakeCents, observedAt: quote.observedAt, lossCents: -stakeCents,
    winCents: proceeds(stakeCents, entryCents, 100) - stakeCents };
}

export function openPaperPosition(market: Market, side: PaperSide, stake: string, now: number, id: string): PaperPosition | null {
  const estimate = paperEstimate(market, side, stake, now);
  if (!estimate || !id) return null;
  const { stakeCents, entryCents, observedAt } = estimate;
  return { id, marketId: market.id, venue: market.categoryLabel, title: market.title,
    side, stakeCents, entryCents, observedAt, openedAt: now };
}

export function markPaperPosition(row: PaperPosition, market: Market | undefined, now: number) {
  let bidCents = row.exit?.bidCents;
  if (bidCents === undefined) {
    if (market?.id !== row.marketId || market.categoryLabel !== row.venue || now < row.openedAt) return null;
    const quote = paperQuote(market, row.side, now);
    if (!quote || quote.observedAt < row.observedAt) return null;
    bidCents = quote.bidCents;
  }
  const valueCents = proceeds(row.stakeCents, row.entryCents, bidCents);
  return { bidCents, valueCents, netCents: valueCents - row.stakeCents };
}

export function closePaperPosition(row: PaperPosition, market: Market | undefined, now: number): PaperPosition | null {
  if (row.exit) return null;
  const mark = markPaperPosition(row, market, now);
  return mark ? { ...row, exit: { at: now, bidCents: mark.bidCents } } : null;
}

export function paperTotals(rows: PaperPosition[], markets: Market[], now: number) {
  const byId = new Map(markets.map(m => [m.id, m]));
  let openCents = 0, netCents = 0, missing = 0;
  for (const row of rows) {
    const mark = markPaperPosition(row, byId.get(row.marketId), now);
    if (!mark) { missing++; continue; }
    if (!row.exit) openCents += mark.valueCents;
    netCents += mark.netCents;
  }
  return { openCents: missing ? null : openCents, netCents: missing ? null : netCents, missing };
}

const text = (value: unknown) => typeof value === "string" && value.trim().length > 0;
const timestamp = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0 && n <= 8.64e15;
function position(value: unknown): value is PaperPosition {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<PaperPosition>;
  return text(row.id) && text(row.marketId) && text(row.venue) && text(row.title) && (row.side === "Yes" || row.side === "No")
    && timestamp(row.openedAt) && timestamp(row.observedAt) && row.observedAt <= row.openedAt
    && validPrice(row.entryCents) && typeof row.stakeCents === "number" && Number.isSafeInteger(row.stakeCents)
    && row.stakeCents >= 1 && row.stakeCents < 100_000_000
    && (row.exit === undefined || (timestamp(row.exit?.at) && row.exit.at >= row.openedAt && validPrice(row.exit.bidCents)));
}

export function readPaperBook(raw: string | null): PaperPosition[] {
  if (!raw) return [];
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(data)) return [];
  const saved = new Map<string, PaperPosition>();
  for (const row of data) if (position(row) && !saved.has(row.id)) saved.set(row.id, row);
  return Array.from(saved.values());
}
