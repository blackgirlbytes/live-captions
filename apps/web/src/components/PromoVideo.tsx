"use client";

import { useState } from "react";
import { useT } from "@/i18n/I18nProvider";

const VIDEO_ID = "Se-Q-HcvTz8";

/**
 * The promo video. Until someone presses play it is only a local poster, so visiting the
 * home page sends nothing to YouTube; the player itself comes from youtube-nocookie.com.
 */
export function PromoVideo() {
  const t = useT("home").promo;
  const [playing, setPlaying] = useState(false);

  return (
    <section aria-labelledby="promo-title" className="mx-auto mt-16 w-full max-w-5xl sm:mt-20 xl:mt-24 xl:mb-16">
      <h2 id="promo-title" className="text-center font-display text-3xl font-semibold tracking-[-0.02em] text-balance text-ink-100 sm:text-4xl">
        {t.title}
      </h2>
      <p className="mx-auto mt-3 max-w-[36rem] text-center text-[1.0625rem] leading-normal text-pretty text-ink-400">{t.body}</p>
      <div className="relative mt-8 aspect-video overflow-hidden rounded-2xl bg-ink-900 ring-1 ring-ink-700 sm:rounded-[24px]">
        {playing ? (
          <iframe
            className="absolute inset-0 h-full w-full"
            src={`https://www.youtube-nocookie.com/embed/${VIDEO_ID}?autoplay=1&rel=0`}
            title={t.videoTitle}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        ) : (
          <button type="button" onClick={() => setPlaying(true)} className="group absolute inset-0 h-full w-full" aria-label={t.play}>
            <img src="/promo-poster.jpg" alt="" width={1280} height={720} loading="lazy" className="h-full w-full object-cover" />
            <span className="absolute inset-0 bg-black/20 transition-colors group-hover:bg-black/10" />
            <span className="absolute top-1/2 left-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-accent text-accent-ink shadow-[0_10px_40px_-8px_rgba(0,0,0,0.8)] transition-transform group-hover:scale-105 sm:h-20 sm:w-20">
              <svg className="ml-1 h-7 w-7 sm:h-8 sm:w-8" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z" />
              </svg>
            </span>
          </button>
        )}
      </div>
    </section>
  );
}
