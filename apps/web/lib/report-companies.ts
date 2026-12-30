import { STOCKS, type Report } from "@rarebird/contracts";

// Filtering to a different publisher changes the article, not the saved story.
export function forPublisher(report: Report, publisher: string) {
  if (!publisher || publisher === report.source) return report;
  const alternate = report.also_reported_by?.find((s) => s.source === publisher);
  if (!alternate) return report;
  return {
    ...report,
    ...alternate,
    id: report.id,
    scores: {},
    also_reported_by: [report, ...(report.also_reported_by ?? []).filter((s) => s !== alternate)],
  };
}

export const companies = new Map(STOCKS.map((stock) => [stock.beat_id, stock]));
export const companiesFor = (report: Report) =>
  report.candidates.flatMap((id) => companies.get(id) ?? []);
