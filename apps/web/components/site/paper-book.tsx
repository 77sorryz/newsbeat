"use client";

import { Plus, Trash2, WalletCards } from "lucide-react";
import { useEffect, useState } from "react";
import type { ScanMarket } from "@/lib/scan-markets";
import {
  PAPER_BOOK_KEY, closePaperPosition, markPaperPosition, openPaperPosition, paperEstimate, paperQuote,
  paperTotals, readPaperBook, type PaperPosition, type PaperSide,
} from "@/lib/paper-book";
import "./paper-book.css";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const money = (cents: number | null) => cents === null ? "—" : usd.format(cents / 100);
const signed = (cents: number | null) => (cents && cents > 0 ? "+" : "") + money(cents);
const date = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function PaperTicket({ market, now, onOpen }: {
  market: ScanMarket; now: number; onOpen: (side: PaperSide, stake: string) => void;
}) {
  const [side, setSide] = useState<PaperSide>("Yes");
  const [stake, setStake] = useState("25");
  if (!paperQuote(market, side, now)) {
    return <p className="rb-paper-hint">Practice trades need a fresh Yes bid and ask on a binary market.</p>;
  }
  const estimate = paperEstimate(market, side, stake, now);
  return <form className="rb-paper-ticket" onSubmit={event => {
    event.preventDefault();
    if (estimate) onOpen(side, stake);
  }}>
    <p className="rb-paper-market"><span>{market.categoryLabel}</span>{market.title}</p>
    <div className="rb-paper-controls">
      <div role="group" aria-label="Choose an outcome" className="rb-paper-sides">
        {(["Yes", "No"] as const).map(choice =>
          <button type="button" key={choice} aria-pressed={side === choice} onClick={() => setSide(choice)}>
            {choice} <span>{paperQuote(market, choice, now)?.askCents}¢</span>
          </button>)}
      </div>
      <label className="rb-paper-stake">
        Virtual stake <span aria-hidden="true">$</span>
        <input aria-label="Virtual stake in dollars" inputMode="decimal" autoComplete="off" maxLength={9}
          value={stake} onChange={event => setStake(event.target.value)} aria-invalid={!estimate} />
      </label>
      <div className="rb-paper-shortcuts" role="group" aria-label="Preset virtual stake">
        {["10","25","50","100"].map(value =>
          <button key={value} type="button" aria-pressed={stake === value} onClick={() => setStake(value)}>${value}</button>
        )}
      </div>
      <div className="rb-paper-estimate" role="status" aria-atomic="true">
        {estimate ? <>
          <span>If correct <b data-gain="1">{signed(estimate.winCents)}</b></span>
          <span>If incorrect <b data-gain="-1">{signed(estimate.lossCents)}</b></span>
        </> : <span>Enter $0.01 to $999,999.99 with up to two decimals.</span>}
      </div>
      <button className="rb-paper-open" type="submit" disabled={!estimate}><Plus size={16} aria-hidden="true" /> Open position</button>
    </div>
    <small>Practice trades enter at the ask and exit at the bid. Estimates assume fractional shares and exclude fees and slippage.</small>
  </form>;
}

