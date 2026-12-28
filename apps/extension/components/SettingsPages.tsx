import { useEffect, useRef, useState, type FormEvent } from "react";
import { browser } from "wxt/browser";
import { isLocale, LOCALES, LOCALE_NAMES, looksLikeDeepgramKey, verifyDeepgramKey, type Locale } from "@heard/shared";
import { ChevronDownIcon, Select } from "@heard/shared/react";
import type { ExtensionMessages } from "@/i18n";
import { DEFAULT_HEARD_URL, STORAGE_KEYS, type ServerStatus } from "@/utils/config";
import { normalizeServerUrl } from "@/utils/server-url";
import { useServerUrl } from "./hooks";
import { LinkRow, NOTE, PageTitle } from "./controls";

const DEEPGRAM_CONSOLE_URL = "https://console.deepgram.com/";

/** Things you set once: interface language, Deepgram key and server. */
export function SettingsPage({
  t,
  setting,
  auto,
  onLanguageChange,
  hasKey,
  serverUrl,
  onKey,
  onServer,
  onBack,
}: {
  t: ExtensionMessages;
  setting: Locale | "" | null;
  auto: Locale;
  onLanguageChange: (value: Locale | "") => void;
  hasKey: boolean;
  serverUrl: string | null;
  onKey: () => void;
  onServer: () => void;
  onBack: () => void;
}) {
  return (
    <div className="space-y-3">
      <PageTitle onBack={onBack} t={t}>
        {t.controls.settings}
      </PageTitle>
      <div className="border-t border-ink-700 pt-2">
        {setting !== null && (
          <Select
            variant="row"
            label={t.interface.title}
            value={setting}
            onChange={(v) => onLanguageChange(isLocale(v) ? v : "")}
            options={[
              { value: "", label: t.interface.auto(LOCALE_NAMES[auto]), short: LOCALE_NAMES[auto] },
              ...LOCALES.map((l) => ({ value: l, label: LOCALE_NAMES[l], lang: l })),
            ]}
          />
        )}
        <LinkRow testId="open-key" label={t.key.title} value={hasKey ? t.settings.manage : t.settings.add} onClick={onKey} />
        <LinkRow testId="open-server" label={t.settings.server} value={serverUrl ? serverName(serverUrl, t) : ""} onClick={onServer} />
      </div>
      <p className={`border-t border-ink-700 pt-3 ${NOTE}`}>{t.common.privacy}</p>
    </div>
  );
}

function serverName(url: string, t: ExtensionMessages): string {
  const { hostname } = new URL(url);
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]" ? t.settings.local : hostname;
}

