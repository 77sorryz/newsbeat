/** Bounded RSS and Atom parsing, preserved from the original collector. */
export interface FeedItem {
  title: string;
  url: string;
  published_at: string | null;
  provider_uri: string;
  publisher: string;
  /** Only publisher-supplied inline RSS/Atom excerpt fields; never a headline fallback. */
  excerpt: string;
}

// A 200 response may be an HTML interstitial. A genuine feed with zero new
// items is still a successful read. Only inspect the root, never item markup.
export function assertFeedXml(xml: string): void {
  let root = xml.slice(0, 8192).trimStart();
  while (root) {
    const end = root.startsWith("<?")
      ? "?>"
      : root.startsWith("<!--")
        ? "-->"
        : root.startsWith("<!DOCTYPE")
          ? ">"
          : null;
    if (!end) break;
    const pos = root.indexOf(end);
    if (pos < 0) throw new Error("invalid_feed");
    root = root.slice(pos + end.length).trimStart();
  }
  if (!/^<(?:rss|feed|rdf:RDF)(?:\s|\/?>)/i.test(root)) throw new Error("invalid_feed");
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  rsquo: "’",
  lsquo: "‘",
  ldquo: "“",
  rdquo: "”",
  hellip: "…",
  middot: "·",
  bull: "•",
};

/** Feed text is publisher copy: decode the entities we emit back to, never execute markup. */
export function decodeText(value: string): string {
  return (
    value
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      // Strip real markup before decoding, so a literal "&lt;tag&gt;" survives as text.
      .replace(/<[^>]*>/g, " ")
      .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => numericEntity(hex, 16))
      .replace(/&#(\d+);/g, (_, dec: string) => numericEntity(dec, 10))
      .replace(/&([a-z]+);/gi, (whole, name: string) => ENTITIES[name.toLowerCase()] ?? whole)
      .replace(/\s+/g, " ")
      .trim()
  );
}

function numericEntity(value: string, radix: number): string {
  const code = Number.parseInt(value, radix);
  return Number.isFinite(code) &&
    code > 0 &&
    code <= 0x10ffff &&
    !(code >= 0xd800 && code <= 0xdfff)
    ? String.fromCodePoint(code)
    : "\uFFFD";
}

/** Bounded HTML-to-text for excerpts, including entity-encoded HTML in RSS descriptions. */
export function feedExcerpt(value: string, title: string): string {
  let text = value.slice(0, 65_536).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  // Decode a bounded number of layers before stripping active elements and all markup.
  for (let pass = 0; pass < 3; pass++) {
    text = text
      .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => numericEntity(code, 16))
      .replace(/&#(\d+);/g, (_, code: string) => numericEntity(code, 10))
      .replace(/&([a-z]+);/gi, (whole, name: string) => ENTITIES[name.toLowerCase()] ?? whole);
  }
  text = text
    .replace(/<!--[\s\S]*?(?:-->|$)/g, " ")
    .replace(/<(script|style|iframe|object|template)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, " ")
    .replace(/<[^>]*(?:>|$)/g, " ")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const plain = text.slice(0, 320).replace(/[\uD800-\uDBFF]$/u, "");
  const comparable = (copy: string) =>
    copy
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "");
  const key = comparable(plain);
  return key && key !== comparable(title) && key !== comparable(title.slice(0, 320)) ? plain : "";
}

const rawTag = (block: string, name: string): string | null =>
  new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, "i").exec(block)?.[1] ?? null;

const tag = (block: string, names: string[]): string | null => {
  for (const name of names) {
    const match = new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, "i").exec(block);
    if (match?.[1]) {
      const value = decodeText(match[1]);
      if (value) return value;
    }
  }
  return null;
};

/** RSS `<item>` and Atom `<entry>` in one pass; anything malformed is skipped, never guessed. */
export function parseFeed(xml: string, publisher: string): FeedItem[] {
  const lower = xml.toLowerCase();
  const opening = /<(item|entry)\b[^>]*>/gi;
  const items: FeedItem[] = [];
  let match: RegExpExecArray | null;
  while ((match = opening.exec(xml))) {
    // Advance once per complete block; repeated unmatched opening tags cannot
    // trigger quadratic rescans and hold the shared collection deadline.
    const close = `</${match[1]!.toLowerCase()}>`;
    const end = lower.indexOf(close, opening.lastIndex);
    if (end < 0) break;
    const block = xml.slice(match.index, end + close.length);
    opening.lastIndex = end + close.length;
    const title = tag(block, ["title"]);
    const atomLink = [
      ...block.matchAll(/<link\b[^>]*\bhref\s*=\s*(["'])(.*?)\1[^>]*\/?\s*>/gi),
    ].find((match) => !/\brel\s*=\s*["'](?!alternate["'])/i.test(match[0]));
    const link = tag(block, ["link"]) ?? (atomLink ? decodeText(atomLink[2]!) : null);
    const date = tag(block, ["pubDate", "published", "updated", "dc:date", "date"]);
    const guid = tag(block, ["guid", "id"]) ?? link;
    if (!title || !link || !/^https?:\/\//i.test(link)) continue;
    const stamp = date ? new Date(date) : null;
    let excerpt = "";
    for (const field of ["description", "summary", "content:encoded", "content"]) {
      const raw = rawTag(block, field);
      if (raw) excerpt = feedExcerpt(raw, title);
      if (excerpt) break;
    }
    items.push({
      title,
      url: link,
      published_at: stamp && Number.isFinite(stamp.getTime()) ? stamp.toISOString() : null,
      provider_uri: guid ?? link,
      publisher,
      excerpt,
    });
  }
  return items;
}
