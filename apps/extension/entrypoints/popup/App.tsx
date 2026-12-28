import { useState } from "react";
import { browser } from "wxt/browser";
import { languageName } from "@heard/shared";
import { AppearancePage } from "@/components/AppearancePage";
import { CaptionsControl } from "@/components/CaptionsControl";
import { Header, LinkRow, NOTE, PRIMARY_BUTTON } from "@/components/controls";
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
import { ProfanityFilter } from "@/components/ProfanityFilter";
import { SettingsPage } from "@/components/SettingsPages";
import { useDubSettings } from "@/components/useDubbing";
import { useI18n } from "@/components/useI18n";
import { restrictedReason, SESSION_KEYS, type SidepanelViewRequest } from "@/utils/config";
import { describeError, isKeyError, isNeedsKey } from "@/utils/messages";

/** Start and stop Heard, and make quick adjustments. Anything longer opens the side panel. */
export default function App() {
  const tab = useActiveTab();
  const { snap, loaded, capturing } = useSession();
  const serverUrl = useServerUrl();
  const userKey = useUserKey();
  const server = useServerStatus(serverUrl, userKey.loaded && !userKey.hasKey);
  const missingKey = needsKey(userKey.hasKey, server.status);
  const cmd = useCommands();
  const i18n = useI18n();
  const { t, ui } = i18n;
  const [settings, setSettings] = useCaptionSettings();
  const [follow, setFollow] = useCaptionsFollowDub();
  const [dubSettings] = useDubSettings();
  const [page, setPage] = useState<"main" | "appearance" | "settings">("main");

  const status = snap.transcript.status;
  const here = tab?.id !== undefined && snap.tabId === tab.id;
  const onHere = capturing && here;
  const elsewhere = capturing && !here;
  const restricted = restrictedReason(tab?.url);
  const sessionError = here && status === "error" ? snap.transcript.error : null;
  const error = cmd.error ? describeError(t, cmd.error) : sessionError;
  const keyAction = cmd.error ? isNeedsKey(cmd.error) : isKeyError(sessionError);
  const dubbing = onHere && snap.dub.status !== "off" && snap.dub.status !== "unavailable";

  /** Call straight from a click: Chrome only opens the side panel during a user gesture. */
  const openPanel = (view: SidepanelViewRequest["view"], thenClose = true) => {
    if (!tab?.id) return;
    // The panel reads this when it opens (it can't be messaged before that).
    const request: SidepanelViewRequest = { view, windowId: tab.windowId, at: Date.now() };
    void browser.storage.session.set({ [SESSION_KEYS.sidepanelView]: request });
    browser.sidePanel.open({ tabId: tab.id }).then(
      () => thenClose && window.close(),
      (err: unknown) => console.warn("Heard: could not open the side panel", err),
    );
  };

  const start = () => {
    if (!tab?.id) return;
    // Captions are translated by the side panel, so a saved translation needs it open.
    if (settings?.enabled && settings.captionLanguage) openPanel("transcript", false);
    void cmd.start(tab.id);
  };

  const main = () => {
    if (!loaded || !settings) return null;
    if (onHere) {
      return (
        <>
          {(status === "connecting" || status === "reconnecting") && (
            <p role="status" className={NOTE}>
              {t.popup[status]}
            </p>
          )}
          <div>
            <CaptionsControl
              settings={settings}
              onChange={setSettings}
              boxHidden={snap.overlayHidden}
              onShowBox={() => void cmd.showOverlay()}
              dubLanguage={dubbing ? dubSettings.language : null}
              follow={follow}
              onFollowChange={setFollow}
              locale={i18n.locale}
              onTranslate={() => openPanel("transcript")}
              t={t}
              ui={ui}
            />
            <LinkRow label={t.controls.appearance} onClick={() => setPage("appearance")} testId="appearance" />
          </div>
          <div className="border-t border-ink-700 pt-3">
            <LinkRow
              strong
              label={ui.dubbing.title}
              value={dubbing ? (ui.language.languageName ?? languageName)(dubSettings.language) : ui.dubbing.status.off}
              onClick={() => openPanel("dubbing")}
              testId="dubbing"
            />
            {dubbing && (
              <p role="status" className="mb-1 flex justify-between gap-3 text-xs text-ink-300">
                <span className={snap.dub.status === "playing" ? "text-accent" : ""}>{ui.dubbing.status[snap.dub.status]}</span>
                {snap.dub.delayMs !== null && <span className="tabular-nums">{ui.dubbing.delay(snap.dub.delayMs / 1000)}</span>}
              </p>
            )}
            <ProfanityFilter t={t} />
          </div>
          <div className="border-t border-ink-700 pt-3">
            <LinkRow strong label={t.controls.openTranscript} onClick={() => openPanel("transcript")} testId="open-transcript" />
          </div>
        </>
      );
    }
    if (missingKey && !error && !restricted) {
      return (
        <NeedsKey t={t} onAdd={() => openPanel("key")}>
          {server.status === "no_server_key" ? t.popup.noServerKey : t.popup.noServer}
        </NeedsKey>
      );
    }
    return (
      <div className="space-y-3 text-center">
        <button type="button" data-testid="start" onClick={start} disabled={!tab?.id || Boolean(restricted) || cmd.pending} className={PRIMARY_BUTTON}>
          {cmd.pending ? t.controls.starting : t.controls.start}
        </button>
        <p className="text-sm text-ink-300" aria-live="polite">
          {restricted ? t.errors[restricted] : elsewhere ? t.popup.elsewhere(snap.tabTitle) : t.controls.startNote}
        </p>
        <p className="text-xs leading-relaxed text-ink-400">{t.common.privacy}</p>
      </div>
    );
  };

  return (
    <div className="w-[340px] space-y-3 p-4">
      <Header
        t={t}
        running={onHere}
        pending={cmd.pending}
        onStop={() => {
          setPage("main");
          void cmd.stop();
        }}
        onSettings={() => setPage(page === "settings" ? "main" : "settings")}
      />
      {error && (
        <ErrorNotice error={error} action={keyAction ? (userKey.hasKey ? t.common.checkKey : t.common.addDeepgramKey) : null} onAction={() => openPanel("key")} />
      )}
      {page === "main" && <div className={`space-y-3 ${onHere ? "border-t border-ink-700 pt-3" : ""}`}>{main()}</div>}
      {page === "appearance" && settings && <AppearancePage settings={settings} onChange={setSettings} onBack={() => setPage("main")} t={t} ui={ui} />}
      {page === "settings" && (
        <SettingsPage
          t={t}
          setting={i18n.setting}
          auto={i18n.auto}
          onLanguageChange={i18n.setLanguage}
          hasKey={userKey.hasKey}
          serverUrl={serverUrl}
          onKey={() => openPanel("key")}
          onServer={() => openPanel("server")}
          onBack={() => setPage("main")}
        />
      )}
    </div>
  );
}
