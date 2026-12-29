import { STOCKS, type Report } from "@rarebird/contracts";

export const companies = new Map(STOCKS.map((stock) => [stock.beat_id, stock]));
export const companiesFor = (report: Report) =>
  report.candidates.flatMap((id) => companies.get(id) ?? []);
