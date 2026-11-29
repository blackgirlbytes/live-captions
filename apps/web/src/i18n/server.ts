import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { DEFAULT_LOCALE, LOCALES, LOCALE_COOKIE, LOCALE_HEADER, LOCALE_PARAM, isLocale, matchAcceptLanguage, type Locale } from "./config";
import { MESSAGES, type Messages } from "./messages";

/** The language for this request: `?lang=` (via the proxy), then the saved choice, then the browser's language. */
export async function getLocale(): Promise<Locale> {
  const h = await headers();
  const fromLink = h.get(LOCALE_HEADER);
  if (isLocale(fromLink)) return fromLink;
  const saved = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(saved)) return saved;
  return matchAcceptLanguage(h.get("accept-language")) ?? DEFAULT_LOCALE;
}

export async function getMessages(): Promise<Messages> {
  return MESSAGES[await getLocale()];
}

/** Points AI tools at the plain-text summary of the site (https://llmstxt.org). */
export const LLMS_TXT_ALTERNATE = { "text/markdown": "/llms.txt" };

/**
 * Canonical and hreflang links for a page translated through `?lang=`. A crawler without cookies
 * gets English at the bare path, so that is English's address and the x-default; each other
 * language's address is the path with `?lang=`. The canonical is the address of the language the
 * link asked for, so `/?lang=es` is its own page and `/?lang=en` folds into `/`.
 *
 * Next replaces `alternates` as a whole per page, so this carries the llms.txt link too.
 */
export async function localizedAlternates(path: string): Promise<Metadata["alternates"]> {
  const href = (locale: Locale) => (locale === DEFAULT_LOCALE ? path : `${path}?${LOCALE_PARAM}=${locale}`);
  const fromLink = (await headers()).get(LOCALE_HEADER);
  const languages: Record<string, string> = Object.fromEntries(LOCALES.map((l) => [l, href(l)]));
  languages["x-default"] = path;
  return {
    canonical: href(isLocale(fromLink) ? fromLink : DEFAULT_LOCALE),
    languages,
    types: LLMS_TXT_ALTERNATE,
  };
}
