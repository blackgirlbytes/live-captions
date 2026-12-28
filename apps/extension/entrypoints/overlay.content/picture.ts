/**
 * Shows the page's video late, to match its sound while swear words are being silenced.
 * The player itself keeps running; a canvas on top of it replays its frames `delay` ms after
 * they were due. Pausing and seeking are passed on so the sound does the same.
 */
import { mainVideo } from "./media";

export interface PlaybackChange {
  held?: boolean;
  flush?: boolean;
}

interface Frame {
  due: number;
  image: ImageBitmap;
}

/** Copies are kept at 720p: about 2 seconds of full-size 4K frames would fill the memory. */
const MAX_HEIGHT = 720;
const MAX_FRAMES = 240;
const LOOP_MARGIN_SECONDS = 0.5;

export function createLatePicture(send: (change: PlaybackChange) => void) {
  let delay: number | null = null;
  let detach: (() => void) | null = null;
  let video: HTMLVideoElement | null = null;
  let timer = 0;

  function follow() {
    const main = mainVideo();
    if (main ? main !== video : video && !video.isConnected) {
      detach?.();
      video = main;
      detach = main && attach(main, () => delay ?? 0, send);
      if (!main) send({ held: false });
    }
  }

  // The next page starts fresh: don't leave the tab's sound frozen on this one's pause.
  const onPageHide = () => send({ held: false, flush: true });

  function stop() {
    window.clearInterval(timer);
    window.removeEventListener("pagehide", onPageHide);
    detach?.();
    detach = null;
    video = null;
    delay = null;
  }

  return {
    /** `null` goes back to the player's own picture. */
    setDelay(next: number | null) {
      if (next === null) return stop();
      const starting = delay === null;
      delay = next;
      if (!starting) return;
      window.addEventListener("pagehide", onPageHide);
      timer = window.setInterval(follow, 250);
      follow();
    },
    /** Pause the video if its swear words were being silenced until now. */
    pauseIfActive() {
      if (delay !== null) video?.pause();
    },
    stop,
  };
}

function attach(video: HTMLVideoElement, getDelay: () => number, send: (change: PlaybackChange) => void): () => void {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { alpha: false })!;
  let frames: Frame[] = [];
  let heldSince: number | null = null;
  let frameRequest = 0;
  let paintRequest = 0;
  let attached = true;
  /** Position of the newest frame, to tell a loop from a skip. */
  let lastPosition = 0;

  const size = () => {
    const scale = Math.min(1, MAX_HEIGHT / video.videoHeight);
    return { width: Math.round(video.videoWidth * scale), height: Math.round(video.videoHeight * scale) };
  };

  /** Lie exactly on top of the video, below whatever the page draws over it. */
  const place = () => {
    if (video.isConnected && canvas.previousSibling !== video) video.after(canvas);
    const s = getComputedStyle(video);
    Object.assign(canvas.style, {
      position: "absolute",
      margin: "0",
      pointerEvents: "none",
      background: "#000",
      left: `${video.offsetLeft}px`,
      top: `${video.offsetTop}px`,
      width: `${video.offsetWidth}px`,
      height: `${video.offsetHeight}px`,
      maxWidth: "none",
      maxHeight: "none",
      zIndex: s.zIndex,
      transform: s.transform,
      transformOrigin: s.transformOrigin,
      objectFit: s.objectFit,
      objectPosition: s.objectPosition,
      borderRadius: s.borderRadius,
    });
  };

  const draw = (image: CanvasImageSource, width: number, height: number) => {
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    context.drawImage(image, 0, 0, width, height);
  };

  // A muted video (a feed preview) isn't where the tab's sound comes from, so it can't hold it.
  const audible = () => !video.muted && video.volume > 0;
  const hold = () => {
    if (heldSince !== null) return;
    heldSince = performance.now();
    send({ held: audible() });
  };
  const release = () => {
    if (heldSince === null) return;
    const pausedFor = performance.now() - heldSince;
    heldSince = null;
    for (const f of frames) f.due += pausedFor;
    send({ held: false });
  };
  // A finished video still has its last seconds to show, so it isn't held.
  const isStopped = () => !video.ended && (video.paused || video.seeking || video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA);
  const onStop = () => {
    if (isStopped()) hold();
  };
  const onGo = () => {
    if (!isStopped()) release();
  };
  const onJump = () => {
    // A looping video (every YouTube Short) seeks from its end to its start. Its last seconds
    // haven't been seen or heard yet, and the start follows on from them.
    const looped = video.currentTime < LOOP_MARGIN_SECONDS && lastPosition > video.duration - LOOP_MARGIN_SECONDS;
    if (!looped) {
      dropFrames();
      if (audible()) send({ flush: true });
    }
    onStop();
  };
  const dropFrames = () => {
    for (const f of frames) f.image.close();
    frames = [];
  };

  const onFrame: VideoFrameRequestCallback = (_now, meta) => {
    frameRequest = video.requestVideoFrameCallback(onFrame);
    lastPosition = meta.mediaTime;
    // Live streams can resume after buffering without a "playing" event; frames prove it.
    if (!video.paused && !video.seeking) release();
    const { width, height } = size();
    if (!width || !height) return;
    createImageBitmap(video, { resizeWidth: width, resizeHeight: height }).then(
      (image) => {
        if (!attached) return image.close();
        frames.push({ due: meta.expectedDisplayTime, image });
        frames.sort((a, b) => a.due - b.due);
        while (frames.length > MAX_FRAMES) frames.shift()!.image.close();
      },
      () => undefined,
    );
  };

  const paint = (now: number) => {
    paintRequest = requestAnimationFrame(paint);
    if (heldSince !== null) return;
    let latest: Frame | undefined;
    while (frames[0] && frames[0].due + getDelay() <= now + 4) {
      latest?.image.close();
      latest = frames.shift()!;
    }
    if (!latest) return;
    draw(latest.image, latest.image.width, latest.image.height);
    latest.image.close();
  };

  const listeners: Array<[keyof HTMLMediaElementEventMap, () => void]> = [
    ["pause", onStop],
    ["waiting", onStop],
    ["playing", onGo],
    ["canplay", onGo],
    ["seeked", onGo],
    ["seeking", onJump],
    ["emptied", onJump],
  ];
  for (const [event, listener] of listeners) video.addEventListener(event, listener);

  // Freeze on the current frame until the first late one is due.
  const now = size();
  if (now.width && now.height && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) draw(video, now.width, now.height);
  place();
  const placeTimer = window.setInterval(() => {
    place();
    onGo();
  }, 250);
  const resized = new ResizeObserver(place);
  resized.observe(video);
  frameRequest = video.requestVideoFrameCallback(onFrame);
  paintRequest = requestAnimationFrame(paint);
  if (isStopped()) hold();
  else send({ held: false });

  return () => {
    attached = false;
    for (const [event, listener] of listeners) video.removeEventListener(event, listener);
    window.clearInterval(placeTimer);
    resized.disconnect();
    video.cancelVideoFrameCallback(frameRequest);
    cancelAnimationFrame(paintRequest);
    dropFrames();
    canvas.remove();
  };
}
