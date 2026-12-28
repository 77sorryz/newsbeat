import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt = "Newsbeat — Prediction market research";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// The metadata routes and existing /share-card links serve the same local artwork.
export default async function OpenGraphImage() {
  const image = await readFile(join(process.cwd(), "public", "brand", "newsbeat-social.png"));
  return new Response(image, { headers: { "Content-Type": contentType } });
}
