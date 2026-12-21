"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useNotifications } from "@/components/notifications/NotificationProvider";
import {
  LoadingSpinner,
  EmptyState,
  ErrorState,
} from "@/components/Feedback";
import type { Message, Profile } from "@/types/database";
import clsx from "clsx";
import imageCompression from "browser-image-compression";

interface Thread {
  customerId: string;
  username: string;
  lastMessage: Message | null;
  unreadCount: number;
}

type ViewMode = "inbox" | "all";

export default function MessageThreadManager() {
  const supabase = createClient();
  const { markCategoryRead } = useNotifications();

  const [loading, setLoading] = useState(true);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("inbox");
  const selectedRef = useRef<string | null>(null);

  const [selectedCustomers, setSelectedCustomers] = useState<Set<string>>(
    new Set()
  );

  const filteredThreads = threads.filter((thread) => {
    const matchesSearch = thread.username
      .toLowerCase()
      .includes(search.toLowerCase());

    const matchesView =
      viewMode === "all" || thread.lastMessage !== null;

    return matchesSearch && matchesView;
  });

  const [thread, setThread] = useState<Message[]>([]);
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteMenuId, setDeleteMenuId] = useState<string | null>(null);

  const longPressTimerRef = useRef<number | null>(null);

  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatPanelRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);

  const [error, setError] = useState<string | null>(null);

  async function loadThreads() {
    const [messagesRes, profilesRes] = await Promise.all([
      supabase
        .from("messages")
        .select(
          "id, customer_id, sender_id, sender_role, body, image_url, is_read, created_at"
        )
        .order("created_at", { ascending: false }),

      supabase
        .from("profiles")
        .select("user_id, username")
        .eq("role", "customer")
        .order("username", { ascending: true }),
    ]);

    if (messagesRes.error) {
      setError(messagesRes.error.message);
      return [];
    }

    if (profilesRes.error) {
      setError(profilesRes.error.message);
      return [];
    }

    const customerList = (profilesRes.data as Profile[]) ?? [];
    const messages = (messagesRes.data as Message[]) ?? [];

    const latestByCustomer = new Map<string, Message>();
    const unreadByCustomer = new Map<string, number>();

    messages.forEach((message) => {
      if (!latestByCustomer.has(message.customer_id)) {
        latestByCustomer.set(message.customer_id, message);
      }

      if (message.sender_role === "customer" && !message.is_read) {
        unreadByCustomer.set(
          message.customer_id,
          (unreadByCustomer.get(message.customer_id) ?? 0) + 1
        );
      }
    });

    const result: Thread[] = customerList.map((customer) => ({
      customerId: customer.user_id,
      username: customer.username,
      lastMessage: latestByCustomer.get(customer.user_id) ?? null,
      unreadCount: unreadByCustomer.get(customer.user_id) ?? 0,
    }));

    result.sort((a, b) => {
      if (!a.lastMessage && !b.lastMessage) {
        return a.username.localeCompare(b.username);
      }

      if (!a.lastMessage) return 1;
      if (!b.lastMessage) return -1;

      return (
        new Date(b.lastMessage.created_at).getTime() -
        new Date(a.lastMessage.created_at).getTime()
      );
    });

    setThreads(result);

    return result;
  }

  function toggleCustomer(customerId: string) {
    setSelectedCustomers((prev) => {
      const next = new Set(prev);

      if (next.has(customerId)) {
        next.delete(customerId);
      } else {
        next.add(customerId);
      }

      return next;
    });
  }

  function toggleAllCustomers() {
    const visibleIds = filteredThreads.map(
      (thread) => thread.customerId
    );

    setSelectedCustomers((prev) => {
      const allVisibleSelected =
        visibleIds.length > 0 &&
        visibleIds.every((id) => prev.has(id));

      const next = new Set(prev);

      if (allVisibleSelected) {
        visibleIds.forEach((id) => next.delete(id));
      } else {
        visibleIds.forEach((id) => next.add(id));
      }

      return next;
    });
  }

  function changeView(mode: ViewMode) {
    setViewMode(mode);
    setSelectedCustomers(new Set());
  }

  async function openThread(customerId: string) {
    setSelected(customerId);
    selectedRef.current = customerId;
    setDeleteMenuId(null);
    setImageUrls({});
    setThread([]);

    const { data, error: threadError } = await supabase
      .from("messages")
      .select("*")
      .eq("customer_id", customerId)
      .order("created_at", { ascending: true });

    if (threadError) {
      setError(threadError.message);
      setThread([]);
      return;
    }

    const loadedMessages = (data as Message[]) ?? [];

    setThread(loadedMessages);

    const imageMessages = loadedMessages.filter(
      (message) => message.image_url
    );

    if (imageMessages.length > 0) {
      const results = await Promise.all(
        imageMessages.map(async (message) => {
          const { data: signedData } = await supabase.storage
            .from("message-image")
            .createSignedUrl(message.image_url!, 60 * 60);

          return {
            id: message.id,
            url: signedData?.signedUrl ?? null,
          };
        })
      );

      const signedUrls: Record<string, string> = {};

      results.forEach((result) => {
        if (result.url) {
          signedUrls[result.id] = result.url;
        }
      });

      setImageUrls(signedUrls);
    }

    const { error: readError } = await supabase
      .from("messages")
      .update({ is_read: true })
      .eq("customer_id", customerId)
      .eq("sender_role", "customer")
      .eq("is_read", false);

    if (readError) {
      console.error("Could not mark messages as read:", readError);
      return;
    }

    setThread((prev) =>
      prev.map((message) =>
        message.sender_role === "customer" && !message.is_read
          ? { ...message, is_read: true }
          : message
      )
    );

    setThreads((prev) =>
      prev.map((item) =>
        item.customerId === customerId
          ? { ...item, unreadCount: 0 }
          : item
      )
    );
  }

  function canDeleteMessage(message: Message) {
    return message.sender_role === "admin";
  }

  function clearLongPress() {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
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

    setThread((prev) =>
      prev.filter((item) => item.id !== message.id)
    );

    setImageUrls((prev) => {
      const next = { ...prev };
      delete next[message.id];
      return next;
    });

    await loadThreads();

    if (message.image_url) {
      await supabase.storage
        .from("message-image")
        .remove([message.image_url]);
    }

    setDeletingId(null);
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

  useEffect(() => {
    let active = true;

    async function initialize() {
      await loadThreads();

      if (!active) return;

      setLoading(false);
    }

    initialize();
    markCategoryRead("messages");

    const channel = supabase
      .channel(`admin-messages-${Date.now()}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
        },
        async (payload) => {
          const newMessage = payload.new as Message;

          setThreads((prev) => {
            const existing = prev.find(
              (item) => item.customerId === newMessage.customer_id
            );

            if (!existing) {
              return prev;
            }

            const updated = prev.map((item) =>
              item.customerId === newMessage.customer_id
                ? {
                    ...item,
                    lastMessage: newMessage,
                    unreadCount:
                      newMessage.sender_role === "customer"
                        ? item.unreadCount + 1
                        : item.unreadCount,
                  }
                : item
            );

            return updated.sort((a, b) => {
              if (!a.lastMessage) return 1;
              if (!b.lastMessage) return -1;

              return (
                new Date(b.lastMessage.created_at).getTime() -
                new Date(a.lastMessage.created_at).getTime()
              );
            });
          });

          const currentCustomer = selectedRef.current;

          if (currentCustomer === newMessage.customer_id) {
            setThread((prev) => {
              if (prev.some((message) => message.id === newMessage.id)) {
                return prev;
              }

              return [...prev, newMessage];
            });

            if (newMessage.sender_role === "customer") {
              await supabase
                .from("messages")
                .update({ is_read: true })
                .eq("id", newMessage.id);
            }
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "messages",
        },
        (payload) => {
          const updatedMessage = payload.new as Message;

          setThread((prev) =>
            prev.map((message) =>
              message.id === updatedMessage.id
                ? { ...message, ...updatedMessage }
                : message
            )
          );

          setThreads((prev) =>
            prev.map((item) => {
              if (item.customerId !== updatedMessage.customer_id) {
                return item;
              }

              const wasUnread =
                updatedMessage.sender_role === "customer" &&
                !updatedMessage.is_read;

              return {
                ...item,
                lastMessage:
                  item.lastMessage?.id === updatedMessage.id
                    ? updatedMessage
                    : item.lastMessage,
                unreadCount: wasUnread
                  ? item.unreadCount
                  : item.unreadCount,
              };
            })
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
        async (payload) => {
          const deletedMessage = payload.old as Message;

          setThread((prev) =>
            prev.filter((message) => message.id !== deletedMessage.id)
          );

          setImageUrls((prev) => {
            const next = { ...prev };
            delete next[deletedMessage.id];
            return next;
          });

          setDeleteMenuId(null);

          await loadThreads();
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selected) return;

    requestAnimationFrame(() => {
      chatPanelRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }, [selected]);

  useEffect(() => {
    if (!selected || thread.length === 0) return;

    const scrollToLatest = () => {
      const container = messagesContainerRef.current;

      if (!container) return;

      container.scrollTop = container.scrollHeight;
    };

    requestAnimationFrame(scrollToLatest);

    const frame = requestAnimationFrame(scrollToLatest);
    const timer = window.setTimeout(scrollToLatest, 250);

    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [selected, thread.length, imageUrls]);

  async function handleReply(e: React.FormEvent) {
    e.preventDefault();

    const recipients =
      selectedCustomers.size > 0
        ? Array.from(selectedCustomers)
        : selected
          ? [selected]
          : [];

    if (recipients.length === 0 || (!reply.trim() && !selectedImage)) {
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return;

    setSending(true);
    setError(null);

    let compressedImage: File | null = null;

    if (selectedImage) {
      if (selectedImage.size > 20 * 1024 * 1024) {
        setError("Image is too large. Maximum size is 20MB.");
        setSending(false);
        return;
      }

      compressedImage = await imageCompression(selectedImage, {
        maxSizeMB: 0.8,
        maxWidthOrHeight: 1600,
        useWebWorker: true,
      });
    }

    for (const customerId of recipients) {
      let imagePath: string | null = null;

      if (compressedImage) {
        const filename = `${Date.now()}-${Math.random()
          .toString(36)
          .slice(2)}.jpg`;

        imagePath = `${customerId}/${filename}`;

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
        customer_id: customerId,
        sender_id: user.id,
        sender_role: "admin",
        body: reply.trim(),
        image_url: imagePath,
      });

      if (error) {
        setError(error.message);
        setSending(false);
        return;
      }
    }

    setSending(false);
    setReply("");
    setSelectedImage(null);
    setImagePreview(null);
    setSelectedCustomers(new Set());

    if (selected) {
      await openThread(selected);
    } else {
      await loadThreads();
    }
  }

  const allVisibleSelected =
    filteredThreads.length > 0 &&
    filteredThreads.every((item) =>
      selectedCustomers.has(item.customerId)
    );

  if (loading) {
    return <LoadingSpinner label="Loading messages…" />;
  }

  return (
    <div className="grid gap-4 md:grid-cols-[280px_1fr]">
      <div className="card flex max-h-[70vh] flex-col p-2">
        <div className="mb-3 flex items-center justify-between gap-2 px-1">
          <h2 className="text-sm font-bold text-white">
            Messages
          </h2>

          {filteredThreads.length > 0 && (
            <button
              type="button"
              onClick={toggleAllCustomers}
              className="text-xs font-bold text-accent-400 hover:text-accent-300"
            >
              {allVisibleSelected ? "Deselect All" : "Select All"}
            </button>
          )}
        </div>

        <div className="mb-2 grid grid-cols-2 gap-1 rounded-lg bg-base-900 p-1">
          <button
            type="button"
            onClick={() => changeView("inbox")}
            className={clsx(
              "rounded-md px-2 py-2 text-xs font-bold transition",
              viewMode === "inbox"
                ? "bg-accent-500 text-base-950"
                : "text-gray-400 hover:bg-base-800 hover:text-gray-200"
            )}
          >
            Inbox
          </button>

          <button
            type="button"
            onClick={() => changeView("all")}
            className={clsx(
              "rounded-md px-2 py-2 text-xs font-bold transition",
              viewMode === "all"
                ? "bg-accent-500 text-base-950"
                : "text-gray-400 hover:bg-base-800 hover:text-gray-200"
            )}
          >
            All Customers
          </button>
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customer..."
          className="input-field mb-2 w-full"
        />

        <div className="min-h-0 flex-1 overflow-y-auto">
          {filteredThreads.length === 0 ? (
            <p className="p-4 text-center text-sm text-gray-500">
              {viewMode === "inbox"
                ? "No conversations yet."
                : "No customers found."}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-1">
              {filteredThreads.map((threadItem) => (
                <div
                  key={threadItem.customerId}
                  className={clsx(
                    "flex items-center gap-2 rounded-lg px-2",
                    selected === threadItem.customerId
                      ? "bg-base-700"
                      : "hover:bg-base-800"
                  )}
                >
                  <input
                    type="checkbox"
                    checked={selectedCustomers.has(
                      threadItem.customerId
                    )}
                    onChange={() =>
                      toggleCustomer(threadItem.customerId)
                    }
                    className="h-4 w-4"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      openThread(threadItem.customerId)
                    }
                    className="flex flex-1 items-center justify-between py-2.5 text-left text-sm text-gray-300"
                  >
                    <span className="truncate">
                      {threadItem.username}
                    </span>

                    {threadItem.unreadCount > 0 && (
                      <span className="ml-1 rounded-full bg-accent-500 px-2 py-0.5 text-[10px] font-bold text-base-950">
                        {threadItem.unreadCount}
                      </span>
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div
        ref={chatPanelRef}
        className="card flex min-h-[50vh] flex-col p-4"
      >
        {!selected ? (
          <EmptyState
            title="Select a conversation"
            description="Pick a customer from the list to view or start a conversation."
          />
        ) : (
          <>
            <div className="mb-3 border-b border-base-700 pb-3">
              <p className="text-sm text-gray-400">
                Conversation with
              </p>

              <p className="text-lg font-bold text-white">
                {threads.find(
                  (item) => item.customerId === selected
                )?.username ?? "Customer"}
              </p>
            </div>

            <div
              ref={messagesContainerRef}
              className="h-[50vh] space-y-3 overflow-y-auto"
            >
              {thread.length === 0 ? (
                <p className="py-10 text-center text-sm text-gray-500">
                  No messages yet. Start the conversation below.
                </p>
              ) : (
                thread.map((message) => {
                  const isOwnAdminMessage =
                    message.sender_role === "admin";

                  const isDeleteOpen =
                    deleteMenuId === message.id;

                  return (
                    <div
                      key={message.id}
                      className={clsx(
                        "flex",
                        message.sender_role === "admin"
                          ? "justify-end"
                          : "justify-start"
                      )}
                    >
                      <div
                        className="relative max-w-[80%]"
                        data-message-delete-menu
                        onPointerDown={() =>
                          startLongPress(message)
                        }
                        onPointerUp={clearLongPress}
                        onPointerCancel={clearLongPress}
                        onPointerLeave={clearLongPress}
                        onContextMenu={(event) => {
                          if (!canDeleteMessage(message)) return;

                          event.preventDefault();
                          clearLongPress();
                          setDeleteMenuId(message.id);
                        }}
                      >
                        <div
                          className={clsx(
                            "rounded-2xl px-4 py-2 text-sm select-none",
                            message.sender_role === "admin"
                              ? "bg-gold-gradient text-base-950"
                              : "border border-base-600 bg-base-900 text-gray-200"
                          )}
                        >
                          {message.image_url &&
                            imageUrls[message.id] && (
                              <a
                                href={imageUrls[message.id]}
                                target="_blank"
                                rel="noopener noreferrer"
                                onPointerDown={(event) =>
                                  event.stopPropagation()
                                }
                              >
                                <img
                                  src={imageUrls[message.id]}
                                  alt="Message attachment"
                                  onLoad={() => {
                                    requestAnimationFrame(() => {
                                      const container =
                                        messagesContainerRef.current;

                                      if (container) {
                                        container.scrollTop =
                                          container.scrollHeight;
                                      }
                                    });
                                  }}
                                  className="mb-2 max-h-64 max-w-full cursor-pointer rounded-lg object-contain"
                                />
                              </a>
                            )}

                          <p className="whitespace-pre-wrap">
                            {message.body}
                          </p>

                          <p className="mt-1 text-[10px] opacity-70">
                            {new Date(
                              message.created_at
                            ).toLocaleString()}
                          </p>

                          {message.sender_role === "admin" && (
                            <p
                              className={clsx(
                                "mt-0.5 text-[10px]",
                                message.is_read
                                  ? "text-base-950/70"
                                  : "text-base-950/50"
                              )}
                            >
                              {message.is_read
                                ? "✓ Read"
                                : "● Unread"}
                            </p>
                          )}
                        </div>

                        {isOwnAdminMessage && isDeleteOpen && (
                          <div
                            className="absolute right-0 top-full z-50 mt-2 min-w-[120px] rounded-xl border border-base-600 bg-base-950 p-1 shadow-xl"
                            data-message-delete-menu
                            onPointerDown={(event) =>
                              event.stopPropagation()
                            }
                          >
                            <button
                              type="button"
                              onClick={() =>
                                handleDelete(message)
                              }
                              disabled={
                                deletingId === message.id
                              }
                              className="w-full rounded-lg px-3 py-2 text-left text-xs font-semibold text-red-400 transition hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"
                            >
                              {deletingId === message.id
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
            </div>

            {error && (
              <div className="mt-2">
                <ErrorState message={error} />
              </div>
            )}

            <form
              onSubmit={handleReply}
              className="mt-3 flex gap-2"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];

                  if (file) {
                    setSelectedImage(file);
                    setImagePreview(
                      URL.createObjectURL(file)
                    );
                  }
                }}
              />

              {imagePreview && (
                <div className="mb-2">
                  <img
                    src={imagePreview}
                    alt="Selected image"
                    className="h-20 w-20 rounded-lg object-cover"
                  />
                </div>
              )}

              <input
                className="input-field flex-1"
                placeholder="Type a reply…"
                value={reply}
                onChange={(e) => setReply(e.target.value)}
              />

              <button
                type="button"
                onClick={() =>
                  fileInputRef.current?.click()
                }
                className="btn-secondary px-4"
              >
                📷
              </button>

              <button
                type="submit"
                disabled={
                  sending ||
                  (!reply.trim() && !selectedImage)
                }
                className="btn-primary px-5"
              >
                {sending
                  ? "Sending…"
                  : selectedCustomers.size > 1
                    ? `Send to ${selectedCustomers.size}`
                    : "Reply"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}