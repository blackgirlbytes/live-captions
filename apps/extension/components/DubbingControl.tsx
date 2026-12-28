import { useId } from "react";
import { accentsFor, DUB_LANGUAGES, languageName, pickAccent, type CaptionSettings } from "@heard/shared";
import { Select, type SharedUiLabels } from "@heard/shared/react";
import type { ExtensionMessages } from "@/i18n";
import { SpokenLanguageSelect } from "./CaptionsControl";
import { DisclosureRow, NOTE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "./controls";
import type { useDubbing } from "./useDubbing";

/** Live dubbing in the side panel: setup, the language download, then playback. */
export function DubbingControl({
  dubbing,
  capturing,
  settings,
  onSettingsChange,
  open,
  onOpenChange,
  t,
  ui,
}: {
  dubbing: ReturnType<typeof useDubbing>;
  capturing: boolean;
  settings: CaptionSettings;
  onSettingsChange: (next: CaptionSettings) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  t: ExtensionMessages;
  ui: SharedUiLabels;
}) {
  const id = useId();
  const d = t.dubbing;
  const L = ui.dubbing;
  const name = ui.language.languageName ?? languageName;
  const { state, enabled, pair, issue } = dubbing;
  const { language, accent } = dubbing.settings;
  const pairName = dubbing.pairSource ? ui.language.pair(name(dubbing.pairSource), name(language)) : "";
  const accents = accentsFor(language);
  const failed = enabled && state.status === "unavailable";
  const downloading = capturing && pair.kind === "downloading";

  const hearIn = (
    <Select
      variant="row"
      label={L.language}
      value={language}
      onChange={(next) => dubbing.setSettings({ language: next, accent: pickAccent(next, null) })}
      options={DUB_LANGUAGES.map(([code]) => ({ value: code, label: name(code) }))}
    />
  );
  const accentSelect = accents.length > 0 && (
    <Select
      variant="row"
      label={L.accent}
      value={pickAccent(language, accent)}
      onChange={(next) => dubbing.setSettings({ language, accent: next })}
      options={accents.map((code) => ({ value: code, label: L.regionName?.(code) ?? regionName(code) }))}
    />
  );
  const playback = (
    <p className="flex justify-between gap-3 text-xs text-ink-300" role="status">
      <span className={state.status === "playing" ? "text-accent" : ""}>{state.status === "reconnecting" ? d.reconnecting : L.status[state.status]}</span>
      {state.delayMs !== null && <span className="tabular-nums">{L.delay(state.delayMs / 1000)}</span>}
    </p>
  );
  // Must run in the click: Chrome only downloads a language during a user gesture.
  const downloadButton = (
    <button type="button" data-testid="dub-download" onClick={() => void dubbing.downloadPair()} className={PRIMARY_BUTTON}>
      {d.download}
    </button>
  );
  const progress = pair.kind === "downloading" && (
    <div role="status" className="space-y-2 pb-1">
      <p className="flex justify-between gap-3 text-sm text-ink-300">
        {d.downloading(pairName)}
        <span className="tabular-nums">{Math.round(pair.progress * 100)}%</span>
      </p>
      <div className="h-1 overflow-hidden rounded-full bg-ink-600">
        <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${Math.round(pair.progress * 100)}%` }} />
      </div>
    </div>
  );

  const body = () => {
    if (!capturing) {
      return (
        <>
          {hearIn}
          {accentSelect}
          <p className={NOTE}>{d.needsHeard}</p>
        </>
      );
    }
    if (failed) {
      return (
        <>
          <p role="alert" className={NOTE}>
            {L.failed(state.error ?? "")}
          </p>
          <button type="button" data-testid="dub-retry" onClick={dubbing.retry} className={SECONDARY_BUTTON}>
            {d.retry}
          </button>
        </>
      );
    }
    if (enabled) {
      return (
        <>
          {state.status !== "reconnecting" && (
            <>
              {hearIn}
              {accentSelect}
            </>
          )}
          {playback}
          {pair.kind === "download" && (
            <>
              <p className={NOTE}>{d.needsDownload(pairName)}</p>
              {downloadButton}
            </>
          )}
          {progress}
          {pair.kind === "unsupported" && <p className={NOTE}>{d.unsupported(pairName)}</p>}
          {issue?.kind === "failed" && <p className={NOTE}>{L.translateIssue(ui.language.pair(name(issue.source), name(issue.target)))}</p>}
          <button type="button" data-testid="dub-stop" onClick={() => dubbing.setDubbing(false)} className={SECONDARY_BUTTON}>
            {d.stop}
          </button>
        </>
      );
    }
    switch (pair.kind) {
      case "downloading":
        return progress;
      case "unknown":
        return (
          <>
            <p role="status" className="text-sm text-ink-300">
              {d.listening}
            </p>
            <SpokenLanguageSelect settings={settings} onChange={onSettingsChange} t={t} ui={ui} />
            {hearIn}
          </>
        );
      case "unsupported":
      case "no-api":
        return (
          <>
            <p className="text-sm text-ink-300">{pair.kind === "no-api" ? ui.language.noApi : d.unsupported(pairName)}</p>
            {pair.kind === "unsupported" && (
              <>
                {/* Detection can mistake a language, so it can be corrected here. */}
                <SpokenLanguageSelect settings={settings} onChange={onSettingsChange} t={t} ui={ui} />
                {hearIn}
              </>
            )}
          </>
        );
      default:
        return (
          <>
            {hearIn}
            {accentSelect}
            {pair.kind === "download" ? (
              <>
                <p className={NOTE}>{d.needsDownload(pairName)}</p>
                {downloadButton}
                <p className={NOTE}>{d.cost}</p>
              </>
            ) : (
              <>
                {pair.kind === "ready" && <p className="text-xs text-ok">{d.ready(pairName)}</p>}
                <p className={NOTE}>{d.cost}</p>
                <button
                  type="button"
                  data-testid="dub-start"
                  disabled={pair.kind === "checking"}
                  onClick={() => dubbing.setDubbing(true)}
                  className={PRIMARY_BUTTON}
                >
                  {d.start}
                </button>
              </>
            )}
          </>
        );
    }
  };

  return (
    <div className={open ? "-mx-4 bg-ink-850 px-4 py-2" : ""}>
      <DisclosureRow
        label={L.title}
        value={enabled ? name(language) : L.status.off}
        open={open}
        onToggle={() => onOpenChange(!open)}
        controls={`${id}-body`}
        testId="dubbing"
      />
      {open && (
        <div id={`${id}-body`} className="space-y-2 pb-1">
          {body()}
        </div>
      )}
      {!open && enabled && <div className="pb-1">{failed ? <p className="text-xs text-live">{L.status.unavailable}</p> : playback}</div>}
      {!open && downloading && progress}
    </div>
  );
}

function regionName(code: string): string {
  return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
}
