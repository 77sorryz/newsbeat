"use client";

import { ArrowRight, ChevronRight, RefreshCw, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { browseMarkets, marketTopic, scanMatches } from "@/lib/scan-match";
import type { ScanMarket } from "@/lib/scan-markets";

export function MarketPicker({ markets, initial, venue, loading, cooldown, onPick, onClose, refresh }: {
  markets: ScanMarket[]; initial: string; venue?: ScanMarket["kind"]; loading: boolean; cooldown: string;
  onPick: (market: ScanMarket) => void; onClose: () => void; refresh: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [scan, setScan] = useState(initial);
  const [topic, setTopic] = useState("All");
  const [count, setCount] = useState(12);
  const [source, setSource] = useState(venue);
  const candidates = useMemo(() => source ? markets.filter(m => m.kind === source) : markets, [markets, source]);
  const categories = useMemo(() => ["All", ...new Set(candidates.map(marketTopic))], [candidates]);
  const matches = useMemo(() => scan ? scanMatches(candidates, scan) : browseMarkets(candidates, query, topic), [candidates, query, topic, scan]);
  useEffect(() => {
    const node = box.current!;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    node.showModal();
    return () => { node.close(); document.body.style.overflow = previous; };
  }, []);
  const clear = () => { setSource(undefined); setScan(""); setTopic("All"); setQuery(""); setCount(12); };
  return <dialog ref={box} className="scan-picker" aria-labelledby="picker-heading" onCancel={onClose}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="scan-picker-body">
      <div className="scan-list-title">
        <h2 id="picker-heading">{scan ? "Choose a match" : "Browse markets"}</h2>
        <button type="button" aria-label="Refresh markets" disabled={loading || !!cooldown} onClick={refresh}><RefreshCw size={17}/></button>
        <button type="button" aria-label="Close market picker" onClick={onClose}><X size={20}/></button>
      </div>
      <label className="scan-search"><Search size={18}/><input type="search" aria-label="Search all markets" value={query} autoComplete="off" maxLength={700}
        placeholder="Search a question, team, ticker or link" onChange={event => { setScan(""); setQuery(event.target.value); setCount(12); }}/></label>
      {source && <button className="scan-scope" type="button" onClick={()=>{setSource(undefined);setCount(12);}}><i data-venue={source}/>{source === "kalshi" ? "Kalshi" : "Polymarket"} only<X size={15}/></button>}
      {!scan && <div className="scan-tabs" role="group" aria-label="Market category">{categories.map(t=><button type="button" key={t} aria-pressed={t === topic}
        onClick={() => {setCount(12); setTopic(t);}}>{t}</button>)}</div>}
      <div className="scan-picker-rows" key={scan + query + topic}>
        <p role="status">{loading ? "Reading markets…" : !markets.length ? cooldown || "No current markets available. Try refreshing in a moment."
          : !matches.length ? "No match in the current feed. Try a shorter phrase or crop around the question."
          : scan ? "Check the venue, question and deadline before choosing." : ""}</p>
        {!loading && matches.slice(0, count).map(m => <button type="button" className="scan-row" key={m.id} onClick={() => onPick(m)}>
          <span>
            <small><i data-venue={m.kind}/>{m.categoryLabel} {m.opening ? <b>· Related news</b> : m.leads.length > 0 && <b>· X lead</b>}</small>
            <strong>{m.title}</strong>
            {m.endsAt && <small>{new Date(m.endsAt).toLocaleString("en-US", {month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit",timeZone:"UTC"})} UTC</small>}
          </span>
          <span className="scan-quote"><b>{m.value}</b><small>{m.subject}{m.kind === "kalshi" ? " ask" : ""}</small></span>
          <ChevronRight size={16} aria-hidden="true"/>
        </button>)}
        {!loading && matches.length > count && <button className="scan-browse" onClick={() => setCount(c=>c+12)}>Show more markets</button>}
        {!loading && (!!scan || !matches.length) && <button className="scan-browse" onClick={clear}>Browse all markets <ArrowRight size={14}/></button>}
      </div>
    </div>
  </dialog>;
}
