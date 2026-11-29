/** Public facts about the site, shared by metadata, robots.txt, the sitemap, JSON-LD and llms.txt. */

// Social sites, crawlers and llms.txt need absolute URLs. Set NEXT_PUBLIC_SITE_URL for another domain.
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://live-captions-zeta.vercel.app").replace(/\/$/, "");

export const REPO_URL = "https://github.com/blackgirlbytes/live-captions";

/** A file in the repo's main branch, for linking docs from llms.txt. */
export const repoFile = (path: string) => `${REPO_URL}/blob/main/${path}`;
