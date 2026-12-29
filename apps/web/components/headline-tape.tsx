import { useState } from "react";
import type { Report } from "@rarebird/contracts";
import { companiesFor } from "@/lib/report-companies";
import { Icon } from "./icons";

// The same headlines are accessible in the table. Both visual strips share one
// CSS animation clock, so the loop needs neither a timer nor a second read.
export default function HeadlineTape({ reports }: { reports: Report[] }) {
  const items = reports.slice(0, 8);
  const [paused, setPaused] = useState(false);
  const duration = Math.max(25, items.reduce((length, r) => length + r.title.length + 26, 0) / 6);
  const action = paused ? "Resume headline ticker" : "Pause headline ticker";
  const headlines = items.map((item) => (
    <span key={item.id} className="tape-story">
      <time dateTime={item.published_at}>{item.published_at.slice(11, 16)}</time>
      <b>
        {companiesFor(item)
          .map((stock) => stock.ticker)
          .join(" / ")}
      </b>
      <span>{item.title}</span>
    </span>
  ));
  return (
    <div className="headline-tape" data-paused={paused}>
      <span className="tape-label">
        <Icon name="activity" size={16} /> Wire
      </span>
      <div className="tape-window" aria-hidden="true">
        {[0, 1].map((copy) => (
          <div className="tape-strip" key={copy} style={{ animationDuration: duration + "s" }}>
            {headlines}
          </div>
        ))}
      </div>
      <button type="button" aria-label={action} title={action} onClick={() => setPaused(!paused)}>
        <Icon name={paused ? "play" : "pause"} size={16} />
      </button>
    </div>
  );
}
