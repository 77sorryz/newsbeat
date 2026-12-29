"use client";
import { useState } from "react";
import type { Report } from "@rarebird/contracts";
import styles from "./terminal-activity.module.css";

const HOUR = 3600000;
const clock = (ms: number) => new Date(ms).toISOString().slice(11, 16);

export default function Activity({
  reports,
  at,
  pane = "04",
}: {
  reports: Report[];
  at: number;
  pane?: string;
}) {
  const [hours, setHours] = useState(() =>
    reports.every((r) => at - Date.parse(r.published_at) <= 3 * HOUR) ? 3 : 12,
  );
  const [cursor, setCursor] = useState<number | null>(null);
  const count = hours === 3 ? 18 : 24;
  const start = at - hours * HOUR;
  const width = at - start;
  const step = width / count;
  const bins = Array<number>(count).fill(0);
  const times = reports
    .map((r) => Date.parse(r.published_at))
    .filter((t) => t >= start && t <= at)
    .sort((a, b) => a - b);
  for (const time of times) bins[Math.min(count - 1, Math.floor((time - start) / step))]!++;
  const peak = Math.max(1, ...bins);
  const total = times.length;
  const max = Math.max(2, total);
  const mid = Math.round(max / 2);
  const y = (n: number) => 100 - (96 * n) / max;

  // Horizontal steps are real intervals between publications, never interpolated prices.
  const path =
    "M0 100" +
    times.map((t, i) => " H" + ((t - start) / width) * 600 + " V" + y(i + 1)).join("") +
    " H600";
  const active = cursor !== null ? Math.min(count - 1, Math.floor(cursor * count)) : null;

  return (
    <section className="term-panel news-activity" aria-label="News volume">
      <div className="term-bar">
        <span className="pane-id" aria-hidden>
          {pane}
        </span>
        <h2>News activity</h2>
        <div className="ranges" role="group" aria-label="Activity window">
          {[3, 12].map((h) => (
            <button
              type="button"
              key={h}
              aria-pressed={hours === h}
              onClick={() => {
                setHours(h);
                setCursor(null);
              }}
            >
              {h}h
            </button>
          ))}
        </div>
      </div>
      <div className="chart-body">
        <div className="plot-readout">
          <b>
            {total} {total === 1 ? "story" : "stories"} in {hours} hours
          </b>
          <span>
            {active === null
              ? "UTC"
              : clock(start + active * step) +
                "–" +
                clock(start + (active + 1) * step) +
                " · " +
                bins[active]}
          </span>
        </div>
        <div
          key={`${at}:${hours}`}
          className={`chart-plot ${styles.plot}`}
          role="img"
          aria-label={
            "Cumulative reports and volume per " +
            step / 60000 +
            " minutes. " +
            bins.join(", ") +
            " reports by interval, UTC."
          }
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            setCursor(Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)));
          }}
          onPointerLeave={() => setCursor(null)}
        >
          <div className="chart-line">
            {[0, mid, max].map((n) => (
              <span key={n} className="axis-value" style={{ top: y(n) + "%" }}>
                {n}
              </span>
            ))}
            <svg aria-hidden="true" viewBox="0 0 600 100" preserveAspectRatio="none">
              {[0, mid, max].map((n) => (
                <path
                  key={n}
                  d={"M0 " + y(n) + "H600"}
                  stroke="var(--line)"
                  strokeDasharray="3 4"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              <path
                className={total > 0 ? styles.trace : undefined}
                d={path}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {total > 0 && (
              <i className={`last-point ${styles.point}`} style={{ top: y(total) + "%" }} />
            )}
          </div>
          <div className="histogram">
            {bins.map((n, i) => (
              <div
                key={i}
                className={n > 0 ? styles.bar : undefined}
                style={{
                  height: (100 * n) / peak + "%",
                  animationDelay: n > 0 ? `calc(var(--sweep) * ${i / count})` : undefined,
                }}
                data-active={active === i}
              />
            ))}
          </div>
          {active !== null && (
            <i className="crosshair" style={{ left: ((active + 0.5) * 100) / count + "%" }} />
          )}
        </div>
        <div className="time-axis">
          {[0, 1, 2, 3].map((i) => (
            <span key={i}>{clock(start + (i * width) / 3)}</span>
          ))}
        </div>
        <div className="plot-key">
          <span>Cumulative</span>
          <span>Reports / {step / 60000} min</span>
        </div>
      </div>
    </section>
  );
}
