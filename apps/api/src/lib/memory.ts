import { randomUUID } from "node:crypto";
import { z } from "zod";
import { FeedSchema, JudgmentSchema, QuoteSchema, ReportSchema } from "@rarebird/contracts";
export { useful } from "@rarebird/contracts";
export type { Judgment, Quote, Report } from "@rarebird/contracts";

export const RETENTION_MS = 12 * 3600_000;
export { REFRESH_MS } from "@rarebird/contracts";
export const MAX_SNAPSHOT_BYTES = 2_000_000;
export const iso = (at: number) => new Date(at).toISOString();
export const MemorySchema = z.object({
  version: z.literal(1),
  epoch: z.string(),
  sequence: z.number().int().nonnegative(),
  generated_at: z.string().datetime().nullable(),
  reports: z.array(ReportSchema).max(500),
  quotes: z.record(QuoteSchema),
  // Bind price evidence to a particular story and minute close, never just a ticker.
  price_checks: z
    .array(
      z.object({
        report_id: z.string(),
        beat_id: z.string(),
        published_at: z.string().datetime(),
        observed_at: z.string().datetime(),
        feed: QuoteSchema.shape.feed,
        baseline_at: z.string().datetime(),
        baseline_price: z.number().finite().positive(),
        peak_abs_percent: z.number().finite().nonnegative(),
      }),
    )
    .max(500)
    .optional(),
  samples: z.record(z.array(z.tuple([z.number(), z.number().finite().positive()])).max(12)),
  coverage: z.object({
    news_round: z.number().int().nonnegative().optional(),
    news_requests: z.number().int().nonnegative(),
    news_sources: z.number().int().nonnegative(),
    stock_quotes: z.number().int().nonnegative(),
    price_check: FeedSchema.shape.coverage.shape.price_check,
    scoring: z.enum(["ready", "partial", "disabled", "unavailable"]),
    notes: z.array(z.string()).max(12),
    reports_truncated: z.boolean(),
  }),
});
export type Memory = z.infer<typeof MemorySchema>;
export const emptyMemory = (): Memory => ({
  version: 1,
  epoch: randomUUID(),
  sequence: 0,
  generated_at: null,
  reports: [],
  quotes: {},
  samples: {},
  coverage: {
    news_requests: 0,
    news_sources: 0,
    stock_quotes: 0,
    scoring: "unavailable",
    notes: ["No collection has been published."],
    reports_truncated: false,
  },
});
export function pruneMemory(input: Memory, now: number): Memory {
  const timely = (value: string) =>
    Date.parse(value) <= now && Date.parse(value) > now - RETENTION_MS;
  return {
    ...input,
    coverage: {
      ...input.coverage,
      price_check:
        input.coverage.price_check && timely(input.coverage.price_check.checked_at)
          ? input.coverage.price_check
          : undefined,
    },
    reports: input.reports
      .filter((r) => timely(r.published_at) && timely(r.first_seen_at))
      .map((r) => ({
        ...r,
        ...(r.also_reported_by && {
          also_reported_by: r.also_reported_by.filter(
            (s) => timely(s.published_at) && timely(s.first_seen_at),
          ),
        }),
        scores: Object.fromEntries(Object.entries(r.scores).filter(([, j]) => timely(j.scored_at))),
      })),
    ...(input.price_checks && {
      price_checks: input.price_checks.filter(
        (c) => timely(c.baseline_at) && timely(c.observed_at),
      ),
    }),
    quotes: Object.fromEntries(
      Object.entries(input.quotes).filter(
        ([, q]) => timely(q.collected_at) && timely(q.observed_at),
      ),
    ),
    samples: Object.fromEntries(
      Object.entries(input.samples).map(([id, rows]) => [
        id,
        rows.filter(([at]) => at <= now && at > now - RETENTION_MS).slice(-12),
      ]),
    ),
  };
}
export function fitMemory(input: Memory, now: number): Memory {
  const memory = pruneMemory(structuredClone(input), now);
  while (Buffer.byteLength(JSON.stringify(memory)) > MAX_SNAPSHOT_BYTES) {
    if (!memory.reports.length) throw new Error("snapshot_too_large");
    memory.reports.pop();
    memory.coverage.reports_truncated = true;
  }
  return MemorySchema.parse(memory);
}
