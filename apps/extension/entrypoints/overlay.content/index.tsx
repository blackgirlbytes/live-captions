/**
 * Caption overlay, injected at runtime (chrome.scripting) into the captured tab only.
 * No `matches` → no host permissions and nothing runs on pages the user didn't choose.
 *
 * Rendered in a shadow root so the site's CSS can't touch it (and vice versa). Styles are
 * hand-written (see ./style.ts) — Tailwind v4's @property-based utilities don't apply
 * inside shadow roots.
 */
import { createRoot, type Root } from "react-dom/client";
import { createShadowRootUi } from "wxt/utils/content-script-ui/shadow-root";
import { defineContentScript } from "wxt/utils/define-content-script";
import { browser } from "wxt/browser";
import { EMPTY_CAPTION } from "@heard/shared";
import { isOverlayMessage, sendToBackground, sendToOffscreen } from "@/utils/messages";
import { Overlay, createOverlayStore } from "./Overlay";
import { OVERLAY_CSS } from "./style";
import { watchMainVideo } from "./media";
import { createLatePicture } from "./picture";

const GUARD = "__heardOverlayMounted";

export default defineContentScript({
  registration: "runtime",
  async main(ctx) {
    const w = window as unknown as Record<string, unknown>;
    if (w[GUARD]) return; // already injected into this document
    w[GUARD] = true;

    const hello = await sendToBackground({ to: "background", type: "overlay-hello" }).catch(() => null);
    if (!hello?.captured) {
      w[GUARD] = false;
      return;
    }

    const store = createOverlayStore({
      status: hello.status,
      caption: hello.caption ?? EMPTY_CAPTION,
      translation: hello.captionTranslation ?? null,
      hidden: hello.hidden,
      silencing: hello.pictureDelayMs !== null,
    });

    const ui = await createShadowRootUi<Root>(ctx, {
      name: "heard-captions",
      position: "inline",
      anchor: () => document.fullscreenElement ?? document.body,
      append: "last",
      css: OVERLAY_CSS,
      onMount(container) {
        const root = createRoot(container);
        root.render(
          <Overlay
            store={store}
            onDismiss={() => {
              store.set({ hidden: true });
              void sendToBackground({ to: "background", type: "overlay-dismissed" }).catch(() => undefined);
            }}
          />,
        );
        return root;
      },
      onRemove(root) {
        root?.unmount();
      },
    });
    ui.mount();

    // Fullscreen video puts one element in the top layer; anything outside it is invisible.
    const onFullscreen = () => {
      const parent = document.fullscreenElement ?? document.body;
      if (ui.shadowHost.parentElement !== parent) parent.appendChild(ui.shadowHost);
    };
    document.addEventListener("fullscreenchange", onFullscreen);

    // Live dubbing follows the page's video: pause with it, drop old speech after a seek.
    const stopWatching = watchMainVideo((change) => {
      void sendToBackground({ to: "background", type: "media-state", ...change }).catch(() => undefined);
    });

    const picture = createLatePicture((change) => {
      void sendToOffscreen({ to: "offscreen", type: "playback", ...change }).catch(() => undefined);
    });
    picture.setDelay(hello.pictureDelayMs);

    const onMessage = (msg: unknown) => {
      if (!isOverlayMessage(msg)) return;
      const m = msg;
      switch (m.type) {
        case "event": {
          const e = m.event;
          if (e.type === "caption") store.set({ caption: e.caption });
          else if (e.type === "status") store.set({ status: e.status });
          else if (e.type === "reset") store.set({ caption: EMPTY_CAPTION, translation: null });
          else if (e.type === "caption-translated") store.set({ translation: e.text });
          else if (e.type === "translation-config" && !e.target) store.set({ translation: null });
          break;
        }
        case "show":
          store.set({ hidden: false });
          break;
        case "picture-delay":
          store.set({ silencing: m.ms !== null });
          picture.setDelay(m.ms);
          break;
        case "teardown":
          if (m.failed) picture.pauseIfActive();
          teardown();
          break;
      }
    };
    browser.runtime.onMessage.addListener(onMessage);

    function teardown() {
      browser.runtime.onMessage.removeListener(onMessage);
      stopWatching();
      picture.stop();
      document.removeEventListener("fullscreenchange", onFullscreen);
      ui.remove();
      w[GUARD] = false;
    }
    // Extension reloaded/updated: this script is orphaned.
    ctx.onInvalidated(teardown);
  },
});
