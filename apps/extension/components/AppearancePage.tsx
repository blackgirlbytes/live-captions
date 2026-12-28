import { useMemo } from "react";
import { CAPTION_FONT_SIZES, DEFAULT_CAPTION_SETTINGS, EMPTY_CAPTION, type CaptionSettings } from "@heard/shared";
import { CaptionText, Select, type SharedUiLabels } from "@heard/shared/react";
import type { ExtensionMessages } from "@/i18n";
import { PageTitle } from "./controls";

const TEXT_COLORS = ["#ffffff", "#ffe27a", "#9ef0c4", "#a9d4ff"];
const BACKGROUND_OPACITY = { solid: 0.9, translucent: 0.6, none: 0 };
type Background = keyof typeof BACKGROUND_OPACITY;

function backgroundOf(opacity: number): Background {
  if (opacity < 0.03) return "none";
  return opacity < 0.86 ? "translucent" : "solid";
}

/** How captions look, with a preview. Changes apply to the video right away. */
export function AppearancePage({
  settings,
  onChange,
  onBack,
  t,
  ui,
}: {
  settings: CaptionSettings;
  onChange: (next: CaptionSettings) => void;
  onBack: () => void;
  t: ExtensionMessages;
  ui: SharedUiLabels;
}) {
  const a = t.appearance;
  const L = ui.settings;
  const sample = useMemo(() => ({ ...EMPTY_CAPTION, text: a.sample, updatedAt: Date.now() }), [a.sample]);
  const set = (patch: Partial<CaptionSettings>) => onChange({ ...settings, ...patch });
  const sizes = CAPTION_FONT_SIZES.map((size, i) => ({ value: String(size), label: a.sizes[i]! }));
  if (!sizes.some((s) => s.value === String(settings.fontSize))) sizes.push({ value: String(settings.fontSize), label: `${settings.fontSize} px` });

  return (
    <div className="space-y-3">
      <PageTitle onBack={onBack} t={t}>
        {t.controls.appearance}
      </PageTitle>
      <div className="grid min-h-24 place-items-center overflow-hidden rounded-xl bg-linear-to-br from-ink-600 to-ink-800 p-3 [&_div]:box-content">
        <CaptionText caption={sample} settings={{ ...settings, enabled: true, fontSize: Math.min(settings.fontSize, 30) }} fadeAfterMs={2 ** 31 - 1} />
      </div>
      <div className="border-t border-ink-700 pt-2">
        <Select variant="row" label={L.textSize} value={String(settings.fontSize)} onChange={(v) => set({ fontSize: Number(v) })} options={sizes} />
        <Select
          variant="row"
          label={a.font}
          value={settings.fontFamily}
          onChange={(fontFamily) => set({ fontFamily })}
          options={(["sans", "serif", "mono"] as const).map((f) => ({ value: f, label: L.fonts[f] }))}
        />
        <div className="flex min-h-9 items-center justify-between gap-3 text-sm text-ink-100">
          {a.textColor}
          <div className="flex gap-3 pr-1">
            {TEXT_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => set({ textColor: color })}
                aria-label={L.textColor(color)}
                aria-pressed={settings.textColor === color}
                className={`size-5 rounded-full ring-2 ring-offset-2 ring-offset-ink-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent ${
                  settings.textColor === color ? "ring-accent" : "ring-transparent hover:ring-ink-500"
                }`}
                style={{ background: color }}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="border-t border-ink-700 pt-2">
        <Select
          variant="row"
          label={L.background}
          value={backgroundOf(settings.backgroundOpacity)}
          onChange={(b) => set({ backgroundColor: "#000000", backgroundOpacity: BACKGROUND_OPACITY[b] })}
          options={(["solid", "translucent", "none"] as const).map((b) => ({ value: b, label: L.backgrounds[b] }))}
        />
        <label className="block py-1.5 text-sm text-ink-100">
          <span className="flex justify-between">
            {L.opacity}
            <span className="text-ink-300 tabular-nums">{Math.round(settings.backgroundOpacity * 100)}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.backgroundOpacity}
            onChange={(e) => set({ backgroundOpacity: Number(e.target.value) })}
            className="mt-2 block w-full accent-accent"
          />
        </label>
        <Select
          variant="row"
          label={L.lines}
          value={String(settings.maxLines)}
          onChange={(v) => set({ maxLines: Number(v) })}
          options={["1", "2", "3"].map((n) => ({ value: n, label: n }))}
        />
      </div>
      <div className="border-t border-ink-700 pt-2">
        <button
          type="button"
          onClick={() => {
            const { enabled, position, spokenLanguage, captionLanguage } = settings;
            onChange({ ...DEFAULT_CAPTION_SETTINGS, enabled, position, spokenLanguage, captionLanguage });
          }}
          className="min-h-9 rounded-lg text-sm font-semibold text-ink-100 hover:text-accent focus-visible:outline-2 focus-visible:outline-accent"
        >
          {L.reset}
        </button>
      </div>
    </div>
  );
}
