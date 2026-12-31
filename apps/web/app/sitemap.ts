import type { MetadataRoute } from "next";
import { SITE_ORIGIN } from "@/lib/site";
export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/app", "/developers", "/playground", "/about"].map((path) => ({
    url: SITE_ORIGIN + (path === "/" ? "" : path),
  }));
}
