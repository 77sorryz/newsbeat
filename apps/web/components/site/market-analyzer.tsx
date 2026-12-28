"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, ArrowLeftRight, BookOpen, ChevronRight, CircleHelp, Clock3, Compass, FileText, House, ImagePlus, Link2, LockKeyhole, RefreshCw, ScanLine, Sparkles, WalletCards, Zap } from "lucide-react";
import type { OpenedPrediction } from "@rarebird/api";
import { confirmedOpening, evidenceVerdict, scanDesk, type ScanMarket } from "@/lib/scan-markets";
import { MarketPicker } from "./scan-picker";
import { requestOpening } from "@/lib/request-opening";
import { useOpeningSnapshot } from "./use-opening-snapshot";
import PaperBook from "./paper-book";
import ScanArt from "./scan-art";
import { BrandLockup } from "./brand-mark";
import "./market-analyzer.css";

const formatTime = (iso: string) => new Date(iso).toLocaleString("en-US", {
  month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC", hour12: false,
}) + " UTC";

function ScanInput({ onSearch, home }: { onSearch: (text: string) => void; home: boolean }) {
  const file = useRef<HTMLInputElement>(null);
  const control = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => () => control.current?.abort(), []);
  function cancel() {
    control.current?.abort();
    control.current = null;
    setProgress(null);
  }
  async function scan(image: File) {
    cancel();
    const controller = new AbortController();
    control.current = controller;
    setProgress(0);
    setError("");
    try {
      const { readScreenshot } = await import("@/lib/scan-ocr");
      const text = await readScreenshot(image, controller.signal, setProgress);
      if (controller.signal.aborted) return;
      if (!text) throw new Error("No text found. Crop around the market question or paste it below.");
      setQuery("");
      onSearch(text);
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error && e.name === "Error" ? e.message : "Couldn’t read this image. Try pasting the question below.");
    } finally {
      if (control.current === controller) cancel();
    }
  }
  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      if (!file.current?.parentElement?.getClientRects().length || document.querySelector("dialog[open]")) return;
      const image = event.clipboardData?.files[0];
      if (!image?.type.startsWith("image/")) return;
      event.preventDefault();
      void scan(image);
    };
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  });

  return <section className="scan-panel scan-input" aria-label="Find a market">
    <div className="scan-list-title">
      <h2>{home ? <a href="#scanner">AI analyzer <ArrowUpRight size={18}/></a> : "Find a market"}</h2>
      <details className="scan-how"><summary><CircleHelp size={15}/>How it works</summary>
        <p>Include the question, outcome and deadline. Choose the matching contract, then ask TypeSafe AI to check the reporting against its rules. Newsbeat flags gaps in the evidence.</p>
      </details>
    </div>
    <input type="file" accept="image/png,image/jpeg,image/webp" hidden ref={file} aria-label="Market screenshot"
      onChange={event => {
        const image = event.target.files?.[0];
        event.target.value = "";
        if (image) void scan(image);
      }} />
    <div className="scan-drop" data-dragging={dragging}
      onDragOver={e => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={e => { e.preventDefault(); setDragging(false); if (e.dataTransfer.files[0]) void scan(e.dataTransfer.files[0]); }}>
      <ScanArt />
      <div>
        {progress === null ? <>
          <button type="button" className="scan-primary" onClick={()=>file.current?.click()}><ImagePlus size={19}/>Upload a screenshot</button>
          <p>Drop or paste an image here</p>
          <small>PNG, JPG or WebP · Up to 10 MB</small>
        </> : <>
          <h3 role="status">Reading on your device…</h3>
          <progress aria-label="Reading screenshot" max={1} value={progress} />
          <button type="button" className="scan-cancel" onClick={cancel}>Cancel scan</button>
        </>}
      </div>
    </div>
    {error && <p className="scan-error" role="alert">{error}</p>}
    <form onSubmit={event => {event.preventDefault(); if (query.trim()) { cancel(); setError(""); onSearch(query.trim()); }}}>
      <label htmlFor="market-scan-text">Or paste a link or market question</label>
      <div className="scan-search"><Link2 size={19}/><input autoComplete="off" id="market-scan-text" maxLength={700}
        value={query} onChange={e => setQuery(e.target.value)} placeholder="Polymarket or Kalshi" />
        <button type="submit" disabled={!query.trim()} aria-label="Find market"><ArrowRight size={20}/></button>
      </div>
    </form>
    <div className="scan-under">
      <div className="scan-privacy"><LockKeyhole size={14}/>Screenshots stay on this device.</div>
      <button className="scan-link" type="button" onClick={()=> {cancel();onSearch("");}}><Compass size={17}/>Browse markets</button>
    </div>
  </section>;
}

