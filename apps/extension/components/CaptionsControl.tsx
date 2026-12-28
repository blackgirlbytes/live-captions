import { useId, useState } from "react";
import { AUTO_LANGUAGE, CAPTION_LANGUAGES, languageName, prepareTranslator, SPOKEN_LANGUAGES, translatorCode, type CaptionSettings } from "@heard/shared";
import { CheckIcon, ChevronRightIcon, Select, type SharedUiLabels } from "@heard/shared/react";
import type { ExtensionMessages } from "@/i18n";
import { DisclosureRow, LinkRow, NOTE } from "./controls";

const OFF = "off";
const FOLLOW = "follow";
/** The spoken language, untranslated (how CaptionSettings stores it). */
const ORIGINAL = "";

export function SpokenLanguageSelect({
  settings,
  onChange,
  t,
  ui,
}: {
  settings: CaptionSettings;
  onChange: (next: CaptionSettings) => void;
  t: ExtensionMessages;
  ui: SharedUiLabels;
}) {
  const name = ui.language.languageName ?? languageName;
  return (
    <Select
      variant="row"
      label={t.controls.spoken}
      value={settings.spokenLanguage}
      onChange={(spokenLanguage) => onChange({ ...settings, spokenLanguage })}
      options={[{ value: AUTO_LANGUAGE, label: ui.language.detect }, ...SPOKEN_LANGUAGES.map(([code]) => ({ value: code, label: name(code) }))]}
    />
  );
}

/**
 * Whether captions show on the video, and in which language. "Off" only hides the caption box:
 * the transcript, dubbing and profanity filter keep going.
 */
export function CaptionsControl({
  settings,
  onChange,
  boxHidden,
  onShowBox,
  dubLanguage,
  follow,
  onFollowChange,
  source,
  locale,
  onTranslate,
  onAppearance,
  t,
  ui,
}: {
  settings: CaptionSettings;
  onChange: (next: CaptionSettings) => void;
  /** The user closed the caption box on the page. */
  boxHidden: boolean;
  onShowBox: () => void;
  /** Live dubbing's language while it's on. */
  dubLanguage: string | null;
  follow: boolean;
  onFollowChange: (follow: boolean) => void;
  /** The language being spoken, when known. Set only where Chrome can translate (the side panel). */
  source?: string | null;
  locale: string;
  /** Runs inside the click when captions need translating. */
  onTranslate?: () => void;
  /** Adds a link to the appearance page among these controls. */
  onAppearance?: () => void;
  t: ExtensionMessages;
  ui: SharedUiLabels;
}) {
  const c = t.controls;
  const id = useId();
  const name = ui.language.languageName ?? languageName;
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState(false);
  const [download, setDownload] = useState<{ pair: string; progress: number } | null>(null);

  const following = dubLanguage !== null && follow;
  const value = !settings.enabled || boxHidden ? OFF : following ? FOLLOW : settings.captionLanguage;
  const valueName = value === OFF ? c.off : value === FOLLOW ? c.followDub : value === ORIGINAL ? c.original : name(value);

  const all = CAPTION_LANGUAGES.map(([code]) => code);
  // The languages this person most likely wants; the rest are behind "More languages".
  const likely = [...new Set([settings.captionLanguage, dubLanguage, translatorCode(locale), "en", "es"])].filter((l): l is string => Boolean(l) && all.includes(l!));
  const languages = more ? all : likely.slice(0, 3);

  const pick = (next: string) => {
    setOpen(false);
    setMore(false);
    if (next === OFF) return onChange({ ...settings, enabled: false });
    if (next === FOLLOW) {
      onFollowChange(true);
      if (!settings.enabled) onChange({ ...settings, enabled: true });
    } else {
      if (dubLanguage) onFollowChange(false);
      onChange({ ...settings, enabled: true, captionLanguage: next });
      if (next !== ORIGINAL) {
        onTranslate?.();
        // Chrome only downloads a language during a click, so ask for it now.
        if (source && translatorCode(source) !== translatorCode(next)) {
          const pair = ui.language.pair(name(source), name(next));
          void prepareTranslator(source, next, (progress) => setDownload({ pair, progress })).finally(() => setDownload(null));
        }
      }
    }
    if (boxHidden) onShowBox();
  };

  const option = (v: string, label: string) => (
    <button
      key={v || "original"}
      type="button"
      aria-pressed={value === v}
      onClick={() => pick(v)}
      className={`flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-left hover:bg-ink-700 focus-visible:outline-2 focus-visible:outline-accent ${
        value === v ? "font-medium text-accent" : "text-ink-100"
      }`}
    >
      <span className="w-4 shrink-0">{value === v && <CheckIcon size={16} />}</span>
      {label}
    </button>
  );

  return (
    <div>
      <DisclosureRow label={c.captions} value={valueName} open={open} onToggle={() => setOpen(!open)} controls={`${id}-body`} testId="captions" />
      {open && (
        <div id={`${id}-body`} className="mb-2 space-y-2 text-sm">
          <div role="group" aria-label={c.captions} className="heard-scroll max-h-72 overflow-y-auto rounded-xl bg-ink-800 p-1">
            {option(OFF, c.off)}
            {dubLanguage && option(FOLLOW, c.followDubIn(name(dubLanguage)))}
            {option(ORIGINAL, c.original)}
            {languages.map((l) => option(l, name(l)))}
            {!more && (
              <button
                type="button"
                data-testid="more-languages"
                onClick={() => setMore(true)}
                className="mt-1 flex min-h-9 w-full items-center gap-2 rounded-lg border-t border-ink-700 px-2 text-left text-ink-100 hover:bg-ink-700 focus-visible:outline-2 focus-visible:outline-accent"
              >
                <span className="w-4 shrink-0" />
                <span className="flex-1">{c.moreLanguages}</span>
                <ChevronRightIcon size={15} className="text-ink-300" />
              </button>
            )}
          </div>
          {(dubLanguage || onTranslate) && <p className={NOTE}>{dubLanguage ? c.followNote : c.needsPanel}</p>}
          <SpokenLanguageSelect settings={settings} onChange={onChange} t={t} ui={ui} />
          {onAppearance && <LinkRow label={c.appearance} onClick={onAppearance} testId="appearance" />}
        </div>
      )}
      {download && (
        <p role="status" className={`mb-2 ${NOTE}`}>
          {ui.language.downloading(download.pair, Math.round(download.progress * 100))}
        </p>
      )}
    </div>
  );
}
