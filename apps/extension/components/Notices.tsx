import type { ReactNode } from "react";
import type { ExtensionMessages } from "@/i18n";
import { PRIMARY_BUTTON } from "./controls";

/** Why Heard can't run yet: it needs a Deepgram key. */
export function NeedsKey({ t, children, onAdd }: { t: ExtensionMessages; children: ReactNode; onAdd: () => void }) {
  return (
    <div data-testid="needs-key" className="space-y-3">
      <p className="text-sm leading-relaxed text-ink-300">
        <span className="font-semibold text-ink-100">{t.common.addKeyTitle}</span> {children}
      </p>
      <button type="button" onClick={onAdd} className={PRIMARY_BUTTON}>
        {t.common.addDeepgramKey}
      </button>
    </div>
  );
}

export function ErrorNotice({ error, action, onAction }: { error: string; action?: string | null; onAction: () => void }) {
  return (
    <div role="alert" className="rounded-lg bg-live/10 px-3 py-2 text-xs leading-relaxed text-live">
      <p>{error}</p>
      {action && (
        <button type="button" onClick={onAction} className="mt-1.5 font-semibold underline hover:no-underline">
          {action}
        </button>
      )}
    </div>
  );
}
