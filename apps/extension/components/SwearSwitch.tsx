import { useId } from "react";
import { useI18n } from "./useI18n";
import { useSilenceSwears } from "./hooks";

/** Turns silencing of swear words on or off, for this capture and later ones. */
export function SwearSwitch({ titleClassName = "text-sm font-semibold text-ink-100" }: { titleClassName?: string }) {
  const { t } = useI18n();
  const [on, setOn] = useSilenceSwears();
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p id={`${id}-title`} className={titleClassName}>
          {t.swears.title}
        </p>
        <p id={`${id}-note`} className="mt-0.5 text-xs leading-relaxed text-ink-300">
          {t.swears.note}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        data-testid="swear-toggle"
        aria-checked={on === true}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-note`}
        disabled={on === null}
        onClick={() => setOn(!on)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
          on ? "bg-accent" : "bg-ink-600"
        }`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-5.5" : "left-0.5"}`} />
      </button>
    </div>
  );
}
