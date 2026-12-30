// A topic describes the headline, not a confirmed event or a price signal.
// First match wins so a story contributes to at most one topic on the wire.
const topics: readonly [string, RegExp][] = [
  ["Recalls", /\b(?:recalls?|recalled|recalling)\b/i],
  [
    "Cyber",
    /\b(?:(?:data|security|code) breach|cyber[- ]?attacks?|ransomware|hack(?:ed|ers?|s)?|intrusion|breach expos\w*)\b/i,
  ],
  [
    "Guidance",
    /\b(?:rais\w*|cuts?|lower\w*|boost\w*|lift\w*|updat\w*|revis\w*|withdraw\w*|slash\w*|reaffirm\w*|upgrad\w*|suspend\w*|trim\w*)\b.{0,30}\b(?:guidance|outlook|forecast)\b|\bguidance (?:raise|cut|update|withdrawal)\b/i,
  ],
  [
    "Buybacks",
    /\b(?:buy[- ]?backs?|(?:stock|share) repurchases?|buy back (?:its )?(?:own )?(?:stock|shares))\b/i,
  ],
  [
    "Dividends",
    /\b(?:dividend (?:announcement|hike|cut|increase|on the way)|(?:declares?|raises?|cuts?|suspends?|boosts?|special|cash|higher) .{0,30}dividend)\b/i,
  ],
  [
    "M&A",
    /\b(?:mergers?|acquisitions?|acquires|to acquire|acquiring|asset sales?|spin[- ]?offs?|takeover (?:bid|target|offer)|acquire .{0,30}(?:startup|rival))\b(?! .{0,28}\b(?:chips|supplies|equipment|rumors?)\b)/i,
  ],
  [
    "Earnings",
    /\b(?:earnings|EPS|(?:quarter(?:ly)?|q[1-4]|full[- ]year|annual|operating)(?: fiscal)?(?: 20\d{2})?(?: financial)? results|(?:reports?|releases?|posts?) .{0,20}(?:profit|loss|revenue|results))\b/i,
  ],
  [
    "Regulation",
    /\b(?:FDA|FTC|DOJ|regulators?|antitrust|regulatory (?:approval|review|probe)|SEC (?:investigates|probes|charges))\b/i,
  ],
  [
    "Legal",
    /\b(?:settles?|settlement|sues|sued|lawsuits?|verdict|litigation|court (?:ruling|win)|patent dispute|files suit)\b/i,
  ],
  [
    "Job cuts",
    /\b(?:layoffs?|lay off|job cuts?|(?:cuts?|slashes|eliminates?) .{0,18}jobs|reduces? .{0,18}workforce)\b/i,
  ],
  [
    "Leadership",
    /\b(?:appoints?|resigns?|steps? down|names? .{0,40}(?:CEO|CFO|president|chief))\b/i,
  ],
  [
    "Insider",
    /\b(?:CEO|CFO|officer|director|insider)\b.{0,45}\b(?:buys|sells|bought|sold|to sell)\b.{0,30}\bshares?\b/i,
  ],
  ["Filings", /\b(?:SEC filing|Form (?:8-K|10-[KQ]|6-K|144))\b/i],
  [
    "Financing",
    /\b(?:(?:share|stock|debt|public) offering|files for bankruptcy|IPO|refinanc\w+)\b/i,
  ],
  [
    "Contracts",
    /\b(?:(?:wins?|secures?|signs?|inks?|cancels?|ends?|terminates?) .{0,40}(?:contract|agreement|deal|partnership)|(?:supply|license|licensing) agreement)\b/i,
  ],
  [
    "Operations",
    /\b(?:shutdown|outage|(?:opens?|closes?|halts?|suspends?|shuts? down) .{0,35}(?:stores?|plants?|operations|production|factory|facilities))\b/i,
  ],
  ["AI", /\b(?:AI|artificial intelligence)\b/i],
  [
    "Launches",
    /\b(?:launches|launched|unveils|rolls out)\b(?! .{0,25}\b(?:investigation|probe|review)\b)/i,
  ],
];

export function newsTopic(title: string): string | null {
  if (
    /^(?:opinion|reminder)\b|\b(?:deadline alert|lead plaintiff|lawsuit investigation|reminds investors|investor alert|stocks? to buy)\b/i.test(
      title,
    )
  )
    return null;
  return topics.find(([, pattern]) => pattern.test(title))?.[0] ?? null;
}
