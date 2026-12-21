"use client";

import { useEffect, useState } from "react";

const DISMISS_KEY = "bw-inapp-prompt-dismissed";

export default function InAppBrowserPrompt() {
  const [show, setShow] = useState(false);
  const [platform, setPlatform] = useState<"android" | "ios" | null>(null);

  useEffect(() => {
    // Dismissed earlier in this browsing session — don't show it again
    // on refresh.
    try {
      if (sessionStorage.getItem(DISMISS_KEY)) return;
    } catch {
      // sessionStorage unavailable — proceed normally.
    }

    const ua = navigator.userAgent || "";

    const isAndroid = /Android/i.test(ua);
    const isIOS = /iPhone|iPad|iPod/i.test(ua);

    // ONLY genuine in-app browsers (Facebook, Instagram, WhatsApp,
    // TikTok, ...) or Android WebViews. Real browsers (Chrome, Safari,
    // Firefox, Edge) never match any of these tokens.
    const isInAppBrowser =
      /FBAN|FBAV|Facebook|Instagram|Messenger|WhatsApp|Twitter|TikTok|Snapchat|LinkedIn|Telegram|Discord|YouTube|Slack|; wv\)/i.test(
        ua
      );

    if (!isInAppBrowser) return;

    if (isAndroid) {
      setPlatform("android");
      setShow(true);
    }

    if (isIOS) {
      setPlatform("ios");
      setShow(true);
    }
  }, []);

  function dismiss() {
    setShow(false);

    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore
    }
  }

  function openChrome() {
    const currentUrl = window.location.href;
    const cleanUrl = currentUrl.replace(/^https?:\/\//, "");

    window.location.href =
      `intent://${cleanUrl}` +
      "#Intent;scheme=https;package=com.android.chrome;end";
  }

  if (!show || !platform) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 px-4 backdrop-blur-md">

      {/* Finger pointing to the real browser menu */}
      {platform === "ios" && (
        <div className="pointer-events-none fixed right-4 top-11 z-[110] animate-bounce text-6xl leading-none">
          ☝🏻
        </div>
      )}

      <div className="relative w-full max-w-sm overflow-hidden rounded-[28px] border border-white/10 bg-gradient-to-b from-base-800 to-base-950 p-6 text-center shadow-2xl">

        {/* Soft background glow */}
        <div className="pointer-events-none absolute -top-24 left-1/2 h-48 w-48 -translate-x-1/2 rounded-full bg-accent-500/20 blur-3xl" />

        <div className="relative">

          {/* Browser icon */}
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-accent-400/20 bg-accent-500/10 text-4xl shadow-lg shadow-accent-500/10">
            🌐
          </div>

          <h2 className="mt-5 text-2xl font-black tracking-tight text-white">
            Open in Browser
          </h2>

          {/* ANDROID */}
          {platform === "android" ? (
            <>
              <p className="mt-3 text-sm leading-6 text-gray-400">
                For the best experience and notifications, open Blue Whale
                Casino in Chrome.
              </p>

              <div className="mt-7 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-5">
                <p className="text-sm font-semibold text-white">
                  Open Blue Whale Casino in
                </p>

                <button
                  type="button"
                  onClick={openChrome}
                  className="mt-4 inline-flex items-center justify-center gap-2 rounded-full border border-accent-400/30 bg-accent-500/10 px-6 py-3 text-sm font-bold text-accent-300 shadow-[0_0_20px_rgba(255,255,255,0.08)] transition hover:bg-accent-500/20"
                >
                  🌐 Open in Chrome
                </button>
              </div>
            </>
          ) : (
            /* IPHONE / IPAD */
            <>
              <p className="mt-3 text-sm leading-6 text-gray-400">
                For the best experience and notifications, open Blue Whale
                Casino in your browser.
              </p>

              {/* Menu dots instruction */}
              <div className="mt-7">
                <p className="text-sm font-semibold text-white">
                  Tap the menu button above
                </p>

                <div className="mt-4 flex justify-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-accent-400 bg-accent-500/15 text-2xl font-black text-white shadow-[0_0_25px_rgba(255,255,255,0.15)]">
                    ⋯
                  </div>
                </div>
              </div>

              {/* Open in browser */}
              <div className="mt-7">
                <p className="mb-3 text-sm font-semibold text-gray-300">
                  Then choose
                </p>

                <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-accent-400/30 bg-accent-500/10 px-5 py-2.5 shadow-[0_0_18px_rgba(255,255,255,0.08)]">
                  <span className="text-base">↗️</span>

                  <span className="text-sm font-bold text-accent-300">
                    Open in Browser
                  </span>
                </div>
              </div>
            </>
          )}

          {/* Continue */}
          <button
            type="button"
            onClick={dismiss}
            className="mt-6 text-xs font-medium text-gray-500 transition hover:text-gray-300"
          >
            Continue here
          </button>
        </div>
      </div>
    </div>
  );
}