export default function PaperBook({ markets, selected }: { markets: ScanMarket[]; selected: ScanMarket | null }) {
  const [positions, setPositions] = useState<PaperPosition[]>([]);
  const [now, setNow] = useState(Date.now);
  const [persistent, setPersistent] = useState(true);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!persistent) return;
    function sync(event?: StorageEvent) {
      if (event?.key != null && event.key !== PAPER_BOOK_KEY) return;
      try { setPositions(readPaperBook(window.localStorage.getItem(PAPER_BOOK_KEY))); }
      catch { setPersistent(false); }
      setConfirmClear(false);
    }
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [persistent]);

  // Expire the displayed calculation even if the feed stops refreshing.
  useEffect(() => {
    let timer: number | undefined;
    function refresh() {
      window.clearTimeout(timer);
      const time = Date.now();
      setNow(time);
      let next = Infinity;
      for (const m of markets) if (m.deadline > time) next = Math.min(next, m.deadline);
      if (Number.isFinite(next)) timer = window.setTimeout(refresh, next - time + 1);
    }
    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => { window.clearTimeout(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [markets]);

  function update(change: (rows: PaperPosition[]) => PaperPosition[]) {
    let rows = positions, save = persistent;
    if (save) {
      try { rows = readPaperBook(window.localStorage.getItem(PAPER_BOOK_KEY)); }
      catch { save = false; }
    }
    const next = change(rows);
    if (save) {
      try {
        if (next.length) window.localStorage.setItem(PAPER_BOOK_KEY, JSON.stringify(next));
        else window.localStorage.removeItem(PAPER_BOOK_KEY);
      } catch { save = false; }
    }
    setPersistent(save);
    setPositions(next);
    setConfirmClear(false);
  }

  const byId = new Map(markets.map(market => [market.id, market]));
  const current = selected ? byId.get(selected.id) : undefined;
  const totals = paperTotals(positions, markets, now);
  function open(side: PaperSide, stake: string) {
    if (!current) return;
    const time = Date.now();
    setNow(time);
    const id = window.crypto.randomUUID?.() ?? time + "-" + Math.random();
    const row = openPaperPosition(current, side, stake, time, id);
    if (row) update(rows => [row, ...rows]);
  }
  function exit(id: string) {
    const time = Date.now();
    setNow(time);
    update(rows => rows.map(row => row.id === id
      ? closePaperPosition(row, byId.get(row.marketId), time) ?? row : row));
  }

  return <section className="rb-paper" id="paper-book" aria-label="Paper trading">
    <div className="rb-paper-head">
      <h2><WalletCards size={20} aria-hidden="true" /> Paper trading</h2>
      <small>{persistent ? "Virtual funds · Saved in this browser" : "Browser storage unavailable · This tab only"}</small>
    </div>
    {current
      ? <PaperTicket key={current.id} market={current} now={now} onOpen={open} />
      : <p className="rb-paper-hint">{selected
        ? "This market has no current quote. Select another market to practice."
        : "Select a market to try a virtual trade."}</p>}
    {!positions.length ? <small className="rb-paper-empty">No practice positions yet.</small> : <>
      <div className="rb-paper-summary">
        <h3>Positions ({positions.length})</h3>
        <span>Open value <b>{money(totals.openCents)}</b></span>
        <span>Net P&amp;L <b data-gain={Math.sign(totals.netCents ?? 0)}>{signed(totals.netCents)}</b></span>
        {confirmClear ? <div>
          <button type="button" onClick={() => setConfirmClear(false)}>Cancel</button>
          <button type="button" onClick={() => update(() => [])}>Confirm clear</button>
        </div> : <button type="button" onClick={() => setConfirmClear(true)}>Clear all</button>}
      </div>
      {totals.missing > 0 && <small>Totals need a fresh bid for every open position. No automatic settlement.</small>}
      <ul className="rb-paper-history">
        {positions.map(row => {
          const mark = markPaperPosition(row, byId.get(row.marketId), now);
          const time = row.exit?.at ?? row.openedAt;
          return <li key={row.id}>
            <div className="rb-paper-detail">
              <p>{row.title}</p>
              <small>{row.venue} · {row.side} · {money(row.stakeCents)} at {row.entryCents}¢ · {row.exit ? "Closed" : "Opened"}{" "}
                <time dateTime={new Date(time).toISOString()}>{date.format(time)}</time></small>
            </div>
            {mark ? <>
              <div className="rb-paper-value"><b data-gain={Math.sign(mark.netCents)}>{signed(mark.netCents)}</b>
                <small>{row.exit ? "Proceeds" : "Value"} {money(mark.valueCents)}</small></div>
              {row.exit ? <small>Exited at {mark.bidCents}¢</small>
                : <button type="button" className="rb-paper-exit" onClick={() => exit(row.id)}>Exit at {mark.bidCents}¢</button>}
            </> : <small>No fresh bid</small>}
            <button type="button" className="rb-paper-remove" aria-label={"Remove " + row.side + " position on " + row.title}
              onClick={() => update(rows => rows.filter(item => item.id !== row.id))}>
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </li>;
        })}
      </ul>
    </>}
  </section>;
}
