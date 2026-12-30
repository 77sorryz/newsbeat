import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DEVELOPING_NEWS_MS, type Report } from "@rarebird/contracts";
import { companiesFor } from "@/lib/report-companies";
import { Icon } from "./icons";

const HALF_HOUR = 30 * 60_000;
const INTERVALS = 6;
export const TOPIC_WINDOW = HALF_HOUR * INTERVALS;

// Each grouped story occupies one bin, even for joint announcements or syndication.
function rankTopics(reports: Report[], topics: Map<string, string>, at: number) {
  const groups = new Map<string, { name: string; bins: number[]; count: number; last: number }>();
  let peak = 1;
  for (const report of reports) {
    const name = topics.get(report.id);
    if (!name) continue;
    const time = Date.parse(report.published_at);
    const group = groups.get(name) ?? {
      name,
      bins: Array<number>(INTERVALS).fill(0),
      count: 0,
      last: 0,
    };
    const bin = Math.min(INTERVALS - 1, Math.floor((time - (at - TOPIC_WINDOW)) / HALF_HOUR));
    group.bins[bin]!++;
    peak = Math.max(peak, group.bins[bin]!);
    group.count++;
    group.last = Math.max(time, group.last);
    groups.set(name, group);
  }
  return {
    peak,
    rows: [...groups.values()].sort(
      (a, b) => b.count - a.count || b.last - a.last || a.name.localeCompare(b.name),
    ),
  };
}

function Strip({ label, children }: { label: string; children: ReactNode }) {
  const rail = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  useLayoutEffect(() => {
    const el = rail.current!;
    function measure() {
      const left = el.scrollLeft > 1;
      const right = el.scrollWidth - el.clientWidth - el.scrollLeft > 1;
      setEdges((old) => (old.left === left && old.right === right ? old : { left, right }));
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(el.firstElementChild!);
    el.addEventListener("scroll", measure, { passive: true });
    measure();
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, []);
  return (
    <div className="board-strip" role="group" aria-label={label}>
      <div className="board-scroll" data-next={edges.right} ref={rail}>
        <div
          className="board-items"
          onKeyDown={(event) => {
            if (
              !(event.target instanceof HTMLButtonElement) ||
              event.altKey ||
              event.metaKey ||
              event.ctrlKey
            )
              return;
            const item = event.target;
            const next =
              event.key === "ArrowRight"
                ? item.nextElementSibling
                : event.key === "ArrowLeft"
                  ? item.previousElementSibling
                  : null;
            if (next instanceof HTMLButtonElement) {
              event.preventDefault();
              next.focus();
            }
          }}
        >
          {children}
        </div>
      </div>
      {(edges.left || edges.right) && (
        <div className="board-arrows">
          {(["left", "right"] as const).map((direction) => (
            <button
              type="button"
              key={direction}
              disabled={!edges[direction]}
              aria-label={(direction === "left" ? "Previous " : "More ") + label.toLowerCase()}
              onClick={() => {
                const el = rail.current!;
                el.scrollBy({ left: (direction === "left" ? -1 : 1) * el.clientWidth * 0.85 });
              }}
            >
              <Icon name={direction} size={16} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

type BoardProps = {
  reports: Report[];
  topics: Map<string, string>;
  at: number;
  selected?: string;
  topic: string;
  leadsOnly: boolean;
  onLeads: () => void;
  onTopic: (name: string) => void;
  onSelect: (id: string) => void;
};

export default function TerminalSignals({
  reports,
  topics,
  at,
  selected,
  topic,
  leadsOnly,
  onLeads,
  onTopic,
  onSelect,
}: BoardProps) {
  const signals = reports.filter(
    (r) => r.developing_news && (!topic || topics.get(r.id) === topic),
  );
  const { rows, peak } = useMemo(() => rankTopics(reports, topics, at), [reports, topics, at]);
  if (!signals.length && !rows.length && !leadsOnly) return null;
  return (
    <div className="signal-board">
      {(signals.length > 0 || leadsOnly || !!topic) && (
        <div className="board-line news-signals">
          <button
            type="button"
            className="board-label"
            onClick={onLeads}
            disabled={!signals.length && !leadsOnly}
            aria-pressed={leadsOnly}
            title="Toggle developing stories only"
            aria-label="Show only news signals"
          >
            News signals
            <span>
              {signals.length} · {DEVELOPING_NEWS_MS / 60_000} min <Icon name="filter" size={13} />
            </span>
          </button>
          {!signals.length ? (
            <span className="board-empty">No recent developments match.</span>
          ) : (
            <Strip label="News signals">
              {signals.map((r) => {
                const symbols = companiesFor(r)
                  .map((s) => s.ticker)
                  .join(" / ");
                return (
                  <button
                    className="board-signal"
                    type="button"
                    key={r.id}
                    aria-pressed={r.id === selected}
                    aria-label={[
                      symbols,
                      topics.get(r.id),
                      r.published_at.slice(11, 16) + " UTC",
                      r.title,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    title={r.title + " · " + r.source}
                    onClick={() => onSelect(r.id)}
                  >
                    <span>
                      <b>{symbols}</b>
                      <strong>{topics.get(r.id) ?? "Update"}</strong>
                      <time dateTime={r.published_at}>{r.published_at.slice(11, 16)}</time>
                    </span>
                    <span>{r.title}</span>
                  </button>
                );
              })}
            </Strip>
          )}
        </div>
      )}
      {rows.length > 0 && (
        <div className="board-line hot-topics">
          <div
            className="board-label"
            title="Distinct stories in the three hours ending at the edition timestamp"
          >
            Hot topics <span>3h · stories</span>
          </div>
          <Strip label="Hot topics">
            {rows.map(({ name, bins, count }) => (
              <button
                type="button"
                key={name}
                className="board-topic"
                aria-pressed={topic === name}
                aria-label={name + " · " + count + (count === 1 ? " story" : " stories")}
                title={name + " · stories per 30 min, oldest first: " + bins.join(" / ")}
                onClick={() => onTopic(topic === name ? "" : name)}
              >
                {name} <b>{count}</b>
                <span className="topic-bins" aria-hidden>
                  {bins.map((n, i) => (
                    <i key={i} style={{ height: n ? Math.max(3, (16 * n) / peak) : 1 }} />
                  ))}
                </span>
              </button>
            ))}
          </Strip>
        </div>
      )}
    </div>
  );
}
