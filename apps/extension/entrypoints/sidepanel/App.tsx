import { useEffect, useState } from "react";
import { browser } from "wxt/browser";
import { AUTO_LANGUAGE } from "@heard/shared";
import { TranscriptToolbar, TranscriptView, TranslationNotice } from "@heard/shared/react";
import { AppearancePage } from "@/components/AppearancePage";
import { CaptionsControl } from "@/components/CaptionsControl";
import { Header, NOTE, PageTitle } from "@/components/controls";
import { DubbingControl } from "@/components/DubbingControl";
import {
  needsKey,
  useActiveTab,
  useCaptionSettings,
  useCaptionsFollowDub,
  useCommands,
  useServerStatus,
  useServerUrl,
  useSession,
  useUserKey,
} from "@/components/hooks";
import { ErrorNotice, NeedsKey } from "@/components/Notices";
import { KeySection, ServerUrlSection, SettingsPage } from "@/components/SettingsPages";
import { detectedLanguage, useDubbing } from "@/components/useDubbing";
import { useI18n } from "@/components/useI18n";
import { restrictedReason, SESSION_KEYS, SIDEPANEL_VIEW_REQUEST_TTL_MS, type SidepanelViewRequest } from "@/utils/config";
import { describeError, isKeyError, isNeedsKey } from "@/utils/messages";

type Page = "main" | "appearance" | "settings" | "key" | "server";

