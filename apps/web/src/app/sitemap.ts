import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// /watch isn't listed: without a ?url= it has nothing to show.
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/extension/privacy`, changeFrequency: "monthly", priority: 0.5 },
  ];
}
