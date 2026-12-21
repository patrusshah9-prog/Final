"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useNotifications } from "@/components/notifications/NotificationProvider";
import {
  LoadingSpinner,
  EmptyState,
  ErrorState,
} from "@/components/Feedback";
import type { Message } from "@/types/database";
import clsx from "clsx";
import imageCompression from "browser-image-compression";

export default function MessagesPage() {
  const supabase = createClient();
  const { markCategoryRead } = useNotifications();

  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [body, setBody] = useState("");
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteMenuId, setDeleteMenuId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const chatAreaRef = useRef<HTMLDivElement>(null);
  const longPressTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setLoading(false);
        return;
      }

      setUserId(user.id);

      const { data, error: loadError } = await supabase
        .from("messages")
        .select(
          "id, customer_id, sender_id, sender_role, body, image_url, created_at, is_read"
        )
        .eq("customer_id", user.id)
        .order("created_at", { ascending: true });

      if (!active) return;

      if (loadError) {
        setError(loadError.message);
        setLoading(false);
        return;
      }

      const loadedMessages = (data as Message[]) ?? [];

      setMessages(loadedMessages);

      const signedUrls: Record<string, string> = {};

      for (const message of loadedMessages) {
        if (message.image_url) {
          const { data: signedData } = await supabase.storage
            .from("message-image")
            .createSignedUrl(message.image_url, 60 * 60);

          if (signedData?.signedUrl) {
            signedUrls[message.id] = signedData.signedUrl;
          }
        }
      }

      setImageUrls(signedUrls);
      setLoading(false);

      await supabase
        .from("messages")
        .update({ is_read: true })
        .eq("customer_id", user.id)
        .eq("sender_role", "admin")
        .eq("is_read", false);

      markCategoryRead("messages");
    }

    load();

    return () => {
      active = false;
    };

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel(`messages-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `customer_id=eq.${userId}`,
        },
        (payload) => {
          setMessages((prev) => {
            const newMessage = payload.new as Message;

            if (prev.some((message) => message.id === newMessage.id)) {
              return prev;
            }

            return [...prev, newMessage];
          });
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "messages",
          filter: `customer_id=eq.${userId}`,
        },
        (payload) => {
          const updatedMessage = payload.new as Message;

          setMessages((prev) =>
            prev.map((message) =>
              message.id === updatedMessage.id
                ? { ...message, ...updatedMessage }
                : message
            )
          );
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "messages",
        },
        (payload) => {
          const deletedMessage = payload.old as Message;

          setMessages((prev) =>
            prev.filter((message) => message.id !== deletedMessage.id)
          );

          setImageUrls((prev) => {
            const next = { ...prev };
            delete next[deletedMessage.id];
            return next;
          });

          setDeleteMenuId(null);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    if (messages.length > 0) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length]);

  useEffect(() => {
    if (!loading) {
      requestAnimationFrame(() => {
        chatAreaRef.current?.scrollIntoView({
          behavior: "instant",
          block: "start",
        });
      });
    }
  }, [loading]);

  function clearLongPress() {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }

  function canDeleteMessage(message: Message) {
    return (
      message.sender_role === "customer" &&
      message.sender_id === userId
    );
  }

  function startLongPress(message: Message) {
    clearLongPress();

    if (!canDeleteMessage(message)) {
      return;
    }

    longPressTimerRef.current = window.setTimeout(() => {
      setDeleteMenuId(message.id);
      longPressTimerRef.current = null;
    }, 600);
  }

  useEffect(() => {
    return () => {
      clearLongPress();
    };
  }, []);

  useEffect(() => {
    if (!deleteMenuId) return;

    function handleOutsidePointerDown(event: PointerEvent) {
      const target = event.target as HTMLElement | null;

      if (!target?.closest("[data-message-delete-menu]")) {
        setDeleteMenuId(null);
      }
    }

    document.addEventListener(
      "pointerdown",
      handleOutsidePointerDown
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsidePointerDown
      );
    };
  }, [deleteMenuId]);

  async function handleDelete(message: Message) {
    if (deletingId) return;

    if (!canDeleteMessage(message)) {
      setDeleteMenuId(null);
      return;
    }

    setDeleteMenuId(null);
    setDeletingId(message.id);
    setError(null);

    const { error: deleteError } = await supabase
      .from("messages")
      .delete()
      .eq("id", message.id);

    if (deleteError) {
      setError("Could not delete the message. Please try again.");
      setDeletingId(null);
      return;
    }

    // Remove immediately while realtime also handles the deletion.
    setMessages((prev) =>
      prev.filter((item) => item.id !== message.id)
    );

    setImageUrls((prev) => {
      const next = { ...prev };
      delete next[message.id];
      return next;
    });

    // Best-effort cleanup of attached image.
    if (message.image_url) {
      await supabase.storage
        .from("message-image")
        .remove([message.image_url]);
    }

    setDeletingId(null);
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();

    if (!userId || (!body.trim() && !selectedImage)) return;

    setSending(true);
    setError(null);

    let imagePath: string | null = null;

    if (selectedImage) {
      if (selectedImage.size > 20 * 1024 * 1024) {
        setError("Image is too large. Maximum size is 20MB.");
        setSending(false);
        return;
      }

      const compressedImage = await imageCompression(selectedImage, {
        maxSizeMB: 0.8,
        maxWidthOrHeight: 1600,
        useWebWorker: true,
      });

      const filename = `${Date.now()}-${Math.random()
        .toString(36)
        .slice(2)}.jpg`;

      imagePath = `${userId}/${filename}`;

      const { error: uploadError } = await supabase.storage
        .from("message-image")
        .upload(imagePath, compressedImage, {
          contentType: "image/jpeg",
        });

      if (uploadError) {
        setError(uploadError.message);
        setSending(false);
        return;
      }
    }

    const { error } = await supabase.from("messages").insert({
      customer_id: userId,
      sender_id: userId,
      sender_role: "customer",
      body: body.trim(),
      image_url: imagePath,
    });

    setSending(false);

    if (error) {
      setError(error.message);
      return;
    }

    setBody("");
    setSelectedImage(null);
    setImagePreview(null);
  }

  if (loading) {
    return <LoadingSpinner label="Loading messages…" />;
  }

  if (!userId) {
    return <ErrorState message="Please log in to view your messages." />;
  }

  return (
    <div className="mx-auto flex h-[calc(100vh-10rem)] max-w-2xl flex-col">
      <h1 className="mb-4 text-2xl font-bold text-white">
        Messages
      </h1>

      <div
        ref={chatAreaRef}
        className="card flex-1 space-y-3 overflow-y-auto p-4"
      >
        {messages.length === 0 ? (
          <EmptyState
            title="No messages yet"
            description="Send a message and our team will reply here."
          />
        ) : (
          messages.map((m) => {
            const canDelete = canDeleteMessage(m);
            const isDeleteOpen = deleteMenuId === m.id;

            return (
              <div
                key={m.id}
                className={clsx(
                  "flex",
                  m.sender_role === "customer"
                    ? "justify-end"
                    : "justify-start"
                )}
              >
                <div
                  className="relative max-w-[80%]"
                  data-message-delete-menu
                  onPointerDown={() => startLongPress(m)}
                  onPointerUp={clearLongPress}
                  onPointerCancel={clearLongPress}
                  onPointerLeave={clearLongPress}
                  onContextMenu={(event) => {
                    if (!canDelete) return;

                    event.preventDefault();
                    clearLongPress();
                    setDeleteMenuId(m.id);
                  }}
                >
                  <div
                    className={clsx(
                      "rounded-2xl px-4 py-2 text-sm select-none",
                      m.sender_role === "customer"
                        ? "bg-gold-gradient text-base-950"
                        : "border border-base-600 bg-base-900 text-gray-200"
                    )}
                  >
                    {m.image_url && imageUrls[m.id] && (
                      <a
                        href={imageUrls[m.id]}
                        target="_blank"
                        rel="noopener noreferrer"
                        onPointerDown={(event) =>
                          event.stopPropagation()
                        }
                      >
                        <img
                          src={imageUrls[m.id]}
                          alt="Message attachment"
                          className="mb-2 max-h-64 max-w-full cursor-pointer rounded-lg object-contain"
                        />
                      </a>
                    )}

                    <p className="whitespace-pre-wrap">
                      {m.body}
                    </p>

                    <p className="mt-1 text-[10px] opacity-70">
                      {new Date(m.created_at).toLocaleString()}
                    </p>

                    {m.sender_role === "customer" && (
                      <p
                        className={clsx(
                          "mt-0.5 text-[10px]",
                          m.is_read
                            ? "text-base-950/70"
                            : "text-base-950/50"
                        )}
                      >
                        {m.is_read ? "✓ Read" : "● Unread"}
                      </p>
                    )}
                  </div>

                  {canDelete && isDeleteOpen && (
                    <div
                      className="absolute right-0 top-full z-50 mt-2 min-w-[120px] rounded-xl border border-base-600 bg-base-950 p-1 shadow-xl"
                      data-message-delete-menu
                      onPointerDown={(event) =>
                        event.stopPropagation()
                      }
                    >
                      <button
                        type="button"
                        onClick={() => handleDelete(m)}
                        disabled={deletingId === m.id}
                        className="w-full rounded-lg px-3 py-2 text-left text-xs font-semibold text-red-400 transition hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"
                      >
                        {deletingId === m.id
                          ? "Deleting…"
                          : "🗑 Delete"}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        <div ref={bottomRef} />
      </div>

      {error && (
        <div className="mt-2">
          <ErrorState message={error} />
        </div>
      )}

      <form onSubmit={handleSend} className="mt-3 flex gap-2">
        <input
          type="file"
          accept="image/*"
          onChange={(e) => {
            const file = e.target.files?.[0] ?? null;

            setSelectedImage(file);

            if (imagePreview) {
              URL.revokeObjectURL(imagePreview);
            }

            if (file) {
              setImagePreview(URL.createObjectURL(file));
            } else {
              setImagePreview(null);
            }
          }}
          className="hidden"
          id="message-image"
        />

        <label
          htmlFor="message-image"
          className="btn-secondary cursor-pointer px-3"
        >
          📷
        </label>

        <input
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Type a message…"
          className="input flex-1"
          disabled={sending}
        />

        <button
          type="submit"
          className="btn-primary px-4"
          disabled={sending || (!body.trim() && !selectedImage)}
        >
          {sending ? "…" : "Send"}
        </button>
      </form>

      {imagePreview && (
        <div className="mt-2 flex items-center gap-2">
          <img
            src={imagePreview}
            alt="Selected attachment preview"
            className="max-h-20 rounded-lg border border-base-600"
          />

          <button
            type="button"
            onClick={() => {
              if (imagePreview) {
                URL.revokeObjectURL(imagePreview);
              }

              setSelectedImage(null);
              setImagePreview(null);
            }}
            className="text-xs text-gray-400 hover:text-white"
          >
            Remove
          </button>
        </div>
      )}
    </div>
  );
}