export function KeySection({
  masked,
  serverUrl,
  serverStatus,
  onRecheck,
  capturing,
  t,
}: {
  t: ExtensionMessages;
  masked: string | null;
  serverUrl: string | null;
  serverStatus: ServerStatus | "checking" | null;
  onRecheck: () => void;
  capturing: boolean;
}) {
  const [value, setValue] = useState("");
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [expanded, setExpanded] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const key = value.trim();
    if (!key) {
      setMessage({ ok: false, text: t.key.empty });
      return;
    }
    if (!looksLikeDeepgramKey(key)) {
      setMessage({ ok: false, text: t.key.malformed });
      return;
    }
    setBusy(true);
    setMessage(null);
    const result = await verifyDeepgramKey(key);
    setBusy(false);
    if (result === "rejected") {
      setMessage({ ok: false, text: t.key.rejected });
      return;
    }
    if (result === "offline") {
      setMessage({ ok: false, text: t.key.offline });
      return;
    }
    await browser.storage.local.set({ [STORAGE_KEYS.deepgramKey]: key });
    setValue("");
    setReveal(false);
    setMessage({ ok: true, text: capturing ? t.key.savedNext : t.key.saved });
  };

  const forget = async () => {
    await browser.storage.local.remove(STORAGE_KEYS.deepgramKey);
    setMessage({ ok: true, text: t.key.removed });
    onRecheck();
  };

  const status = (() => {
    if (masked) return t.key.using(masked);
    const where = serverUrl ?? DEFAULT_HEARD_URL;
    if (serverStatus === "unreachable") return t.key.unreachable(where);
    if (serverStatus === "no_server_key") return t.key.noServerKey(where);
    if (serverStatus === "checking") return t.key.checking(where);
    return t.key.usingServer(where);
  })();
  const statusOk = Boolean(masked) || serverStatus === "ready" || serverStatus === "unknown";
  const optional = !masked && statusOk;
  const showForm = !optional || expanded;

  return (
    <section>
      <p
        data-testid="key-status"
        className="flex items-start gap-2.5 rounded-lg bg-ink-850 px-3 py-2.5 text-sm leading-snug text-ink-100 ring-1 ring-ink-700"
      >
        <span aria-hidden="true" className={`mt-1.5 size-2 shrink-0 rounded-full ${statusOk ? "bg-ok" : "bg-accent"}`} />
        <span className="min-w-0 break-words">{status}</span>
      </p>
      {optional && (
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          aria-expanded={expanded}
          aria-controls="key-form"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:text-accent-strong"
        >
          {t.key.useOwn}
          <ChevronDownIcon size={14} className={`transition-transform ${expanded ? "rotate-180" : ""}`} />
        </button>
      )}
      {showForm && (
      <div id="key-form" className="mt-4 space-y-4">
      <p className="text-sm leading-relaxed text-ink-300">
        {t.key.introBefore}
        <a href={DEEPGRAM_CONSOLE_URL} target="_blank" rel="noreferrer" className="font-medium text-accent hover:underline">
          console.deepgram.com
        </a>
        {t.key.introAfter}
      </p>
      <form onSubmit={save} className="space-y-3">
        <label className="block text-sm font-medium text-ink-200" htmlFor="deepgram-key">
          {t.key.label}
        </label>
        <div className="flex gap-2">
          <input
            ref={inputRef}
            id="deepgram-key"
            type={reveal ? "text" : "password"}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setMessage(null);
            }}
            placeholder={masked ? t.key.placeholderReplace : t.key.placeholder}
            autoComplete="off"
            spellCheck={false}
            className="h-10 min-w-0 flex-1 rounded-lg bg-ink-850 px-3 font-mono text-sm text-ink-100 ring-1 ring-ink-600 placeholder:font-sans placeholder:text-ink-400 focus:ring-2 focus:ring-accent focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setReveal((r) => !r)}
            aria-pressed={reveal}
            aria-controls="deepgram-key"
            className="h-10 shrink-0 rounded-lg px-3 text-sm font-medium text-ink-200 ring-1 ring-ink-600 hover:bg-ink-800 hover:text-ink-100"
          >
            {reveal ? t.key.hide : t.key.show}
          </button>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={busy}
            className="h-10 rounded-lg bg-accent px-4 text-sm font-semibold text-accent-ink hover:bg-accent-strong disabled:opacity-50"
          >
            {busy ? t.key.verifying : t.key.save}
          </button>
          {masked && (
            <button type="button" onClick={() => void forget()} className="text-sm text-ink-300 hover:text-ink-100 hover:underline">
              {t.key.forget}
            </button>
          )}
        </div>
      </form>
      <p className="text-xs leading-relaxed text-ink-400">{t.key.privacy}</p>
      </div>
      )}
      {message && (
        <p role={message.ok ? "status" : "alert"} data-testid="key-message" className={`mt-3 text-sm leading-relaxed ${message.ok ? "text-ok" : "text-live"}`}>
          {message.text}
        </p>
      )}
    </section>
  );
}

export function ServerUrlSection({ usingUserKey, t }: { usingUserKey: boolean; t: ExtensionMessages }) {
  const current = useServerUrl();
  const [value, setValue] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (current) setValue(current);
  }, [current]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const normalized = normalizeServerUrl(value);
    if (!normalized) {
      setMessage({ ok: false, text: t.server.invalid });
      return;
    }
    await browser.storage.local.set({ [STORAGE_KEYS.serverUrl]: normalized });
    setMessage({ ok: true, text: t.server.saved });
  };

  const reset = async () => {
    await browser.storage.local.remove(STORAGE_KEYS.serverUrl);
    setMessage({ ok: true, text: t.server.resetDone });
  };

  const customUrl = current !== null && current !== DEFAULT_HEARD_URL;

  return (
    <section>
      <p className="mb-4 text-sm leading-relaxed text-ink-300">
        {usingUserKey ? t.server.unused : t.server.about}
      </p>
      <form onSubmit={save} className="flex gap-2">
        <label className="sr-only" htmlFor="server-url">
          {t.server.label}
        </label>
        <input
          id="server-url"
          type="url"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setMessage(null);
          }}
          placeholder={DEFAULT_HEARD_URL}
          spellCheck={false}
          className="h-10 min-w-0 flex-1 rounded-lg bg-ink-850 px-3 font-mono text-sm text-ink-100 ring-1 ring-ink-600 placeholder:text-ink-400 focus:ring-2 focus:ring-accent focus:outline-none"
        />
        <button type="submit" className="h-10 rounded-lg bg-ink-700 px-4 text-sm font-medium text-ink-100 hover:bg-ink-600">
          {t.server.save}
        </button>
      </form>
      <div className="mt-2.5 flex min-h-5 items-center justify-between gap-2 text-sm">
        <span className={message ? (message.ok ? "text-ok" : "text-live") : "text-ink-400"}>
          {message?.text ?? (customUrl && t.server.defaultIs(DEFAULT_HEARD_URL))}
        </span>
        {customUrl && (
          <button type="button" onClick={() => void reset()} className="shrink-0 text-ink-300 hover:text-ink-100 hover:underline">
            {t.server.reset}
          </button>
        )}
      </div>
      {!usingUserKey && current && (
        <a href={current} target="_blank" rel="noreferrer" className="mt-4 inline-block text-sm font-semibold text-accent hover:underline">
          {t.settings.openWeb}
        </a>
      )}
    </section>
  );
}
