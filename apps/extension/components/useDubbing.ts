import { useCallback, useEffect, useRef, useState } from "react";
import { browser, type Browser } from "wxt/browser";
import {
  AUTO_LANGUAGE,
  DEFAULT_DUB_SETTINGS,
  DubPhrasePipeline,
  normalizeDubSettings,
  translatorCode,
  type DubSettings,
  type TranscriptEvent,
  type TranslationIssue,
} from "@heard/shared";
import { useTranslatorPair } from "@heard/shared/react";
import { STORAGE_KEYS } from "@/utils/config";
import { DUB_PORT, isRuntimeMessage, type DubPortEvent, type DubPortRequest, type SessionSnapshot } from "@/utils/messages";

/** Saved dubbing language and accent, shared by every open panel. */
export function useDubSettings() {
  const [settings, setSettings] = useState<DubSettings>(DEFAULT_DUB_SETTINGS);
  useEffect(() => {
    const read = () =>
      void browser.storage.local.get(STORAGE_KEYS.dubSettings).then((r) => setSettings(normalizeDubSettings(r[STORAGE_KEYS.dubSettings])));
    read();
    const onChanged = (changes: Record<string, unknown>, area: string) => {
      if (area === "local" && STORAGE_KEYS.dubSettings in changes) read();
    };
    browser.storage.onChanged.addListener(onChanged);
    return () => browser.storage.onChanged.removeListener(onChanged);
  }, []);
  const update = useCallback((next: DubSettings) => {
    const normalized = normalizeDubSettings(next);
    setSettings(normalized);
    void browser.storage.local.set({ [STORAGE_KEYS.dubSettings]: normalized });
  }, []);
  return [settings, update] as const;
}

/**
 * Live dubbing, side panel half. This page translates (Chrome's translator won't run in the
 * offscreen document), so it groups finished transcript lines into phrases, translates them,
 * and hands them to the offscreen document, which speaks and plays them. Closing the panel
 * closes the port, and the offscreen document then turns dubbing off and restores the audio.
 */
export function useDubbing({ snap, capturing, spokenLanguage }: { snap: SessionSnapshot; capturing: boolean; spokenLanguage: string }) {
  const [settings, setSettings] = useDubSettings();
  const [enabled, setEnabled] = useState(false);
  const [issue, setIssue] = useState<TranslationIssue | null>(null);
  const portRef = useRef<Browser.runtime.Port | null>(null);
  const epochRef = useRef(0);
  const enabledRef = useRef(false);
  enabledRef.current = enabled;

  const post = useCallback((msg: DubPortRequest) => {
    try {
      portRef.current?.postMessage(msg);
    } catch {
      /* offscreen document went away */
    }
  }, []);

  const [pipeline] = useState(
    () =>
      new DubPhrasePipeline({
        onSegment: (segment) => post({ type: "segment", epoch: epochRef.current, segment }),
        onTranslating: (busy) => post({ type: "translating", busy }),
        onIssue: setIssue,
      }),
  );

  // One port per capture session: the offscreen document is recreated for each one.
  useEffect(() => {
    if (!capturing) return;
    const port = browser.runtime.connect({ name: DUB_PORT });
    portRef.current = port;
    port.onMessage.addListener((msg: unknown) => {
      const m = msg as DubPortEvent;
      if (m?.type === "epoch") {
        epochRef.current = m.epoch;
        pipeline.clear();
      }
    });
    port.onDisconnect.addListener(() => {
      if (portRef.current === port) portRef.current = null;
      pipeline.stop();
      setEnabled(false);
    });
    return () => {
      portRef.current = null;
      port.disconnect();
      pipeline.stop();
      setEnabled(false);
    };
  }, [capturing, pipeline]);

  // Finished transcript lines come from the offscreen document's broadcasts.
  useEffect(() => {
    const onMessage = (msg: unknown) => {
      if (!isRuntimeMessage(msg) || msg.to !== "broadcast" || msg.type !== "transcript-event") return;
      pipeline.handle((msg as { event: TranscriptEvent }).event);
    };
    browser.runtime.onMessage.addListener(onMessage);
    return () => browser.runtime.onMessage.removeListener(onMessage);
  }, [pipeline]);

  // A new spoken or dubbing language makes queued speech outdated.
  useEffect(() => {
    pipeline.configure(spokenLanguage, settings.language);
    if (enabledRef.current) post({ type: "clear" });
  }, [pipeline, post, spokenLanguage, settings.language]);

  // A new accent applies live while dubbing.
  useEffect(() => {
    if (enabled) post({ type: "enable", language: settings.language, accent: settings.accent });
  }, [enabled, post, settings.language, settings.accent]);

  // The pair we'd translate from: the chosen spoken language, or with "Detect", the language of
  // the phrase that just failed, else the one the captions have detected so far.
  const detected = detectedLanguage(snap);
  const source = spokenLanguage !== AUTO_LANGUAGE ? spokenLanguage : issue?.source || detected;
  const pair = useTranslatorPair(source, settings.language);

  // Once the pair is ready (downloaded here or anywhere else), clear its notice and dub the
  // phrase that was waiting, so dubbing picks up without another toggle.
  const pairReady = pair.status.kind === "ready";
  useEffect(() => {
    if (!pairReady || !issue || issue.kind !== "download") return;
    if (translatorCode(issue.source) !== pair.source || translatorCode(issue.target) !== pair.target) return;
    setIssue(null);
    pipeline.retryFailed();
  }, [pairReady, issue, pair.source, pair.target, pipeline]);

  // The session ended or dubbing failed for good: reflect it here.
  useEffect(() => {
    if (enabled && snap.dub.status === "unavailable") pipeline.stop();
  }, [enabled, pipeline, snap.dub.status]);

  /** Call from the click handler: a translator download only starts during a user gesture. */
  const setDubbing = useCallback(
    (on: boolean) => {
      if (on) {
        if (!portRef.current) return;
        // This click is the gesture Chrome needs to download a missing language.
        if (pair.status.kind === "download" || pair.status.kind === "checking") void pair.download();
        setIssue(null);
        pipeline.start();
        setEnabled(true);
      } else {
        pipeline.stop();
        post({ type: "disable" });
        setEnabled(false);
      }
    },
    [pipeline, post, pair],
  );

  /** Start again after dubbing gave up (`enabled` is still true, so the effect above won't). */
  const retry = useCallback(() => {
    pipeline.stop();
    post({ type: "disable" });
    setIssue(null);
    pipeline.start();
    post({ type: "enable", language: settings.language, accent: settings.accent });
  }, [pipeline, post, settings.language, settings.accent]);

  return {
    settings,
    setSettings,
    enabled: enabled && capturing,
    setDubbing,
    retry,
    issue,
    state: snap.dub,
    /** Whether the language pair is on this device, and its one-time download (call from a click). */
    pair: pair.status,
    pairSource: pair.source,
    downloadPair: pair.download,
  };
}

/** The spoken language the captions detected most recently, if any ("Detect" only). */
export function detectedLanguage(snap: SessionSnapshot): string | null {
  const t = snap.transcript;
  if (t.caption.language) return t.caption.language;
  for (let i = t.lines.length - 1; i >= 0; i--) {
    const language = t.lines[i]!.language;
    if (language) return language;
  }
  return null;
}
