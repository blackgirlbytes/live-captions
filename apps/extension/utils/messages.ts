/**
 * The extension's whole message protocol, in one place.
 *
 * Contexts:
 * - background (service worker): orchestrates capture, owns no transcript state.
 * - offscreen document: runs the TranscriptionSession; SOURCE OF TRUTH for session state.
 * - popup / side panel: UI; read state with `get-state`, then follow broadcasts.
 * - overlay content script: caption box inside the captured tab.
 *
 * Live dubbing also uses a long-lived port (DUB_PORT) from the side panel to the offscreen
 * document: the panel translates finished phrases, the offscreen document speaks and plays
 * them. The port closing (panel closed) turns dubbing off and restores the original audio.
 *
 * `runtime.sendMessage` reaches every extension page at once, so every runtime message
 * carries a `to` field and each context ignores messages that aren't addressed to it.
 */
import { browser } from "wxt/browser";
import type { CaptionState, DubSegment, DubState, TranscriptEvent, TranscriptionStatus, TranscriptState } from "@heard/shared";
import type { ExtensionMessages } from "@/i18n/en";

/** Everything the UI needs to render one capture session. Lives in the offscreen document. */
export interface SessionSnapshot {
  /** Tab being (or last) captured; null when nothing has been captured. */
  tabId: number | null;
  tabTitle: string | null;
  /** The user dismissed the in-page caption box for this capture. */
  overlayHidden: boolean;
  /** How late the page's picture must be to match its sound, while silencing swears; else null. */
  pictureDelayMs: number | null;
  transcript: TranscriptState;
  /** Live dubbing for this capture ("off" unless the user turned it on). */
  dub: DubState;
}

export type SessionMeta = Pick<SessionSnapshot, "tabId" | "tabTitle" | "overlayHidden" | "pictureDelayMs">;

/**
 * Why a command failed. Contexts send codes, not sentences, so each page can say it in its
 * own interface language (see `describeError`). `detail` fills the message's blank: a server
 * URL or Chrome's own error text.
 */
export type ErrorCode = keyof ExtensionMessages["errors"];
export interface CommandError {
  code: ErrorCode;
  detail?: string;
}

/** Generic reply for commands. */
export type CommandResult = { ok: true } | { ok: false; error: CommandError };

export function describeError(t: ExtensionMessages, error: CommandError): string {
  const m = t.errors[error.code] as string | ((detail: string) => string) | undefined;
  if (typeof m === "function") return m(error.detail ?? "");
  return m ?? t.errors.unknown(error.detail ?? "");
}

/** Failures that adding the user's own Deepgram key fixes. */
export function isNeedsKey(error: CommandError | null | undefined): boolean {
  return error?.code === "needs_key_unreachable" || error?.code === "needs_key_no_server_key";
}

/**
 * How the offscreen document authenticates to Deepgram. Chosen by the background, which
 * is the only context that reads the user's key from storage. Sent only background → offscreen.
 */
export type CredentialSource = { kind: "user-key"; userKey: string } | { kind: "server"; tokenEndpoint: string };


export type BackgroundRequest =
  | { to: "background"; type: "start"; tabId: number }
  | { to: "background"; type: "stop" }
  | { to: "background"; type: "get-state" }
  /** Re-show (injecting if necessary) the caption box in the captured tab. */
  | { to: "background"; type: "show-overlay" }
  /** From the overlay: the user closed the caption box. */
  | { to: "background"; type: "overlay-dismissed" }
  /** From a freshly injected overlay: "what should I show?" (tab comes from sender). */
  | { to: "background"; type: "overlay-hello" }
  /** From the side panel, which translates: a caption translation for the captured tab's overlay. */
  | { to: "background"; type: "overlay-translation"; event: TranslationEvent }
  /** From the overlay: the captured page's main video paused/played, or jumped (seek). */
  | { to: "background"; type: "media-state"; paused?: boolean; discontinuity?: boolean };

/** Translation events the side panel produces and the overlay shows. */
export type TranslationEvent = Extract<TranscriptEvent, { type: "caption-translated" | "translation-config" }>;

export interface BackgroundResponses {
  start: CommandResult;
  stop: CommandResult;
  "get-state": SessionSnapshot;
  "show-overlay": CommandResult;
  "overlay-dismissed": CommandResult;
  "overlay-hello": OverlayHello;
  "overlay-translation": CommandResult;
  "media-state": CommandResult;
}

export interface OverlayHello {
  /** False when this tab is not the captured tab: the overlay should remove itself. */
  captured: boolean;
  hidden: boolean;
  pictureDelayMs: number | null;
  status: TranscriptionStatus;
  caption: CaptionState | null;
  /** Translation of `caption` when captions are translated. */
  captionTranslation: string | null;
}

