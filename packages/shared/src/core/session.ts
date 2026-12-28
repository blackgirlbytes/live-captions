import { startPcmCapture, stopStream, PCM_TARGET_SAMPLE_RATE, type PcmCapture } from "./audio";
import { buildListenUrl, describeClose, DeepgramSocket, type DeepgramServerMessage } from "./deepgram";
import { AUTO_LANGUAGE } from "./settings";
import { isSwear, maskSwears, SWEAR_KEYTERMS } from "./swears";
import { StreamTimeMap } from "./time-map";
import { TranslationEngine } from "./translate";
import { initialTranscriptState, reduceTranscript, TranscriptAssembler, type DgResults, type DgWord } from "./transcript";
import type { DeepgramCredential, DeepgramStreamOptions, TranscriptEvent, TranscriptState, TranscriptionStatus } from "./types";

/** Throw this from `getToken` when retrying cannot help (e.g. server has no API key). */
export class FatalTranscriptionError extends Error {
  readonly fatal = true;
}

export interface TranscriptionSessionOptions {
  /**
   * Returns the credential for each (re)connect: a short-lived JWT from a Heard server
   * (a plain string is treated as a bearer JWT) or the user's own key (`{ type: "token" }`).
   */
  getToken: () => Promise<string | DeepgramCredential>;
  /** URL of the PCM AudioWorklet module (see PCM_WORKLET_SOURCE). */
  workletUrl: string;
  /** Re-route captured audio to the speakers (chrome.tabCapture mutes the tab otherwise). */
  preservePlayback?: boolean;
  /** Current media position (e.g. video currentTime) or null. Enables seekable timestamps. */
  getMediaTime?: () => number | null;
  deepgram?: DeepgramStreamOptions;
  /** Override for tests / regional endpoints. */
  listenBaseUrl?: string;
  /**
   * Every chunk of 16 kHz mono PCM sent for transcription, with its start in stream seconds
   * (the clock transcript lines use). Live dubbing reads speakers' pitch from it.
   */
  onAudio?: (pcm: Int16Array, start: number) => void;
  /** Called with every transcript event (for forwarding across processes). */
  onEvent?: (event: TranscriptEvent) => void;
  maxReconnectAttempts?: number;
}

const KEEPALIVE_MS = 3000;
const MAX_BUFFER_SECONDS = 15;

/** How late audio plays while silencing swear words: Deepgram reports 98% of words within 2 s. */
export const SILENCE_DELAY_SECONDS = 2.25;
/** Word times are approximate; wider margins clip the neighbouring words. */
const MUTE_BEFORE_SECONDS = 0.08;
const MUTE_AFTER_SECONDS = 0.13;
/**
 * Audio to catch up on after (re)connecting while silencing. Deepgram works through a backlog
 * barely faster than real time, and unchecked audio is silent, so more would delay the sound.
 */
const SILENCING_BACKLOG_SECONDS = 0.5;
/** Deepgram normally answers within 2 s, even for silence. Later than this, the connection is dead. */
const STALLED_SECONDS = 6;

interface BufferedChunk {
  pcm: ArrayBuffer;
  start: number;
}

/**
 * Owns one transcription run: audio capture → Deepgram socket → transcript assembly.
 * Provider-agnostic: give it any MediaStream with an audio track.
 */
export class TranscriptionSession {
  private state: TranscriptState = initialTranscriptState();
  private listeners = new Set<(s: TranscriptState) => void>();
  private assembler: TranscriptAssembler;
  private timeMap = new StreamTimeMap();

  private stream: MediaStream | null = null;
  private ownsStream = true;
  private capture: PcmCapture | null = null;
  private socket: DeepgramSocket | null = null;
  /** Absolute stream time of the first chunk sent on the current socket. */
  private connOffset: number | null = null;
  private streamSeconds = 0;
  private buffer: BufferedChunk[] = [];
  private gated = false;
  private running = false;
  private attempts = 0;
  /** Whether any socket opened during this run (a user key that never opens is likely invalid). */
  private everOpened = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  /** Deepgram language code, or "multi" to detect it. */
  private spokenLanguage = AUTO_LANGUAGE;
  private readonly translation = new TranslationEngine((e) => this.dispatch(e));
  private keepAliveTimer: ReturnType<typeof setInterval> | null = null;
  private playbackVolume = 1;
  private diarize = false;
  private silencing = false;
  /** The video is paused (only tracked while silencing). */
  private held = false;
  /** Stream time up to which Deepgram has reported what was said. */
  private checkedUntil = 0;
  private lastSentAt = 0;
  private readonly onOnline = () => {
    if (this.running && !this.socket && this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
      void this.connect();
    }
  };