function Analysis({ result, subject }: { result: OpenedPrediction; subject: string }) {
  const verdict = evidenceVerdict(result);
  const brief = result.astra ?? result.jev_only_brief!;
  const side = verdict === "supports" ? "Supports " + subject
    : verdict === "opposes" ? subject === "Yes" ? "Leans No" : "Against " + subject : "No clear lean";
  return <section className="scan-verdict" aria-label="AI analysis" data-side={verdict}>
    <small>TypeSafe AI · {result.synthesis === "astra" ? "Jev + Astra" : "Jev"}</small>
    <h3>{side}</h3>
    <p>{verdict === "unclear" && result.synthesis === "astra"
      ? "The rules are incomplete or the analysis doesn’t agree on a direction. Check the original contract before drawing a conclusion."
      : brief.thesis}</p>
    <strong>What to watch</strong>
    <ul>{brief.watch.map((item, i) => <li key={i}>{item}</li>)}</ul>
    <strong>What would change this view</strong>
    <p>{brief.wrong_if}</p>
    <small>Evidence at {formatTime(result.generated_at)}. This assessment describes how the news affects the case.</small>
  </section>;
}

type Read = { until: number; promise: Promise<OpenedPrediction> };
function MarketDetail({ row, onBack, reads }: { row: ScanMarket; onBack: () => void; reads: Map<string, Read> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<OpenedPrediction | null>(null);
  const evidence = row.opening?.evidence ?? [];
  const reports = evidence.map(r => r.report_id);
  async function analyze() {
    const now = Date.now();
    const subject = confirmedOpening(row, reports, now);
    if (!subject || busy) return;
    setBusy(true);
    setError("");
    const key = JSON.stringify([row.id, ...reports]);
    let read = reads.get(key);
    if (!read || read.until <= now) {
      read = { until: Date.parse(subject.expiresAt!), promise: requestOpening(row.id, reports) };
      reads.set(key, read);
    }
    try {
      const next = await read.promise;
      read.until = Math.min(read.until, Date.parse(next.candidate.expiresAt ?? ""));
      if (!(read.until > Date.now()) || next.candidate.title !== row.title || next.candidate.subject !== row.subject
        || next.evidence.length !== reports.length || !next.evidence.every((r,i) => r.report_id === reports[i])) throw new Error("opening_not_found");
      setResult(next);
    } catch (e) {
      reads.delete(key);
      const code = e instanceof Error ? e.message : "";
      setError(code === "opening_not_found" ? "The market or its sources changed. Refresh and check the match again."
        : code === "opening_daily_cap_reached" ? "Today’s AI allowance resets at 00:00 UTC. You can still review the sources below."
        : code === "opening_browser_check" ? "Reload the page to complete browser verification, then reopen the market."
        : code === "opening_rate_limited" || code === "typesafe_rate_limited" ? "AI requests are temporarily limited. Try again later."
        : code === "opening_sources_unavailable" ? "A feed is unavailable. No AI request was made. Refresh the market later."
        : "AI analysis is unavailable right now. You can still review the sources and rules.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(null), Math.max(0, Date.parse(result.candidate.expiresAt!) - Date.now()));
    return () => clearTimeout(timer);
  }, [result]);
  return <article className="scan-panel scan-detail" aria-label="Selected market">
    <div className="scan-detail-nav">
      <button onClick={onBack}><ArrowLeft size={16}/>Back to scanner</button>
      <a href={row.venueUrl} target="_blank" rel="noopener noreferrer">{row.categoryLabel} <ArrowUpRight size={15}/></a>
    </div>
    <h2>{row.title}</h2>
    <div className="scan-price">
      <strong>{row.subject} {row.value}</strong>
      <span>{row.kind === "kalshi" ? "Ask" : "Market price"} · {formatTime(row.observedAt)}</span>
    </div>
    {row.yesAsk != null && row.yesBid != null && <div className="scan-book">
      <span data-outcome="yes">Yes ask <b>{row.yesAsk}¢</b></span><span data-outcome="no">No ask <b>{+(100 - row.yesBid).toFixed(2)}¢</b></span>
    </div>}
    <details><summary>Settlement rules{row.endsAt && " · " + formatTime(row.endsAt)}</summary>
      <p>{row.rules || "Open the original market for its resolution conditions."}</p></details>
    {!!row.leads.length && <section className="scan-evidence scan-lead-context">
      <h3>X leads <small>Unverified</small></h3>
      <p>These posts mention the subject. Only publisher reports go into the AI brief.</p>
      {row.leads.map(r => <a target="_blank" rel="noopener noreferrer" key={r.report_id} href={r.url}>
        <small>{r.source.split(" · ")[0]} · {formatTime(r.published_at)}</small>
        <span>{r.title} <ArrowUpRight size={14}/></span>
      </a>)}
    </section>}
    <div className="scan-analysis" aria-live="polite">
      {result ? <Analysis result={result} subject={row.subject}/> : !row.opening || row.opening.resolution?.truncated ?
        <div className="scan-verdict"><h3>No clear lean</h3><p>{!row.rules || row.opening?.resolution?.truncated
          ? "The saved rules are incomplete. Check the original market for the exact conditions."
          : row.leads.length ? "Waiting for independent reporting. An X post alone can’t support a Yes or No call."
          : "No current report in the feed matches this market closely enough for a brief. That can change as new reporting arrives."} No AI call used.</p></div>
        : <>
          <button type="button" className="scan-primary" onClick={analyze} disabled={busy}>
            <Sparkles size={18}/>{busy ? "Checking the evidence…" : "Analyze this market"}
          </button>
          <p>Check the outcome and deadline first. Each new brief uses one daily AI request.</p>
        </>}
      {error && <p role="alert" className="scan-error">{error}</p>}
    </div>
    {!!evidence.length && <section className="scan-evidence"><h3><FileText size={18}/>Related news</h3>
      {evidence.map(r=><a target="_blank" rel="noopener noreferrer" key={r.report_id} href={r.url}>
        <small>{r.source} · {formatTime(r.published_at)}</small>
        <span>{r.title} <ArrowUpRight size={14}/></span>
      </a>)}
    </section>}
    {row.yesAsk != null && <button className="scan-paper-link" onClick={()=>document.getElementById("paper-book")?.scrollIntoView()}>Try a paper trade <ArrowRight size={16}/></button>}
  </article>;
}

type Panel = "home" | "scanner" | "picks" | "paper";
const panels = [
  ["home", "Home", House], ["scanner", "Analyzer", ScanLine], ["picks", "Picks", Zap], ["paper", "Paper", WalletCards],
] as const;

type Desk = ReturnType<typeof scanDesk>;

function XLead({ report, markets, pick }: {
  report: Desk["posts"][number]; markets: ScanMarket[]; pick: (m: ScanMarket) => void;
}) {
  const links = markets.filter(m => m.leads.some(item => item.report_id === report.report_id));
  const link = (m: ScanMarket) => <button type="button" className="scan-related" key={m.id} onClick={() => pick(m)}>
    <small><i data-venue={m.kind}/>{m.categoryLabel} · {m.subject} {m.value}<ChevronRight size={14}/></small>
    <span>{m.title}</span>
  </button>;
  return <article className="scan-pick scan-post">
    <small><b>X lead</b>{report.ticker} · Unverified</small>
    <a className="scan-post-source" href={report.url} target="_blank" rel="noopener noreferrer">
      <strong>{report.title}</strong>
      <span>{report.source.split(" · ")[0]} · {formatTime(report.published_at)} <ArrowUpRight size={13}/></span>
    </a>
    {links[0] && <span className="scan-related-label">Related by ticker · Check the rules</span>}
    {links[0] ? link(links[0]) : <span className="scan-unpaired">No matching contract in this snapshot.</span>}
    {links.length > 1 && <details><summary>{links.length - 1} more {links.length === 2 ? "market" : "markets"}</summary>
      {links.slice(1).map(link)}</details>}
  </article>;
}

function Picks({ desk, loading, all, pick, browse }: {
  desk: Desk; loading: boolean; all: boolean; pick: (m: ScanMarket) => void; browse: () => void;
}) {
  const { markets, posts, status } = desk;
  const [filter, setFilter] = useState<"All" | "Reporting" | "X leads">("All");
  const [count, setCount] = useState(24);
  // One card per report, using original publication time. A social post
  // stays visible even when there is no quote or it ranks below a wire story.
  const seen = new Set<string>();
  const linked = markets.flatMap(m => {
    const report = m.opening?.evidence.reduce((a,b) => Date.parse(a.published_at) >= Date.parse(b.published_at) ? a : b);
    if (!report || seen.has(report.report_id)) return [];
    seen.add(report.report_id);
    return [{ market: m, report, at: Date.parse(report.published_at) }];
  });
  const featured = [
    ...(filter === "X leads" ? [] : linked),
    ...(filter === "Reporting" ? [] : posts.map(post => ({ post, at: Date.parse(post.published_at) }))),
  ].sort((a,b) => b.at - a.at);
  const fallback = !linked.length && !posts.length && filter === "All";
  const limit = all ? count : 6;
  function marketCard(m: ScanMarket, report?: OpenedPrediction["evidence"][number]) {
    return <button type="button" className="scan-pick" key={m.id} onClick={() => pick(m)}>
      <small><i data-venue={m.kind}/>{m.categoryLabel}<ArrowUpRight size={16}/></small>
      <strong>{m.title}</strong>
      {report && <span className="pick-facts"><b>{report.source} · {formatTime(report.published_at)}</b>{report.title}</span>}
      <span className="scan-pick-end">
        <span>{m.subject}{m.kind === "kalshi" ? " ask" : ""} <b>{m.value}</b></span>
        <small>{new Date(m.observedAt).toISOString().slice(11,16)} UTC</small>
      </span>
    </button>;
  }
  return <section className="scan-picks">
    <div className="scan-list-title">
      <h2>{fallback ? "Markets to explore" : "News picks"}</h2>
      {all || fallback ? <button className="scan-link" onClick={browse}>Browse markets <ArrowRight size={15}/></button>
        : <a className="scan-link" href="#picks">View all <ArrowRight size={15}/></a>}
    </div>
    {(all || !!posts.length || filter !== "All") && <div className="scan-tabs scan-sources" role="group" aria-label="Filter picks by source">
      {(["All","Reporting","X leads"] as const).map(f => <button type="button" key={f} aria-pressed={filter === f}
        onClick={() => {setCount(24); setFilter(f);}}>{f}{f === "X leads" && posts.length > 0 ? " · " + posts.length : ""}</button>)}
    </div>}
    <p role="status">{loading ? "Reading markets…" : filter === "X leads"
      ? posts.length ? "Posts from the last hour. TypeSafe AI checks relevance. The claims still need independent reporting."
        : "No qualifying X posts in this snapshot. Coverage may be incomplete."
      : filter === "Reporting" && !linked.length ? "No current reports match the available markets."
      : !fallback ? "Newest stories first. Check each contract’s rules before drawing a conclusion."
      : !markets.length ? "No current quotes in this snapshot. Refresh or explore the signal feed."
      : "No recent stories match these contracts yet."}</p>
    {filter === "X leads" && !loading && <p className="scan-inbox">{status ?? "No recent Agent Reach status available."}</p>}
    <div className="scan-pick-grid">
      {!loading && (fallback ? markets.slice(0,limit).map(m => marketCard(m)) : featured.slice(0,limit).map(item =>
        "post" in item ? <XLead key={item.post.report_id} report={item.post} markets={markets} pick={pick}/>
          : marketCard(item.market, item.report)))}
    </div>
    {all && !loading && (fallback ? markets : featured).length > limit &&
      <button className="scan-browse" type="button" onClick={() => setCount(c => c+24)}>Show more</button>}
  </section>;
}

type Venue = ScanMarket["kind"];

function BrowseVenues({ markets, browse, loading }: {
  markets: ScanMarket[]; browse: (venue: Venue) => void; loading: boolean;
}) {
  return <aside className="scan-panel scan-venues">
    <h2>Explore by venue</h2>
    {(["polymarket", "kalshi"] as const).map(venue => {
      const count = markets.filter(m => m.kind === venue).length;
      return <button type="button" key={venue} className="scan-venue" onClick={() => browse(venue)} disabled={!count || loading}>
        <i data-venue={venue}/><span>{venue === "polymarket" ? "Polymarket" : "Kalshi"}</span>
        <small>{loading ? "Checking…" : count ? count.toLocaleString("en-US") + (count === 1 ? " market" : " markets") : "No quotes"}</small>
        <ChevronRight size={16}/>
      </button>;
    })}
    <div className="scan-shortcuts">
      <a href="/app/markets"><ArrowLeftRight size={20}/>Compare odds<ArrowUpRight size={16}/></a>
      <a href="#paper"><WalletCards size={21}/>Paper trading<ArrowRight size={16}/></a>
    </div>
  </aside>;
}

export default function MarketAnalyzer({ initial = "scanner" }: { initial?: Panel }) {
  const [panel,setPanel] = useState(initial);
  const [picker,setPicker] = useState<{ query: string; venue?: Venue } | null>(null);
  useEffect(() => {
    const setTab = () => {
      if (location.hash === "#analyzer-main") return;
      const current = panels.find(([key]) => location.hash === "#" + key);
      setPanel(current?.[0] ?? initial);
      setPicker(null);
      window.scrollTo(0,0);
    };
    setTab();
    window.addEventListener("hashchange",setTab);
    return () => window.removeEventListener("hashchange",setTab);
  },[initial]);
  const [revision, setRevision] = useState(0);
  const { sources, loading, failed, now, setNow, cooldown } = useOpeningSnapshot(revision, true);
  const desk = useMemo(() => scanDesk(sources?.attention ?? null, sources?.markets, now), [sources, now]);
  const { markets } = desk;
  const [picked, setPicked] = useState<string | null>(null);
  const workspace = useRef<HTMLDivElement>(null);
  const reads = useRef(new Map<string, Read>());
  const selected = markets.find(m => m.id === picked) ?? null;
  const deadline = Math.min(desk.validUntil, ...desk.posts.map(r => Date.parse(r.expires_at)), ...markets.map(m => Math.min(m.deadline, m.opening ? Date.parse(m.opening.expiresAt!) : Infinity)));
  useEffect(() => {
    if (!Number.isFinite(deadline)) return;
    const expire = () => { if (Date.now() >= deadline) setNow(Date.now()); };
    const timer = setTimeout(expire, Math.max(0, deadline - Date.now()));
    document.addEventListener("visibilitychange", expire);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", expire); };
  }, [deadline, setNow]);
  const browse = () => setPicker({ query: "" });
  function pick(row: ScanMarket) {
    setPicker(null);
    setPicked(row.id);
    location.hash = "scanner";
    requestAnimationFrame(() => { window.scrollTo(0,0); workspace.current?.focus({preventScroll:true}); });
  }
  function refresh() {
    if (cooldown) return;
    reads.current.clear();
    setRevision(value => value + 1);
  }
  const input = <ScanInput onSearch={query => setPicker({ query })} home={panel === "home"}/>;
  const paper = <PaperBook markets={markets} selected={selected}/>;
  const venues = <BrowseVenues markets={markets} loading={loading} browse={venue => setPicker({ query: "", venue })}/>;
  const latest = markets.reduce((at, row) => Math.max(at, Date.parse(row.observedAt)), 0);
  const title = panel === "home" ? "Prediction desk" : panel === "scanner" ? "Market analyzer" : panel === "picks" ? "Market picks" : "Paper trading";
  return <div className="scan-page">
    <a className="scan-skip" href="#analyzer-main">Skip to content</a>
    <header className="scan-head">
      <div className="scan-bar">
        <a href="/" className="scan-brand" aria-label="Newsbeat home"><BrandLockup/></a>
        <nav className="scan-rail" aria-label="Prediction workspace">
          {panels.map(([key, name, Icon])=><a key={key} href={"#" + key} aria-current={panel === key ? "page" : undefined}
            onClick={() => {if (key === "scanner" || key === "home") setPicked(null);}}><Icon size={20}/>{name}</a>)}
          <a href="/app"><Compass size={20}/>Signals</a>
        </nav>
        <button type="button" className="scan-refresh" title="Refresh markets" aria-label="Refresh market data"
          disabled={loading || !!cooldown} aria-busy={loading} onClick={refresh}><RefreshCw size={17}/></button>
        <a href="/app" className="scan-feed-link">Explore signals <ArrowUpRight size={16}/></a>
      </div>
    </header>
    <main id="analyzer-main" className="scan-main" tabIndex={-1} ref={workspace}>
      <div className="scan-heading">
        <h1>{title}</h1>
        {latest > 0 && !loading && <span><Clock3 size={15}/>Latest quote <time dateTime={new Date(latest).toISOString()}>{new Date(latest).toISOString().slice(11,16)} UTC</time></span>}
      </div>
      {(cooldown || failed) && <p className="scan-expired" role="status">{cooldown || "Markets are unavailable. Try refreshing in a moment."}</p>}
      {panel === "home" && <div className="scan-launch">{input}{venues}</div>}
      {(panel === "home" || panel === "picks") && <Picks desk={desk} loading={loading} all={panel === "picks"} pick={pick} browse={browse}/>}
      {panel === "scanner" && <div className="scan-stage" data-detail={!!selected}>
        {selected ? <>
          <MarketDetail key={JSON.stringify([selected.id, selected.observedAt, selected.opening?.expiresAt, selected.opening?.evidence.map(r => r.report_id)])} row={selected} reads={reads.current} onBack={() => setPicked(null)} />
          {paper}
        </> : <>
          {picked && <p className="scan-expired" role="status">This quote expired. Refresh the markets to look for a new one.</p>}
          {input}
          <aside className="scan-panel scan-guide">
            <h2>What you’ll learn</h2>
            <ol>
              <li><strong>Which market matches?</strong><p>Confirm the venue, question and deadline against current contracts.</p></li>
              <li><strong>What does the news change?</strong><p>Check related reports. Request a TypeSafe AI brief when the rules and sources are available.</p></li>
              <li><strong>What’s at stake?</strong><p>Practice a Yes or No position with virtual funds and the current bid and ask.</p></li>
            </ol>
          </aside>
        </>}
      </div>}
      {panel === "paper" && <div className="scan-practice">
        <button className="scan-primary" onClick={browse}><Compass size={18}/>Choose a market</button>{paper}
        <a className="scan-link" href="/docs"><BookOpen size={16}/>How Newsbeat works</a>
      </div>}
      {picker !== null && <MarketPicker cooldown={cooldown} initial={picker.query} venue={picker.venue} loading={loading} onPick={pick} markets={markets} onClose={()=>setPicker(null)} refresh={refresh} />}
    </main>
  </div>;
}
