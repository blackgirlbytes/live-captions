import { EXTENSION_STORE_URL } from "@/lib/links";
import { REPO_URL, SITE_URL } from "@/lib/site";

const description =
  "Free, open-source real-time AI captions, a searchable transcript and live dubbing for YouTube, Twitch and other online video, powered by Deepgram Nova-3.";

/** schema.org JSON-LD describing Heard, so search engines and AI tools know what the site is. */
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: "Heard",
      description,
    },
    {
      "@type": "WebApplication",
      "@id": `${SITE_URL}/#webapp`,
      name: "Heard",
      url: `${SITE_URL}/`,
      description,
      applicationCategory: "MultimediaApplication",
      operatingSystem: "Any (desktop Chrome or Edge 116+)",
      browserRequirements: "Requires desktop Chrome or Edge 116+ with tab audio capture.",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      featureList: [
        "Real-time AI captions for YouTube and Twitch videos and livestreams",
        "Searchable transcript with clickable timestamps",
        "Download transcripts as TXT, SRT or VTT",
        "Bring your own Deepgram API key, stored only in your browser",
      ],
      sameAs: [REPO_URL],
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE_URL}/#extension`,
      name: "Heard Chrome extension",
      url: EXTENSION_STORE_URL,
      description:
        "Live AI captions, a transcript side panel and live dubbing for whatever is playing in a Chrome tab, including YouTube, Twitch, LinkedIn Live, X Live, TikTok Live and Instagram Live.",
      applicationCategory: "BrowserApplication",
      operatingSystem: "Chrome",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    },
    {
      "@type": "SoftwareSourceCode",
      name: "Heard source code",
      codeRepository: REPO_URL,
      programmingLanguage: "TypeScript",
    },
  ],
};

export function StructuredData() {
  return (
    <script
      type="application/ld+json"
      // Escaping "<" keeps the JSON from closing the script tag.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
    />
  );
}
