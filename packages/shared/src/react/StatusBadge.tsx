import type { TranscriptionStatus } from "../core/types";
import { DEFAULT_STATUS_BADGE_LABELS, type StatusBadgeLabels } from "./labels";

/**
 * Compact indicator that makes it obvious when audio is being transcribed. "Off" is the default
 * state, so it is only announced to screen readers; the live region stays mounted for the next change.
 */
export function StatusBadge({
  status,
  className = "",
  labels,
}: {
  status: TranscriptionStatus;
  className?: string;
  labels?: Partial<StatusBadgeLabels>;
}) {
  const names = labels?.status ?? DEFAULT_STATUS_BADGE_LABELS.status;
  const aria = labels?.aria ?? DEFAULT_STATUS_BADGE_LABELS.aria;
  return (
    <span
      className={
        status === "idle"
          ? "sr-only"
          : `inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${
              status === "live" || status === "error" ? "bg-live/12 text-live" : "bg-ink-800 text-ink-300"
            } ${className}`
      }
      role="status"
      aria-label={aria(names[status])}
    >
      {names[status]}
    </span>
  );
}
