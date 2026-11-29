import type { MetadataRoute } from "next";
import { DEFAULT_LOCALE, LOCALES, LOCALE_PARAM } from "@/i18n/config";
import { SITE_URL } from "@/lib/site";

// Same addresses as the home page's hreflang links: English at the bare path, others with ?lang=.
const homeLanguages = Object.fromEntries(
  LOCALES.map((l) => [l, l === DEFAULT_LOCALE ? `${SITE_URL}/` : `${SITE_URL}/?${LOCALE_PARAM}=${l}`]),
);

// /watch isn't listed: it's noindex, and without a ?url= it has nothing to show.
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1, alternates: { languages: homeLanguages } },
    { url: `${SITE_URL}/extension/privacy`, changeFrequency: "monthly", priority: 0.5 },
  ];
}
