import { useId } from "react";
import type { ExtensionMessages } from "@/i18n";
import { useSilenceSwears } from "./hooks";
import { NOTE } from "./controls";

/** Turns silencing of swear words on or off, for this capture and later ones. */
export function ProfanityFilter({ t }: { t: ExtensionMessages }) {
  const [on, setOn] = useSilenceSwears();
  const id = useId();
  return (
    <div>
      <div className="flex min-h-9 items-center justify-between gap-3">
        <span id={`${id}-title`} className="text-sm font-semibold text-ink-100">
          {t.swears.title}
        </span>
        <button
          type="button"
          role="switch"
          data-testid="swear-toggle"
          aria-checked={on === true}
          aria-labelledby={`${id}-title`}
          aria-describedby={on ? `${id}-note` : undefined}
          disabled={on === null}
          onClick={() => setOn(!on)}
          className={`relative h-6 w-10 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
            on ? "bg-accent" : "bg-ink-500"
          }`}
        >
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${on ? "left-4.5" : "left-0.5"}`} />
        </button>
      </div>
      {on && (
        <p id={`${id}-note`} className={`mt-1 mb-2 ${NOTE}`}>
          {t.swears.note}
        </p>
      )}
    </div>
  );
}
