"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const DEVICE_NOTIFICATION_KEY =
  "blue_whale_casino_notifications_enabled";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat(
    (4 - (base64String.length % 4)) % 4
  );

  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const rawData = window.atob(base64);

  return Uint8Array.from(
    Array.from(rawData).map((char) => char.charCodeAt(0))
  );
}

type Props = {
  initialProfile: any;
  initialIsAppleBrowser: boolean;
};

export default function PushSubscriptionManager({
  initialProfile,
  initialIsAppleBrowser,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [showAppleInstructions, setShowAppleInstructions] =
    useState(false);

  const [isIOS, setIsIOS] = useState(initialIsAppleBrowser);
  const [isStandalone, setIsStandalone] = useState(false);
  const [setupComplete, setSetupComplete] = useState(false);

  useEffect(() => {
    const standalone =
      ("standalone" in navigator &&
        (navigator as any).standalone === true) ||
      window.matchMedia("(display-mode: standalone)").matches;

    setIsStandalone(standalone);

    // Once the player has successfully enabled notifications on this
    // device, keep the banner hidden on every later visit — in any
    // browser, not only in standalone/PWA mode. (Previously the flag
    // was only honoured in standalone mode, so normal Chrome users
    // saw the banner again on every refresh and had to re-enable.)
    const savedSetup =
      localStorage.getItem(DEVICE_NOTIFICATION_KEY) === "true";

    if (savedSetup) {
      setSetupComplete(true);
    }
  }, []);

  if (!initialProfile || setupComplete) {
    return null;
  }

  const shouldShowAppleInstructions =
    isIOS && !isStandalone;

  async function enablePushNotifications() {
    if (typeof window === "undefined") {
      setMessage(
        "Push notifications are not supported on this device."
      );
      return;
    }

    if (!("serviceWorker" in navigator)) {
      setMessage(
        "Push notifications are not supported on this device."
      );
      return;
    }

    if (!("Notification" in window)) {
      setMessage(
        "Push notifications are not supported on this device."
      );
      return;
    }

    if (shouldShowAppleInstructions) {
      setShowAppleInstructions(true);
      return;
    }

    setLoading(true);
    setMessage("");

    try {
      const supabase = createClient();

      let permission = Notification.permission;

      if (permission === "default") {
        permission =
          await Notification.requestPermission();
      }

      if (permission !== "granted") {
        setMessage(
          `Notification permission status: ${permission}`
        );
        return;
      }

      const registration =
        await navigator.serviceWorker.ready;

      const publicKey =
        process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

      if (!publicKey) {
        setMessage(
          "Push notification configuration is missing."
        );
        return;
      }

      let subscription =
        await registration.pushManager.getSubscription();

      if (!subscription) {
        subscription =
          await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey:
              urlBase64ToUint8Array(publicKey),
          });
      }

      const json = subscription.toJSON();

      if (
        !json.endpoint ||
        !json.keys?.p256dh ||
        !json.keys?.auth
      ) {
        setMessage(
          "Could not create a valid push subscription."
        );
        return;
      }

      const {
        data: existingSubscription,
        error: lookupError,
      } = await supabase
        .from("push_subscriptions")
        .select("id")
        .eq("user_id", initialProfile.user_id)
        .eq("endpoint", json.endpoint)
        .maybeSingle();

      if (lookupError) {
        setMessage(
          `Could not save notification settings: ${lookupError.message}`
        );
        return;
      }

      if (existingSubscription) {
        const { error } = await supabase
          .from("push_subscriptions")
          .update({
            p256dh: json.keys.p256dh,
            auth: json.keys.auth,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existingSubscription.id)
          .eq("user_id", initialProfile.user_id);

        if (error) {
          setMessage(
            `Could not save notification settings: ${error.message}`
          );
          return;
        }
      } else {
        const { error } = await supabase
          .from("push_subscriptions")
          .insert({
            user_id: initialProfile.user_id,
            endpoint: json.endpoint,
            p256dh: json.keys.p256dh,
            auth: json.keys.auth,
          });

        if (error) {
          setMessage(
            `Could not save notification settings: ${error.message}`
          );
          return;
        }
      }

      localStorage.setItem(
        DEVICE_NOTIFICATION_KEY,
        "true"
      );

      setSetupComplete(true);
    } catch (error) {
      console.error(
        "Push notification setup failed:",
        error
      );

      setMessage(
        error instanceof Error
          ? error.message
          : "Could not enable notifications."
      );
    } finally {
      setLoading(false);
    }
  }

  if (shouldShowAppleInstructions) {
    return (
      <div className="w-full px-5 py-3">
        <button
          type="button"
          onClick={() =>
            setShowAppleInstructions(
              (current) => !current
            )
          }
          className="mx-auto block w-full max-w-3xl overflow-hidden rounded-xl border border-accent-500/30 bg-gradient-to-r from-base-900 via-base-800 to-base-900 px-3.5 py-2.5 text-left shadow-lg transition-all duration-200 hover:border-accent-400/60"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-500/15 text-xl ring-1 ring-accent-500/20">
                🔔
              </div>

              <div>
                <p className="font-semibold leading-5 text-white">
                  Enable Background Notifications
                </p>

                <p className="text-[11px] leading-4 text-white/50">
                  Stay updated even when the website is closed
                </p>
              </div>
            </div>

            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/5 text-white/60 transition-transform duration-200 ${
                showAppleInstructions
                  ? "rotate-180"
                  : ""
              }`}
            >
              ↓
            </span>
          </div>

          {showAppleInstructions && (
            <div className="mt-3 border-t border-white/10 pt-3">
              <p className="text-sm leading-5 text-white/70">
                On iPhone and iPad, add Blue Whale Casino
                to your Home Screen first. Then open it from
                the Home Screen to enable notifications when
                the website is closed.
              </p>

              <div className="mt-2 rounded-lg bg-white/5 p-2.5 text-sm text-white/80">
                <span className="font-semibold text-white">
                  Safari:
                </span>{" "}
                Tap <strong>Share</strong> →{" "}
                <strong>Add to Home Screen</strong> →{" "}
                <strong>Add</strong>.
              </div>

              <p className="mt-2 text-sm leading-5 text-ocean-400">
                After adding it, open Blue Whale Casino
                from your Home Screen and tap Enable
                Notifications.
              </p>
            </div>
          )}
        </button>
      </div>
    );
  }

  return (
    <div className="w-full px-5 py-3">
      <div className="mx-auto w-full max-w-3xl rounded-xl border border-white/10 bg-white/5 p-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold text-white">
              🔔 Enable Background Notifications
            </p>

            <p className="text-sm text-white/60">
              Get important notifications even when the
              website is closed.
            </p>
          </div>

          <button
            type="button"
            onClick={enablePushNotifications}
            disabled={loading}
            className="btn-primary w-full whitespace-nowrap sm:w-auto"
          >
            {loading
              ? "Enabling..."
              : "Enable Notifications"}
          </button>
        </div>

        {message && (
          <p className="mt-3 text-sm text-white/70">
            {message}
          </p>
        )}
      </div>
    </div>
  );
}