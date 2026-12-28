import { useEffect, useRef, useState } from "react";
import { downloadTranscript, toPlainText, type ExportFormat } from "../core/format";
import type { TranscriptLine } from "../core/types";
import { DEFAULT_TRANSCRIPT_TOOLBAR_LABELS, type TranscriptToolbarLabels } from "./labels";
import { CheckIcon, CloseIcon, CopyIcon, DownloadIcon, SearchIcon } from "./icons";

export interface TranscriptToolbarProps {
  lines: TranscriptLine[];
  query: string;
  onQueryChange: (q: string) => void;
  /** Base file name for downloads (e.g. the video title). */
  fileName?: string;
  /** Shown as a heading beside copy and download, with the search box and format list full width below. */
  title?: string;
  className?: string;
  /** UI words; English by default. */
  labels?: Partial<TranscriptToolbarLabels>;
}

/** Search box + copy + download (TXT / SRT / VTT). All actions work on the in-memory transcript. */
export function TranscriptToolbar({ lines, query, onQueryChange, fileName = "transcript", title, className = "", labels }: TranscriptToolbarProps) {
  const L = { ...DEFAULT_TRANSCRIPT_TOOLBAR_LABELS, ...labels };
  const [copied, setCopied] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const empty = lines.length === 0;
  const matches = query.trim() ? lines.filter((l) => l.text.toLowerCase().includes(query.trim().toLowerCase())).length : null;

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [menuOpen]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(toPlainText(lines));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard denied */
    }
  };

  const download = (format: ExportFormat) => {
    downloadTranscript(lines, format, fileName);
    setMenuOpen(false);
  };

  const btn =
    "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-2.5 text-sm text-ink-300 transition-colors hover:bg-ink-800 hover:text-ink-100 disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent";

  const search = (
    <label className="relative flex min-w-0 flex-1 items-center">
      <span className="sr-only">{L.search}</span>
      <SearchIcon size={title ? 17 : 15} className={`pointer-events-none absolute left-3 ${title ? "text-ink-300" : "text-ink-500"}`} />
      <input
        type="search"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder={L.search}
        className={`w-full min-w-0 rounded-lg text-sm text-ink-100 focus:ring-accent focus:outline-none [&::-webkit-search-cancel-button]:hidden ${
          title ? "h-10 bg-ink-800 pr-10 pl-10 placeholder:text-ink-300 focus:ring-2" : "h-9 bg-ink-850 pr-16 pl-9 ring-1 ring-ink-700 placeholder:text-ink-500"
        }`}
      />
      {query && (
        <span className="absolute right-2 flex items-center gap-1">
          {!title && <span className="text-xs tabular-nums text-ink-500">{matches}</span>}
          <button type="button" onClick={() => onQueryChange("")} className="rounded p-1 text-ink-400 hover:text-ink-100" aria-label={L.clearSearch}>
            <CloseIcon size={title ? 17 : 13} />
          </button>
        </span>
      )}
    </label>
  );
  const copyButton = (
    <button type="button" className={btn} onClick={copy} disabled={empty} title={L.copy} aria-label={L.copy}>
      {copied ? <CheckIcon size={title ? 18 : 16} className="text-ok" /> : <CopyIcon size={title ? 18 : 16} />}
    </button>
  );
  const downloadButton = (
    <button
      type="button"
      className={btn}
      onClick={() => setMenuOpen((o) => !o)}
      disabled={empty}
      aria-haspopup="menu"
      aria-expanded={menuOpen}
      title={L.download}
      aria-label={L.download}
    >
      <DownloadIcon size={title ? 18 : 16} />
    </button>
  );
  const menu = menuOpen && (
    <div
      role="menu"
      className={title ? "mb-3 rounded-xl bg-ink-800 p-1" : "absolute right-0 top-11 z-20 w-48 overflow-hidden rounded-xl bg-ink-800 p-1 shadow-2xl ring-1 ring-ink-600"}
    >
      {(["txt", "srt", "vtt"] as const).map((fmt) => [fmt, ...L.formats[fmt]] as const).map(([fmt, label, hint]) => (
        <button
          key={fmt}
          role="menuitem"
          type="button"
          onClick={() => download(fmt)}
          className="flex w-full items-baseline justify-between rounded-lg px-3 py-2 text-left text-sm text-ink-100 hover:bg-ink-700"
        >
          {label}
          <span className={`text-xs ${title ? "text-ink-300" : "text-ink-400"}`}>{title ? `.${fmt}` : hint}</span>
        </button>
      ))}
    </div>
  );

  if (title) {
    return (
      <div className={className} ref={menuRef}>
        <div className="mb-2 flex items-center">
          <h2 className="flex-1 text-lg font-semibold tracking-tight text-ink-100">{title}</h2>
          {copyButton}
          <span className="-mr-2.5 inline-flex">{downloadButton}</span>
        </div>
        {menu}
        <div className="flex">{search}</div>
      </div>
    );
  }
  return (
    <div className={`flex items-center gap-1.5 ${className}`}>
      {search}
      {copyButton}
      <div className="relative" ref={menuRef}>
        {downloadButton}
        {menu}
      </div>
    </div>
  );
}
