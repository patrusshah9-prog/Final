"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { createClient } from "@/lib/supabase/client";

interface Toast {
  id: string;
  title: string;
  message: string;
}

type NotificationCategory =
  | "submissions"
  | "requests"
  | "messages"
  | "offer_claims";

function categorize(title: string): NotificationCategory | null {
  if (title === "New submission received") return "submissions";
  if (title === "New request received") return "requests";
  if (title === "Admin replied" || title === "New message received")
    return "messages";
  if (
    title === "New Special Offer Claim" ||
    title === "New offer booking received"
  )
    return "offer_claims";
  return null;
}

const CATEGORY_TITLES: Record<NotificationCategory, string[]> = {
  submissions: ["New submission received"],
  requests: ["New request received"],
  messages: ["Admin replied", "New message received"],
  offer_claims: [
    "New Special Offer Claim",
    "New offer booking received",
  ],
};

interface NotificationContextValue {
  unreadCount: number | null;
  authChecked: boolean;
  unreadSubmissions: number;
  unreadRequests: number;
  unreadMessages: number;
  unreadOfferClaims: number;
  markCategoryRead: (category: NotificationCategory) => Promise<void>;
  toasts: Toast[];
  dismissToast: (id: string) => void;
  soundEnabled: boolean;
}

const NotificationContext =
  createContext<NotificationContextValue | null>(null);

export function useNotifications() {
  const ctx = useContext(NotificationContext);

  if (!ctx) {
    throw new Error(
      "useNotifications must be used within a NotificationProvider"
    );
  }

  return ctx;
}

export default function NotificationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = createClient();

  const [userId, setUserId] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const [unreadSubmissions, setUnreadSubmissions] = useState(0);
  const [unreadRequests, setUnreadRequests] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [unreadOfferClaims, setUnreadOfferClaims] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [showSoundPrompt, setShowSoundPrompt] = useState(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const soundEnabledRef = useRef(true);
  const seenIds = useRef<Set<string>>(new Set());
  const askedPermissionRef = useRef(false);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  async function unlockAudio() {
    try {
      const AudioCtx =
        window.AudioContext ||
        (
          window as unknown as {
            webkitAudioContext: typeof AudioContext;
          }
        ).webkitAudioContext;

      const ctx = audioCtxRef.current ?? new AudioCtx();
      audioCtxRef.current = ctx;

      if (ctx.state !== "running") {
        await ctx.resume();
      }

      const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      const source = ctx.createBufferSource();

      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);

      setSoundEnabled(true);
      setShowSoundPrompt(false);
      soundEnabledRef.current = true;

      localStorage.setItem("notification-sound-enabled", "true");

      return true;
    } catch {
      return false;
    }
  }

  useEffect(() => {
    if (typeof window === "undefined") return;

    const unlock = () => {
      unlockAudio();
    };

    window.addEventListener("pointerdown", unlock);
    window.addEventListener("touchstart", unlock);
    window.addEventListener("keydown", unlock);

    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("touchstart", unlock);
      window.removeEventListener("keydown", unlock);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const playDing = useCallback(async () => {
    if (!soundEnabledRef.current) return;

    try {
      const AudioCtx =
        window.AudioContext ||
        (
          window as unknown as {
            webkitAudioContext: typeof AudioContext;
          }
        ).webkitAudioContext;

      const ctx = audioCtxRef.current ?? new AudioCtx();
      audioCtxRef.current = ctx;

      if (ctx.state === "suspended") {
        await ctx.resume();
      }

      if (ctx.state !== "running") {
        return;
      }

      const now = ctx.currentTime;

      [880, 1320].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "sine";
        osc.frequency.value = freq;

        const start = now + i * 0.12;

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.15, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(
          0.0001,
          start + 0.35
        );

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(start);
        osc.stop(start + 0.4);
      });
    } catch {
      // Sound is a nice-to-have — never let it break notifications.
    }
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshUnreadCount = useCallback(
    async (uid: string) => {
      const { data } = await supabase
        .from("notifications")
        .select("id, title")
        .eq("user_id", uid)
        .eq("is_read", false);

      const rows = data ?? [];

      setUnreadCount(rows.length);

      let submissions = 0;
      let requests = 0;
      let messages = 0;
      let offerClaims = 0;

      rows.forEach((r: { title: string }) => {
        const cat = categorize(r.title);

        if (cat === "submissions") submissions++;
        else if (cat === "requests") requests++;
        else if (cat === "messages") messages++;
        else if (cat === "offer_claims") offerClaims++;
      });

      setUnreadSubmissions(submissions);
      setUnreadRequests(requests);
      setUnreadMessages(messages);
      setUnreadOfferClaims(offerClaims);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const markCategoryRead = useCallback(
    async (category: NotificationCategory) => {
      if (!userId) return;

      await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("user_id", userId)
        .eq("is_read", false)
        .in("title", CATEGORY_TITLES[category]);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userId]
  );

  useEffect(() => {
    let active = true;

    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (active) {
        setUserId(user?.id ?? null);
        setAuthChecked(true);
      }
    }

    load();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user?.id ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!authChecked) return;

    if (!userId) {
      setUnreadCount(0);
      setUnreadSubmissions(0);
      setUnreadRequests(0);
      setUnreadMessages(0);
      setUnreadOfferClaims(0);
      return;
    }

    seenIds.current = new Set();

    refreshUnreadCount(userId);

    const channel = supabase
      .channel(`notifications-${userId}-${Date.now()}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const row = payload.new as {
              id: string;
              title: string;
              message: string;
            };

            if (seenIds.current.has(row.id)) return;

            seenIds.current.add(row.id);

            setUnreadCount((c) => (c ?? 0) + 1);

            const cat = categorize(row.title);

            if (cat === "submissions")
              setUnreadSubmissions((c) => c + 1);
            else if (cat === "requests")
              setUnreadRequests((c) => c + 1);
            else if (cat === "messages")
              setUnreadMessages((c) => c + 1);
            else if (cat === "offer_claims")
              setUnreadOfferClaims((c) => c + 1);

            setToasts((prev) => [
              ...prev,
              {
                id: row.id,
                title: row.title,
                message: row.message,
              },
            ]);

            setTimeout(() => dismissToast(row.id), 6000);

            playDing();

            if (
              typeof window !== "undefined" &&
              "Notification" in window
            ) {
              if (Notification.permission === "granted") {
                try {
                  new Notification(row.title, {
                    body: row.message,
                  });
                } catch {
                  // ignore
                }
              } else if (
                Notification.permission === "default" &&
                !askedPermissionRef.current
              ) {
                askedPermissionRef.current = true;
                Notification.requestPermission();
              }
            }
          } else {
            refreshUnreadCount(userId);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, authChecked]);

  return (
    <NotificationContext.Provider
      value={{
        unreadCount,
        authChecked,
        unreadSubmissions,
        unreadRequests,
        unreadMessages,
        unreadOfferClaims,
        markCategoryRead,
        toasts,
        dismissToast,
        soundEnabled,
      }}
    >
      <>
        {showSoundPrompt && (
          <button
            type="button"
            onClick={unlockAudio}
            className="fixed bottom-4 right-4 z-[999999] pointer-events-auto cursor-pointer rounded-xl bg-yellow-500 px-4 py-3 text-sm font-bold text-black shadow-lg"
          >
            🔔 Enable Notification Sound
          </button>
        )}

        {children}
      </>
    </NotificationContext.Provider>
  );
}