import { useState } from "react";
import type { Report } from "@rarebird/contracts";
import { companiesFor } from "@/lib/report-companies";
import { Icon } from "./icons";

interface TapeProps {
  reports: Report[];
  count?: number;
  latestOnly?: boolean;
  toggleLatest?: () => void;
  onSelect?: (id: string) => void;
}

// The wire has the same controls for keyboard and screen reader users.
// Both visual strips share a CSS clock. No ticker timers or extra requests.
export default function HeadlineTape({
  reports,
  count = 0,
  latestOnly,
  toggleLatest,
  onSelect,
}: TapeProps) {
  const items = reports.slice(0, 8);
  const [paused, setPaused] = useState(false);
  const duration = Math.max(25, items.reduce((length, r) => length + r.title.length + 26, 0) / 6);
  const action = paused ? "Resume headline ticker" : "Pause headline ticker";
  const headlines = items.map((item) => (
    <a
      key={item.id}
      className="tape-story"
      href={item.url}
      target="_blank"
      rel="noreferrer"
      tabIndex={-1}
      title={item.title + " · " + item.source}
      onClick={(event) => {
        if (!onSelect || event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) return;
        event.preventDefault();
        onSelect(item.id);
      }}
    >
      <time dateTime={item.published_at}>{item.published_at.slice(11, 16)}</time>
      <b>
        {companiesFor(item)
          .map((stock) => stock.ticker)
          .join(" / ")}
      </b>
      <span>{item.title}</span>
    </a>
  ));
  return (
    <div className="headline-tape" data-paused={paused}>
      {count > 0 ? (
        <button
          type="button"
          className="tape-label arrivals"
          aria-pressed={latestOnly}
          onClick={toggleLatest}
          title="Filter to stories first seen in the latest edition"
        >
          {count} new
        </button>
      ) : (
        <span className="tape-label">
          <Icon name="activity" size={16} /> Wire
        </span>
      )}
      <div className="tape-window" aria-hidden="true">
        {[0, 1].map((copy) => (
          <div className="tape-strip" key={copy} style={{ animationDuration: duration + "s" }}>
            {headlines}
          </div>
        ))}
      </div>
      <button
        type="button"
        className="tape-motion"
        aria-label={action}
        title={action}
        onClick={() => setPaused(!paused)}
      >
        <Icon name={paused ? "play" : "pause"} size={16} />
      </button>
    </div>
  );
}
