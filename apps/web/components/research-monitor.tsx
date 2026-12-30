import type { Report } from "@rarebird/contracts";
import { companies, forPublisher } from "@/lib/report-companies";

const HOUR = 3600000;
const clock = (at: number) => new Date(at).toISOString().slice(11, 16);

function groups(reports: Report[], keys: (report: Report) => string[]) {
  const rows = new Map<string, Report[]>();
  for (const report of reports) {
    for (const key of keys(report)) {
      const row = rows.get(key);
      if (row) row.push(report);
      else rows.set(key, [report]);
    }
  }
  return Array.from(rows, ([name, stories]) => ({
    name,
    stories,
    latest: Math.max(...stories.map((r) => Date.parse(r.published_at))),
  })).sort(
    (a, b) =>
      b.stories.length - a.stories.length || b.latest - a.latest || a.name.localeCompare(b.name),
  );
}

export function CompanyMonitor({
  reports,
  at,
  stock,
  choose,
}: {
  reports: Report[];
  at: number;
  stock: string | null;
  choose: (ticker: string | null) => void;
}) {
  // Each column covers one full hour ending at the edition's timestamp.
  const start = at - 12 * HOUR;
  const intervals = Array.from(
    { length: 12 },
    (_, i) => clock(start + i * HOUR) + "–" + clock(start + (i + 1) * HOUR) + " UTC",
  );
  const rows = groups(reports, (r) => r.candidates);
  return (
    <section className="term-panel hourly-monitor" aria-labelledby="monitor-title">
      <div className="term-bar">
        <span className="pane-id" aria-hidden>
          03
        </span>
        <h2 id="monitor-title" tabIndex={-1}>
          Company monitor
        </h2>
        <span className="terminal-hint">Reports by hour</span>
      </div>
      <div className="monitor-scroll">
        <table aria-labelledby="monitor-title">
          <thead>
            <tr>
              <th className="monitor-symbol" scope="col">
                Ticker
              </th>
              <th className="monitor-name" scope="col">
                Company
              </th>
              <th className="monitor-total" scope="col">
                Total
              </th>
              <th className="monitor-latest" scope="col">
                Last UTC
              </th>
              {intervals.map((title, i) => (
                <th key={title} scope="col" title={title} aria-label={title}>
                  {i - 12}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ name, stories, latest }) => {
              const company = companies.get(name);
              if (!company) return null;
              const bins = Array<number>(12).fill(0);
              for (const r of stories) {
                const t = Date.parse(r.published_at);
                if (t >= start && t <= at) bins[Math.min(11, Math.floor((t - start) / HOUR))]!++;
              }
              return (
                <tr key={name}>
                  <th scope="row">
                    <button
                      onClick={() => choose(stock === company.ticker ? null : company.ticker)}
                      aria-label={"Research " + company.ticker}
                      aria-pressed={stock === company.ticker}
                      title={company.label}
                    >
                      {company.ticker}
                    </button>
                  </th>
                  <td className="monitor-name">{company.label}</td>
                  <td className="monitor-total">{stories.length}</td>
                  <td className="monitor-latest">{clock(latest)}</td>
                  {bins.map((count, i) => (
                    <td
                      key={i}
                      title={company.ticker + " · " + intervals[i] + " · " + count}
                      className={count > 1 ? "busy" : count ? "printed" : "quiet"}
                    >
                      {count || "·"}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// Count a story once per publisher, using that publisher's own timestamp.
// These are temporary views for the reporting table and activity monitors.
// Scores stay attached to their original report in the feed and signal pane.
export function groupPublishers(reports: Report[]) {
  const editions = reports.flatMap((report) => {
    if (!report.also_reported_by?.length) return [report];
    const views = [
      report,
      ...report.also_reported_by.map((copy) => forPublisher(report, copy.source)),
    ];
    return views;
  });
  return groups(editions, (r) => [r.source]);
}

export function PublisherMonitor({
  rows,
  source,
  onChange,
}: {
  rows: ReturnType<typeof groupPublishers>;
  source: string;
  onChange: (s: string) => void;
}) {
  return (
    <section className="term-panel publisher-monitor" aria-labelledby="publishers-title">
      <div className="term-bar">
        <span className="pane-id" aria-hidden>
          04
        </span>
        <h2 id="publishers-title" tabIndex={-1}>
          Publishers
        </h2>
        <button className="all-publishers" aria-pressed={!source} onClick={() => onChange("")}>
          All sources
        </button>
      </div>
      <div className="publisher-line monitor-labels" aria-hidden>
        <span>Filter by publisher</span>
        <span>Reports</span>
        <span>Last UTC</span>
      </div>
      <div className="monitor-scroll">
        {rows.map(({ name, stories, latest }) => (
          <button
            key={name}
            className="publisher-line"
            aria-label={"Filter by " + name}
            aria-pressed={name === source}
            onClick={() => onChange(name === source ? "" : name)}
          >
            <span>{name}</span>
            <span>{stories.length}</span>
            <span>{clock(latest)}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
