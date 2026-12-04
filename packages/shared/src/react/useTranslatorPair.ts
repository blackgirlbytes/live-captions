import { useCallback, useEffect, useState } from "react";
import { hasTranslator, onTranslatorReady, prepareTranslator, translatorAvailability, translatorCode } from "../core/translate";

/**
 * Whether Chrome can translate a language pair on this device right now.
 * `unknown`: no source language yet (e.g. "Detect" before anything was heard).
 * `same`: nothing to translate.
 */
export type TranslatorPairStatus =
  | { kind: "unknown" }
  | { kind: "same" }
  | { kind: "checking" }
  | { kind: "ready" }
  | { kind: "download" }
  | { kind: "downloading"; progress: number }
  | { kind: "unsupported" }
  | { kind: "no-api" };

/**
 * Follows a language pair's readiness and offers its one-time download. `download` must be
 * called from a click or change handler: Chrome only downloads a model during a user gesture.
 * It resolves true once the pair is ready.
 */
export function useTranslatorPair(source: string | null, target: string | null) {
  const s = source ? translatorCode(source) : null;
  const t = target ? translatorCode(target) : null;
  const [status, setStatus] = useState<TranslatorPairStatus>({ kind: "unknown" });

  useEffect(() => {
    let alive = true;
    if (!s || !t) return setStatus({ kind: "unknown" });
    if (s === t) return setStatus({ kind: "same" });
    if (!hasTranslator()) return setStatus({ kind: "no-api" });
    setStatus((cur) => (cur.kind === "downloading" ? cur : { kind: "checking" }));
    void translatorAvailability(s, t).then((a) => {
      if (!alive) return;
      setStatus((cur) => {
        if (cur.kind === "downloading" && (a === "downloadable" || a === "downloading")) return cur;
        if (a === "available") return { kind: "ready" };
        if (a === "unavailable") return { kind: "unsupported" };
        if (a === "no-api") return { kind: "no-api" };
        return { kind: "download" };
      });
    });
    // A download started anywhere else (caption settings, another notice) counts too.
    const off = onTranslatorReady((rs, rt) => {
      if (alive && rs === s && rt === t) setStatus({ kind: "ready" });
    });
    return () => {
      alive = false;
      off();
    };
  }, [s, t]);

  const download = useCallback(async (): Promise<boolean> => {
    if (!s || !t || s === t || !hasTranslator()) return false;
    setStatus({ kind: "downloading", progress: 0 });
    const ok = await prepareTranslator(s, t, (p) => setStatus({ kind: "downloading", progress: p }));
    if (ok) setStatus({ kind: "ready" });
    else {
      // Ask Chrome again rather than guess: the pair may be unsupported, or the download may
      // just need another try.
      const a = await translatorAvailability(s, t);
      setStatus(a === "unavailable" ? { kind: "unsupported" } : a === "available" ? { kind: "ready" } : { kind: "download" });
    }
    return ok;
  }, [s, t]);

  return { status, download, source: s, target: t };
}