/** The transcript, with caption and dubbing controls above it. Translation and dubbing run here. */
export default function App() {
  const tab = useActiveTab();
  const { snap, loaded, capturing, setCaptionOverride } = useSession({ translate: true });
  const cmd = useCommands();
  const i18n = useI18n();
  const { t: m, ui } = i18n;
  const [page, setPage] = useState<Page>("main");
  const [dubbingOpen, setDubbingOpen] = useState(false);
  const [query, setQuery] = useState("");

  const userKey = useUserKey();
  const serverUrl = useServerUrl();
  const server = useServerStatus(serverUrl, userKey.loaded && !userKey.hasKey);
  const missingKey = needsKey(userKey.hasKey, server.status);
  const [settings, setSettings] = useCaptionSettings();
  const spoken = settings?.spokenLanguage ?? AUTO_LANGUAGE;
  const dubbing = useDubbing({ snap, capturing, spokenLanguage: spoken });

  // While dubbing, captions and the transcript are in the language you hear, unless you pick
  // a caption language while it's on. Turning dubbing off goes back to the saved choice.
  const [follow, setFollow] = useCaptionsFollowDub();
  const dubOff = loaded && !dubbing.enabled && snap.dub.status === "off";
  useEffect(() => {
    if (dubOff) setFollow(true);
  }, [dubOff, setFollow]);
  const captionOverride = dubbing.enabled && follow ? dubbing.settings.language : null;
  useEffect(() => setCaptionOverride(captionOverride), [captionOverride, setCaptionOverride]);

  const t = snap.transcript;
  const here = tab?.id !== undefined && snap.tabId === tab.id;
  const restricted = restrictedReason(tab?.url);
  const sessionError = t.status === "error" ? t.error : null;
  const error = cmd.error ? describeError(m, cmd.error) : sessionError;
  const keyAction = cmd.error ? isNeedsKey(cmd.error) : isKeyError(sessionError);
  const canStart = tab?.id !== undefined && !restricted;

  // The popup asks for a view through session storage (it can't message a panel that isn't open yet).
  useEffect(() => {
    let windowId: number | undefined;
    let handled = 0;
    const take = (value: unknown) => {
      const req = value as Partial<SidepanelViewRequest> | undefined;
      if (!req?.view || typeof req.at !== "number" || req.at <= handled) return;
      if (Date.now() - req.at > SIDEPANEL_VIEW_REQUEST_TTL_MS) return;
      if (windowId !== undefined && req.windowId !== windowId) return;
      handled = req.at;
      setPage(req.view === "key" || req.view === "server" ? req.view : "main");
      if (req.view === "dubbing") setDubbingOpen(true);
    };
    const onChanged = (changes: Record<string, { newValue?: unknown }>, areaName: string) => {
      if (areaName === "session" && SESSION_KEYS.sidepanelView in changes) take(changes[SESSION_KEYS.sidepanelView]!.newValue);
    };
    browser.storage.onChanged.addListener(onChanged);
    void browser.windows
      .getCurrent()
      .then((w) => (windowId = w.id))
      .catch(() => undefined)
      .then(() => browser.storage.session.get(SESSION_KEYS.sidepanelView))
      .then((r) => take(r[SESSION_KEYS.sidepanelView]));
    return () => browser.storage.onChanged.removeListener(onChanged);
  }, []);

  const subpage = () => {
    switch (page) {
      case "main":
        return null;
      case "appearance":
        return settings && <AppearancePage settings={settings} onChange={setSettings} onBack={() => setPage("main")} t={m} ui={ui} />;
      case "settings":
        return (
          <SettingsPage
            t={m}
            setting={i18n.setting}
            auto={i18n.auto}
            onLanguageChange={i18n.setLanguage}
            hasKey={userKey.hasKey}
            serverUrl={serverUrl}
            onKey={() => setPage("key")}
            onServer={() => setPage("server")}
            onBack={() => setPage("main")}
          />
        );
      case "key":
        return (
          <div className="space-y-3">
            <PageTitle onBack={() => setPage("settings")} t={m}>
              {m.key.title}
            </PageTitle>
            <KeySection
              masked={userKey.masked}
              serverUrl={serverUrl}
              serverStatus={server.status}
              onRecheck={server.recheck}
              capturing={capturing}
              t={m}
            />
          </div>
        );
      case "server":
        return (
          <div className="space-y-3">
            <PageTitle onBack={() => setPage("settings")} t={m}>
              {m.settings.server}
            </PageTitle>
            <ServerUrlSection usingUserKey={userKey.hasKey} t={m} />
          </div>
        );
    }
  };

  return (
    <div className="flex h-screen flex-col bg-ink-900">
      <div className="space-y-2 border-b border-ink-700 px-4 py-3">
        <Header
          t={m}
          running={capturing}
          pending={cmd.pending}
          startDisabled={!canStart}
          onStop={() => void cmd.stop()}
          onStart={() => tab?.id !== undefined && void cmd.start(tab.id)}
          onSettings={() => setPage(page === "main" ? "settings" : "main")}
        />
        {capturing && !here && (
          <div className="text-xs leading-relaxed text-ink-300">
            <p className="truncate" title={snap.tabTitle ?? undefined}>
              {m.panel.capturingOther}: {snap.tabTitle || m.common.untitledTab}
            </p>
            {canStart && (
              <button type="button" onClick={() => void cmd.start(tab.id!)} disabled={cmd.pending} className="font-semibold text-accent hover:underline">
                {m.panel.switchTab}
              </button>
            )}
          </div>
        )}
        {restricted && !capturing && <p className={NOTE}>{m.errors[restricted]}</p>}
        {(t.status === "connecting" || t.status === "reconnecting") && (
          <p role="status" className={NOTE}>
            {m.popup[t.status]}
          </p>
        )}
        {error && (
          <ErrorNotice error={error} action={keyAction ? (userKey.hasKey ? m.common.checkKey : m.common.addDeepgramKey) : null} onAction={() => setPage("key")} />
        )}
        {missingKey && !capturing && !error && page === "main" && (
          <NeedsKey t={m} onAdd={() => setPage("key")}>
            {server.status === "no_server_key" ? m.panel.noServerKey(serverUrl ?? "") : m.panel.noServer(serverUrl ?? "")}
          </NeedsKey>
        )}
      </div>

      {page !== "main" ? (
        <main className="heard-scroll min-h-0 flex-1 overflow-y-auto p-4">{subpage()}</main>
      ) : (
        <main className="heard-scroll flex min-h-0 flex-1 flex-col overflow-y-auto">
          {settings && (
            <section className="shrink-0 px-4 py-2">
              <CaptionsControl
                settings={settings}
                onChange={setSettings}
                boxHidden={capturing && snap.overlayHidden}
                onShowBox={() => void cmd.showOverlay()}
                dubLanguage={dubbing.enabled ? dubbing.settings.language : null}
                follow={follow}
                onFollowChange={setFollow}
                source={spoken !== AUTO_LANGUAGE ? spoken : detectedLanguage(snap)}
                locale={i18n.locale}
                onAppearance={() => setPage("appearance")}
                t={m}
                ui={ui}
              />
              <DubbingControl
                dubbing={dubbing}
                capturing={capturing}
                settings={settings}
                onSettingsChange={setSettings}
                open={dubbingOpen}
                onOpenChange={setDubbingOpen}
                t={m}
                ui={ui}
              />
            </section>
          )}
          {/* Keeps room for the transcript when the controls above are open; the page scrolls instead. */}
          <section className="flex min-h-72 flex-1 flex-col">
            <TranscriptToolbar
              className="px-4 pt-2 pb-1"
              title={m.controls.transcript}
              lines={t.lines}
              query={query}
              onQueryChange={setQuery}
              fileName={snap.tabTitle ? m.panel.fileName(snap.tabTitle) : "heard-transcript"}
              labels={ui.toolbar}
            />
            <TranscriptView
              stacked
              lines={t.lines}
              caption={t.caption}
              live={capturing}
              query={query}
              timeBase="stream"
              emptyState={capturing ? m.panel.emptyLive : m.panel.emptyIdle}
              labels={ui.transcript}
              translations={t.translation?.target ? t.translation.lines : undefined}
              captionTranslation={t.translation?.target ? t.translation.caption : null}
            />
            <TranslationNotice issue={t.translation?.target ? t.translation.issue : null} className="border-t border-ink-700 px-4 py-2.5" labels={ui.language} />
          </section>
        </main>
      )}
    </div>
  );
}
