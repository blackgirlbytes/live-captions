import { EXTENSION_STORE_URL } from "./links";
import { REPO_URL, SITE_URL, repoFile } from "./site";

/**
 * The text served at /llms.txt (a short, linked overview: https://llmstxt.org) and
 * /llms-full.txt (the same overview with the details inline, so an AI tool can answer
 * questions about Heard from one request). Keep both in step with README.md.
 */

const intro = `# Heard

> Heard is a free, open-source web player and Chrome extension that adds real-time AI captions, a searchable clickable transcript, and live dubbing to online video and livestreams. It uses Deepgram Nova-3 streaming speech-to-text, so it works even when the video platform has no captions of its own.

- Web player: paste a YouTube or Twitch video or livestream link at ${SITE_URL} and watch it with live captions below the player and a transcript beside it.
- Chrome extension: caption whatever is playing in the current tab, including YouTube, Twitch, LinkedIn Live, X Live, TikTok Live and Instagram Live, with a movable caption box and a transcript side panel. The extension can also dub the video into another language with Deepgram Flux text-to-speech voices.
- Bring your own key: the public site has no server key. Each visitor pastes their own free Deepgram API key, which stays in their browser and goes only to Deepgram.
- Private by design: audio goes straight from the browser to Deepgram. Transcripts stay in memory and are never stored. The Heard server never sees audio, text or a user's key.
- Works in desktop Chrome and Edge 116 or later. Firefox, Safari and mobile browsers can't capture tab audio.
- Open source: code and docs are on GitHub at ${REPO_URL}.`;

const links = `## Use Heard

- [Heard web player](${SITE_URL}/): paste a YouTube or Twitch link and press Start captions
- [Heard Chrome extension](${EXTENSION_STORE_URL}): Chrome Web Store listing
- [Extension privacy policy](${SITE_URL}/extension/privacy): what the extension captures, stores and sends
- [Get a free Deepgram API key](https://console.deepgram.com): needed the first time you press Start

## Docs

- [README](${repoFile("README.md")}): features, setup, architecture, testing, privacy and known limitations
- [Build live video captions with Deepgram](${repoFile("docs/build-live-captions-with-deepgram.md")}): step-by-step tutorial for building a similar app
- [Live dubbing](${repoFile("docs/live-dubbing.md")}): how the extension translates and re-voices video in real time
- [Streaming platforms](${repoFile("docs/streaming-platforms-plan.md")}): how each streaming platform is supported
- [Provider policies](${repoFile("docs/provider-policies.md")}): YouTube and Twitch embed rules and how Heard follows them
- [Agent rules](${repoFile("AGENTS.md")}): rules for AI coding agents working in the repo, including who pays for the Deepgram key

## Optional

- [Full text for AI tools](${SITE_URL}/llms-full.txt): this overview with how it works, FAQ and limitations inline
- [Source code](${REPO_URL}): Next.js web app, WXT Chrome extension, shared TypeScript transcription core`;

export const LLMS_TXT = `${intro}\n\n${links}\n`;

const details = `## How to caption a video on the web

1. Open ${SITE_URL}.
2. Paste a YouTube or Twitch video, livestream or past broadcast link and press Start captions.
3. The first time, paste a Deepgram API key (free to create at https://console.deepgram.com). It is saved only in that browser.
4. In Chrome's share dialog choose This tab and keep Also share tab audio on.
5. Captions appear below the player within about a second of speech. The transcript is searchable; click a timestamp to jump there in the video. Copy it or download it as TXT, SRT or VTT.

## How to caption any tab with the Chrome extension

1. Install Heard from the Chrome Web Store: ${EXTENSION_STORE_URL}
2. Open the side panel's Settings and paste your Deepgram API key.
3. Open a video or livestream, click the Heard toolbar icon and turn AI captions on. A LIVE badge shows while it captures.
4. Drag and resize the caption box. The side panel shows the full transcript.
5. For live dubbing, turn on Live dubbing in the side panel's Settings and choose a language. The original audio drops to 10% and a Deepgram Flux voice speaks the translation, with a different voice per speaker.

## How it works

- The browser captures the tab's audio (getDisplayMedia on the web, chrome.tabCapture in the extension), resamples it to 16 kHz mono PCM in an AudioWorklet, and streams it over a WebSocket to Deepgram's /v1/listen endpoint with model nova-3, interim results and smart formatting.
- Interim results update the live caption as people speak. Final results are committed as transcript lines when Deepgram detects the end of speech, and long speech is split at sentence boundaries.
- On the web player each audio chunk records the player's current time, so every line knows its place in the video. Pausing stops streaming, so silence isn't billed.
- If the connection drops, the last 15 seconds of audio are buffered and the session reconnects with backoff, without duplicating words.
- A self-hosted server can hold a Deepgram key and hand browsers 60-second tokens from POST /api/deepgram/token. The public site doesn't do this, so visitors use their own key.

## FAQ

- Is Heard free? Heard is free and open source. Deepgram bills speech recognition (and dubbing voices) to the key you provide; new Deepgram accounts include free credit.
- Does it need the video to have captions? No. Heard transcribes the audio itself.
- Which languages? Captions use Deepgram Nova-3. The site's interface is in English, Spanish, French, German, Portuguese and Japanese. Live dubbing translates on the device with Chrome's built-in translator.
- Does Heard store my audio or transcripts? No. Audio goes directly to Deepgram, and transcripts live only in the page or extension memory until you close it.
- Why are YouTube captions below the player instead of on top? YouTube's embed rules forbid overlays on an embedded player, so Heard shows a caption bar directly below it, including in Heard's fullscreen view.
- Can I self-host it? Yes. Clone ${REPO_URL}, run npm install and npm run dev:web. See the README for environment variables. Don't set DEEPGRAM_API_KEY on a public deployment unless you mean to pay for every visitor.

## Known limitations

- Desktop Chrome and Edge only.
- Captions trail speech by roughly 0.3 to 1 second.
- Videos with embedding disabled can't play in the web player; use the extension on youtube.com instead.
- Twitch live channels have no playhead in Twitch's embed, so their transcript lines aren't clickable; past broadcasts are.
- LinkedIn Live, X Live, TikTok Live and Instagram Live have no official embed, so use the extension for them.
- The extension captures one tab at a time, and DRM-protected players capture as silence.
- Live dubbing is extension-only and trails the original by a few seconds.`;

export const LLMS_FULL_TXT = `${intro}\n\n${details}\n\n${links}\n`;