/** Spoken language (Deepgram code or "multi") and caption language ("" = as spoken). */
export interface SessionLanguages {
  spoken: string;
  caption: string;
}


export type OffscreenRequest =
  | {
      to: "offscreen";
      type: "start";
      streamId: string;
      tabId: number;
      tabTitle: string | null;
      credential: CredentialSource;
      languages: SessionLanguages;
      silenceSwears: boolean;
    }
  | { to: "offscreen"; type: "set-silence-swears"; on: boolean }
  /** Straight from the captured tab's overlay, so late sound and picture pause together. */
  | { to: "offscreen"; type: "playback"; held?: boolean; flush?: boolean }
  | { to: "offscreen"; type: "set-languages"; languages: SessionLanguages }
  | { to: "offscreen"; type: "stop" }
  | { to: "offscreen"; type: "get-state" }
  | { to: "offscreen"; type: "set-overlay-hidden"; hidden: boolean }
  | { to: "offscreen"; type: "media-state"; paused?: boolean; discontinuity?: boolean };

export interface OffscreenResponses {
  start: CommandResult;
  stop: CommandResult;
  "get-state": SessionSnapshot;
  "set-overlay-hidden": CommandResult;
  "set-languages": CommandResult;
  "set-silence-swears": CommandResult;
  playback: CommandResult;
  "media-state": CommandResult;
}


export type Broadcast =
  | { to: "broadcast"; type: "transcript-event"; tabId: number | null; event: TranscriptEvent }
  | { to: "broadcast"; type: "meta"; meta: SessionMeta }
  | { to: "broadcast"; type: "dub-state"; dub: DubState };


export const DUB_PORT = "heard-dub";

export type DubPortRequest =
  /** Turn dubbing on, or switch language or accent while on (voices are picked per speaker). */
  | { type: "enable"; language: string; accent: string }
  | { type: "disable" }
  | { type: "translating"; busy: boolean }
  /** A translated phrase. `epoch` must match the offscreen's latest, else it's outdated. */
  | { type: "segment"; epoch: number; segment: DubSegment }
  /** Drop everything queued (e.g. the dubbing language changed). */
  | { type: "clear" };

export type DubPortEvent =
  /** Everything before this was cleared (seek, new video, new language): drop in-flight phrases. */
  { type: "epoch"; epoch: number };


export type OverlayMessage =
  | { to: "overlay"; type: "event"; event: TranscriptEvent }
  | { to: "overlay"; type: "show" }
  | { to: "overlay"; type: "picture-delay"; ms: number | null }
  /**
   * Capture ended for this tab: remove the overlay entirely. When it `failed`, a video whose
   * swears were being silenced is paused, so it doesn't carry on unsilenced.
   */
  | { to: "overlay"; type: "teardown"; failed?: boolean };

export type RuntimeMessage = BackgroundRequest | OffscreenRequest | Broadcast;


export function sendToBackground<T extends BackgroundRequest>(msg: T): Promise<BackgroundResponses[T["type"]]> {
  return browser.runtime.sendMessage(msg);
}

export function sendToOffscreen<T extends OffscreenRequest>(msg: T): Promise<OffscreenResponses[T["type"]]> {
  return browser.runtime.sendMessage(msg);
}

/** Fire-and-forget broadcast; "no receiver" errors are expected when no UI is open. */
export function broadcast(msg: Broadcast): void {
  browser.runtime.sendMessage(msg).catch(() => undefined);
}

export function sendToOverlay(tabId: number, msg: OverlayMessage): Promise<unknown> {
  return browser.tabs.sendMessage(tabId, msg);
}

export function isRuntimeMessage(msg: unknown): msg is RuntimeMessage {
  return typeof msg === "object" && msg !== null && "to" in msg && "type" in msg;
}

export function isOverlayMessage(msg: unknown): msg is OverlayMessage {
  return typeof msg === "object" && msg !== null && (msg as { to?: unknown }).to === "overlay";
}

/** Statuses during which audio is being captured. */
export function isCapturing(status: TranscriptionStatus): boolean {
  return status === "connecting" || status === "live" || status === "paused" || status === "reconnecting";
}

/**
 * Session errors that the user's (or the server's) Deepgram key can fix. These come from the
 * shared transcription code, which reports English sentences, hence the text match.
 */
export function isKeyError(message: string | null | undefined): boolean {
  return Boolean(message && /API key|Deepgram key/i.test(message));
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export function unknownError(err: unknown): { ok: false; error: CommandError } {
  return { ok: false, error: { code: "unknown", detail: errorMessage(err) } };
}