  constructor(private readonly opts: TranscriptionSessionOptions) {
    this.assembler = this.createAssembler();
  }

  /* ----------------------------- public API ----------------------------- */

  getState(): TranscriptState {
    return this.state;
  }

  subscribe(listener: (s: TranscriptState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  get isRunning(): boolean {
    return this.running;
  }

  /**
   * What's spoken (a Deepgram code, or "multi" to detect it) and what the captions should be
   * in ("" for the spoken language). A new spoken language reconnects to Deepgram, buffering
   * the audio in between; a new caption language translates from the next words on.
   */
  setLanguages(spoken: string, caption: string): void {
    this.translation.configure(spoken, caption);
    const next = spoken || AUTO_LANGUAGE;
    if (next === this.spokenLanguage) return;
    this.spokenLanguage = next;
    if (this.running && this.socket) void this.reconnectNow();
  }

  /**
   * Speaker labels on transcript lines (live dubbing turns them on). A change reconnects to
   * Deepgram, buffering the audio in between, like a new spoken language.
   */
  setDiarize(on: boolean): void {
    if (on === this.diarize) return;
    this.diarize = on;
    if (this.running && this.socket) void this.reconnectNow();
  }

  /**
   * Start transcribing `stream`. If `ownsStream` (default) the stream's tracks are stopped
   * when the session stops.
   */
  async start(stream: MediaStream, { ownsStream = true, keepTranscript = false } = {}): Promise<void> {
    if (this.running) await this.stop();
    this.running = true;
    this.stream = stream;
    this.ownsStream = ownsStream;
    this.streamSeconds = 0;
    this.checkedUntil = 0;
    this.buffer = [];
    this.gated = false;
    this.attempts = 0;
    this.everOpened = false;
    this.timeMap.clear();
    this.assembler = this.createAssembler();
    if (keepTranscript) {
      this.dispatch({ type: "snapshot", state: { ...this.state, startedAt: this.state.startedAt ?? Date.now() } });
    } else {
      this.dispatch({ type: "reset", startedAt: Date.now() });
    }
    this.setStatus("connecting");

    try {
      this.capture = await startPcmCapture({
        stream,
        workletUrl: this.opts.workletUrl,
        preservePlayback: this.opts.preservePlayback,
        onChunk: (pcm) => this.onChunk(pcm),
        onEnded: () => void this.stop("Audio capture ended."),
      });
      this.capture.setPlaybackVolume?.(this.playbackVolume);
      if (this.silencing) {
        this.capture.setDelay(SILENCE_DELAY_SECONDS);
        this.capture.setHeld(this.held);
      }
    } catch (err) {
      await this.fail((err as Error).message);
      return;
    }

    if (typeof window !== "undefined") window.addEventListener("online", this.onOnline);
    this.keepAliveTimer = setInterval(() => {
      if (this.socket?.isOpen && Date.now() - this.lastSentAt >= KEEPALIVE_MS) this.socket.keepAlive();
    }, 1000);

    await this.connect();
  }

  /**
   * Pause/resume streaming (e.g. when the video is paused). While paused no audio is
   * sent — the socket is kept alive with KeepAlive messages — so silence isn't billed.
   */
  setPaused(paused: boolean): void {
    if (!this.running || this.gated === paused) return;
    this.gated = paused;
    if (paused) {
      this.socket?.finalize();
      this.setStatus("paused");
    } else if (this.socket?.isOpen) {
      this.setStatus("live");
    }
  }

  /**
   * Speaker level of the original audio when `preservePlayback` is on (0..1). Transcription
   * is unaffected: it reads the captured stream before this gain.
   */
  setPlaybackVolume(volume: number): void {
    this.playbackVolume = volume;
    this.capture?.setPlaybackVolume?.(volume);
  }

  /**
   * Silence swear words: the audio plays SILENCE_DELAY_SECONDS late, with them muted, and
   * they show as "…" in the transcript. Audio Deepgram hasn't checked is never played, so a
   * lost connection means silence. Needs `preservePlayback`. Reconnects, because Deepgram is
   * asked to listen differently (see `listenLanguage`).
   */
  setSilenceSwears(on: boolean): void {
    if (on === this.silencing) return;
    this.silencing = on;
    this.held = false;
    this.capture?.setDelay(on ? SILENCE_DELAY_SECONDS : 0);
    if (on) this.capture?.clear(this.checkedUntil);
    if (this.running && this.socket) void this.reconnectNow();
  }

  /** While silencing: freeze the late audio with a paused video, and drop it after a jump. */
  setPlayback({ held, flush }: { held?: boolean; flush?: boolean }): void {
    if (!this.silencing) return;
    if (flush) this.capture?.flush();
    if (held === undefined) return;
    this.held = held;
    this.capture?.setHeld(held);
  }

  /** See PcmCapture.outputLatency. */
  get outputLatency(): number {
    return this.capture?.outputLatency ?? 0;
  }

  /** The media jumped (seek). Flush pending text and clear the on-screen caption. */
  markDiscontinuity(): void {
    if (!this.running) return;
    this.socket?.finalize();
    this.assembler.flush({ clearCaption: true });
  }

  /** Stop capture and close the socket after Deepgram flushes final results. */
  async stop(errorMessage?: string): Promise<void> {
    if (!this.running) return;
    this.running = false;
    this.clearTimers();
    if (typeof window !== "undefined") window.removeEventListener("online", this.onOnline);

    const capture = this.capture;
    this.capture = null;
    await capture?.stop();

    const socket = this.socket;
    this.socket = null;
    if (socket) {
      // Keep processing messages that arrive while closing (final words).
      await socket.closeGracefully();
    }
    this.assembler.flush();
    this.buffer = [];
    if (this.ownsStream) stopStream(this.stream);
    this.stream = null;
    if (errorMessage) this.setStatus("error", errorMessage);
    else this.setStatus("idle");
  }

  /** Clear transcript lines (only while stopped). */
  clear(): void {
    if (this.running) return;
    this.dispatch({ type: "reset", startedAt: null });
  }

  /* ----------------------------- internals ----------------------------- */

  /**
   * Auto-detect mishears far more swears in noisy audio than the English model does (it caught
   * 5 of 21 in a shouting clip, English 20), so silencing listens for English unless the user
   * picked a language.
   */
  private get listenLanguage(): string {
    return this.silencing && this.spokenLanguage === AUTO_LANGUAGE ? "en" : this.spokenLanguage;
  }

  private createAssembler() {
    return new TranscriptAssembler((e) => this.dispatch(e), {
      mediaTimeAt: this.opts.getMediaTime ? (t) => this.timeMap.mediaAt(t) : undefined,
    });
  }

  private dispatch(event: TranscriptEvent) {
    this.state = reduceTranscript(this.state, event);
    this.opts.onEvent?.(event);
    for (const l of this.listeners) l(this.state);
    this.translation.handle(event);
  }

  /** Close the socket (keeping its last words) and open a new one with the current options. */
  private async reconnectNow() {
    const old = this.socket;
    this.socket = null; // audio buffers until the new socket opens
    if (old) await old.closeGracefully(2000);
    this.assembler.flush();
    if (!this.running || this.socket) return;
    this.attempts = 0;
    await this.connect();
  }

  private setStatus(status: TranscriptionStatus, error: string | null = null) {
    if (this.state.status === status && this.state.error === error) return;
    this.dispatch({ type: "status", status, error });
  }

  private onChunk(pcm: ArrayBuffer) {
    if (!this.running || this.gated) return;
    const start = this.streamSeconds;
    this.streamSeconds += pcm.byteLength / 2 / PCM_TARGET_SAMPLE_RATE;
    let media: number | null = null;
    try {
      media = this.opts.getMediaTime?.() ?? null;
    } catch {
      media = null;
    }
    this.timeMap.record(this.streamSeconds, media);
    this.opts.onAudio?.(new Int16Array(pcm), start);

    if (this.socket?.isOpen) {
      this.send({ pcm, start });
      if (this.silencing && this.streamSeconds - Math.max(this.checkedUntil, this.connOffsetValue()) > STALLED_SECONDS) this.dropStalledSocket();
    } else {
      this.buffer.push({ pcm, start });
      // Keep only the most recent contiguous audio while disconnected.
      while (this.buffer.length > 0 && this.streamSeconds - this.buffer[0]!.start > MAX_BUFFER_SECONDS) {
        this.buffer.shift();
      }
    }
  }

  private send(chunk: BufferedChunk) {
    if (!this.socket) return;
    if (this.connOffset === null) {
      this.connOffset = chunk.start;
      // Audio the last connection never answered for won't be checked by this one either.
      if (this.silencing && chunk.start > this.checkedUntil) this.capture?.mute(this.checkedUntil, chunk.start);
    }
    if (this.socket.sendAudio(chunk.pcm)) this.lastSentAt = Date.now();
  }

  private async connect(): Promise<void> {
    if (!this.running) return;
    this.setStatus(this.attempts === 0 ? "connecting" : "reconnecting");

    let credential: DeepgramCredential;
    try {
      const token = await this.opts.getToken();
      credential = typeof token === "string" ? { type: "bearer", value: token } : token;
    } catch (err) {
      if ((err as FatalTranscriptionError).fatal) return this.fail((err as Error).message);
      return this.scheduleReconnect((err as Error).message);
    }
    if (!this.running) return;

    this.connOffset = null;
    this.assembler.newSpeakerSet();
    const language = this.listenLanguage;
    const keyterms = [...(this.opts.deepgram?.keyterms ?? []), ...(this.silencing && language.startsWith("en") ? SWEAR_KEYTERMS : [])];
    const url = buildListenUrl(
      { ...this.opts.deepgram, language, keyterms, diarize: this.diarize || this.opts.deepgram?.diarize },
      this.opts.listenBaseUrl,
    );
    const socket = new DeepgramSocket(credential, url, {
      onOpen: () => {
        if (this.socket !== socket) return;
        this.everOpened = true;
        this.setStatus(this.gated ? "paused" : "live");
        const from = this.silencing ? this.streamSeconds - SILENCING_BACKLOG_SECONDS : 0;
        const pending = this.buffer.filter((chunk) => chunk.start >= from - 0.01);
        this.buffer = [];
        for (const chunk of pending) this.send(chunk);
      },
      onMessage: (msg) => {
        if (this.socket !== socket && !socket.isClosedByUs) return;
        this.handleMessage(msg);
      },
      onClose: ({ code, reason, wasOpen }) => {
        if (socket.isClosedByUs || this.socket !== socket) return;
        this.socket = null;
        this.assembler.flush();
        if (wasOpen) this.attempts = 0;
        if (!wasOpen && !this.everOpened && credential.type === "token" && !(typeof navigator !== "undefined" && navigator.onLine === false)) {
          void this.fail("Deepgram didn't accept your API key. Check it in settings, or create a new one at console.deepgram.com.");
          return;
        }
        this.scheduleReconnect(describeClose(code, reason, wasOpen));
      },
    });
    this.socket = socket;
  }

  /** Wi-Fi can vanish without closing the socket, which would leave the audio silent for minutes. */
  private dropStalledSocket() {
    this.socket?.abort();
    this.socket = null;
    this.assembler.flush();
    this.scheduleReconnect("Deepgram stopped answering.");
  }

  private connOffsetValue() {
    return this.connOffset ?? 0;
  }

  private handleMessage(msg: DeepgramServerMessage) {
    switch (msg.type) {
      case "Results":
        this.assembler.handleResults(this.check(this.labelLanguage(msg as DgResults)), this.connOffsetValue());
        if (this.attempts > 0) this.attempts = 0;
        break;
      case "UtteranceEnd":
        this.assembler.handleUtteranceEnd();
        break;
      default:
        break;
    }
  }

  /** Translation needs the detected language, which Deepgram only reports when auto-detecting. */
  private labelLanguage(msg: DgResults): DgResults {
    const language = this.listenLanguage;
    if (language === this.spokenLanguage || !msg.channel) return msg;
    const alternatives = msg.channel.alternatives.map((alt) => ({ ...alt, languages: [language], words: alt.words?.map((w) => ({ ...w, language })) }));
    return { ...msg, channel: { ...msg.channel, alternatives } };
  }

  /** Mute the swears in these results, then let everything they cover be heard. */
  private check(msg: DgResults): DgResults {
    const offset = this.connOffsetValue();
    const swears = (word: DgWord) => isSwear(word, this.listenLanguage);
    if (this.silencing) {
      for (const w of msg.channel?.alternatives?.[0]?.words ?? []) {
        if (swears(w)) this.capture?.mute(offset + w.start - MUTE_BEFORE_SECONDS, offset + w.end + MUTE_AFTER_SECONDS);
      }
    }
    this.checkedUntil = Math.max(this.checkedUntil, offset + msg.start + msg.duration);
    if (!this.silencing) return msg;
    this.capture?.clear(this.checkedUntil);
    return maskSwears(msg, swears);
  }

  private scheduleReconnect(reason: string) {
    if (!this.running) return;
    this.attempts += 1;
    const max = this.opts.maxReconnectAttempts ?? 6;
    if (this.attempts > max) {
      void this.fail(`${reason} Gave up after ${max} attempts.`);
      return;
    }
    this.setStatus("reconnecting", reason);
    const delay = Math.min(500 * 2 ** (this.attempts - 1), 8000);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, delay);
  }

  private async fail(message: string) {
    await this.stop(message);
    if (this.state.status !== "error") this.setStatus("error", message);
  }

  private clearTimers() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.keepAliveTimer) clearInterval(this.keepAliveTimer);
    this.reconnectTimer = null;
    this.keepAliveTimer = null;
  }
}
