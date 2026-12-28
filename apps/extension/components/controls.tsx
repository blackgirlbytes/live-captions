import type { ReactNode } from "react";
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, GearIcon } from "@heard/shared/react";
import type { ExtensionMessages } from "@/i18n";
import { Wordmark } from "@/components/Logo";

/** Logo, Start/Stop for the whole session, and settings. Same place in the popup and side panel. */
export function Header({
  t,
  running,
  pending,
  startDisabled = false,
  onStop,
  onStart,
  onSettings,
}: {
  t: ExtensionMessages;
  running: boolean;
  pending: boolean;
  startDisabled?: boolean;
  onStop: () => void;
  /** Omit to leave starting to a bigger button elsewhere. */
  onStart?: () => void;
  onSettings: () => void;
}) {
  const button = "h-9 shrink-0 rounded-lg px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50";
  return (
    <header className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <Wordmark />
      </div>
      {running ? (
        <button type="button" data-testid="stop" onClick={onStop} disabled={pending} className={`${button} bg-ink-700 text-ink-100 hover:bg-ink-600`}>
          {t.controls.stop}
        </button>
      ) : (
        onStart && (
          <button type="button" data-testid="start" onClick={onStart} disabled={pending || startDisabled} className={`${button} bg-accent text-accent-ink hover:bg-accent-strong`}>
            {pending ? t.controls.starting : t.controls.start}
          </button>
        )
      )}
      <button
        type="button"
        data-testid="settings"
        onClick={onSettings}
        aria-label={t.controls.settings}
        title={t.controls.settings}
        className="-mr-2 grid size-9 shrink-0 place-items-center rounded-lg text-ink-300 hover:bg-ink-800 hover:text-ink-100 focus-visible:outline-2 focus-visible:outline-accent"
      >
        <GearIcon size={20} />
      </button>
    </header>
  );
}

export function PageTitle({ children, onBack, t }: { children: ReactNode; onBack: () => void; t: ExtensionMessages }) {
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        data-testid="back"
        onClick={onBack}
        aria-label={t.controls.back}
        title={t.controls.back}
        className="-ml-2 grid size-8 shrink-0 place-items-center rounded-lg text-ink-300 hover:bg-ink-800 hover:text-ink-100 focus-visible:outline-2 focus-visible:outline-accent"
      >
        <ChevronLeftIcon size={18} />
      </button>
      <h1 className="text-lg font-semibold tracking-tight text-ink-100">{children}</h1>
    </div>
  );
}

const ROW = "flex min-h-9 w-full items-center gap-3 rounded-lg text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-40";

/** A row that goes somewhere else. */
export function LinkRow({
  label,
  value,
  strong = false,
  onClick,
  testId,
}: {
  label: string;
  value?: string;
  strong?: boolean;
  onClick: () => void;
  testId?: string;
}) {
  return (
    <button type="button" data-testid={testId} onClick={onClick} className={ROW}>
      <span className={`shrink-0 text-ink-100 ${strong ? "font-semibold" : ""}`}>{label}</span>
      <span className="min-w-0 flex-1 truncate text-right text-ink-300">{value}</span>
      <ChevronRightIcon size={15} className="shrink-0 text-ink-300" />
    </button>
  );
}

/** A row that opens its own controls right below it. */
export function DisclosureRow({
  label,
  value,
  open,
  onToggle,
  controls,
  testId,
}: {
  label: string;
  /** Hidden while open, where the controls show it. */
  value: string;
  open: boolean;
  onToggle: () => void;
  controls: string;
  testId?: string;
}) {
  return (
    <button type="button" data-testid={testId} onClick={onToggle} aria-expanded={open} aria-controls={controls} className={ROW}>
      <span className="shrink-0 font-semibold text-ink-100">{label}</span>
      <span className="min-w-0 flex-1 truncate text-right text-ink-300">{open ? "" : value}</span>
      <ChevronDownIcon size={15} className={`shrink-0 text-ink-300 transition-transform ${open ? "rotate-180" : ""}`} />
    </button>
  );
}

export const PRIMARY_BUTTON =
  "h-11 w-full rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink hover:bg-accent-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-40";
export const SECONDARY_BUTTON =
  "h-11 w-full rounded-xl bg-ink-700 px-4 text-sm font-semibold text-ink-100 hover:bg-ink-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
export const NOTE = "text-xs leading-relaxed text-ink-300";
