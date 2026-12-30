import { test, expect } from "@playwright/test";
import { newsTopic } from "../lib/news-topic";

test("a headline belongs to a single specific business topic", () => {
  const cases = [
    ["Abbott reports third quarter results and nutrition separation plan", "Earnings"],
    ["Q2 results, raised outlook and Zimmermann acquisition", "Guidance"],
    ["Pfizer declares 43-cent dividend", "Dividends"],
    ["NRG unveils Texas power project for AI demand", "AI"],
    ["Albemarle considers overseas asset sales", "M&A"],
    ["Intel may acquire chip startup", "M&A"],
    ["Ford recalls trucks after a safety review", "Recalls"],
    ["Google AI code breach prompts review", "Cyber"],
    ["Federal regulators expand investigation into Tesla", "Regulation"],
    ["ABBOTT · Form 8-K · 7.01 Regulation FD disclosure", "Filings"],
    ["ABBOTT · Form 8-K · 2.02 Operating results and financial condition", "Earnings"],
    ["Director sells 5,100 shares · SEC filing", "Insider"],
  ];
  for (const [title, topic] of cases) expect(newsTopic(title), title).toBe(topic);
});

test("noise and ambiguous words do not create topics", () => {
  for (const title of [
    "Apple shares fall on heavy volume",
    "Deadline alert: law firm reminds investors of class action lawsuit",
    "How to find stocks to buy after earnings",
    "Guidance for employers and workers",
    "Microsoft CEO warns of a bleak forecast",
    "Retailer offers holiday price cuts",
    "US company to acquire equipment for operations",
    "Highest dividend yield in the sector",
    "Music star announces takeover on radio",
  ])
    expect(newsTopic(title), title).toBeNull();
});
