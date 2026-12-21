"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import AdminTable from "@/components/AdminTable";
import Modal from "@/components/Modal";
import StatusBadge from "@/components/StatusBadge";
import {
  LoadingSpinner,
  ErrorState,
} from "@/components/Feedback";
import type { Product } from "@/types/database";

type ClaimRow = {
  id: string;
  claimable_offer_id: string | null;
  offer_id: string | null;
  user_id: string;
  product_id: string | null;
  status:
    | "pending"
    | "approved"
    | "rejected"
    | "completed";
  approval_message: string | null;
  completion_message: string | null;
  created_at: string;
  updated_at: string;
  username: string;
  email: string | null;
  offer_title: string;
  product_name: string;
};

type LoginMode = "login" | "loaded";

export default function OfferClaimsManager() {
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<ClaimRow[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] =
    useState("all");

  const [selected, setSelected] =
    useState<ClaimRow | null>(null);

  const [editProductId, setEditProductId] =
    useState("");

  const [status, setStatus] =
    useState<ClaimRow["status"]>("pending");

  const [message, setMessage] =
    useState("");

  const [loginMode, setLoginMode] =
    useState<LoginMode>("login");

  const [loginId, setLoginId] =
    useState("");

  const [loginPassword, setLoginPassword] =
    useState("");

  const [existingLoginDetailId, setExistingLoginDetailId] =
    useState<string | null>(null);

  const [existingLoginId, setExistingLoginId] =
    useState("");

  const [existingLoginPassword, setExistingLoginPassword] =
    useState("");

  const [saving, setSaving] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);

    const {
      data: claims,
      error: claimsError,
    } = await supabase
      .from("offer_claims")
      .select("*")
      .order("created_at", {
        ascending: false,
      });

    if (claimsError) {
      setError(claimsError.message);
      setLoading(false);
      return;
    }

    const claimRows = claims ?? [];

    const userIds = [
      ...new Set(
        claimRows.map(
          (c: any) => c.user_id
        )
      ),
    ];

    const specialOfferIds = [
      ...new Set(
        claimRows
          .map(
            (c: any) =>
              c.claimable_offer_id
          )
          .filter(Boolean)
      ),
    ];

    const regularOfferIds = [
      ...new Set(
        claimRows
          .map(
            (c: any) =>
              c.offer_id
          )
          .filter(Boolean)
      ),
    ];

    const productIds = [
      ...new Set(
        claimRows
          .map(
            (c: any) => c.product_id
          )
          .filter(Boolean)
      ),
    ];

    const [
      { data: profiles },
      { data: offers },
      { data: regularOffers },
      { data: claimProducts },
      { data: enabledProducts },
    ] = await Promise.all([
      userIds.length
        ? supabase
            .from("profiles")
            .select(
              "user_id, username, email"
            )
            .in(
              "user_id",
              userIds
            )
        : Promise.resolve({
            data: [],
          }),

      specialOfferIds.length
        ? supabase
            .from("claimable_offers")
            .select(
              "id, title"
            )
            .in(
              "id",
              specialOfferIds
            )
        : Promise.resolve({
            data: [],
          }),

      regularOfferIds.length
        ? supabase
            .from("offers")
            .select(
              "id, title"
            )
            .in(
              "id",
              regularOfferIds
            )
        : Promise.resolve({
            data: [],
          }),

      productIds.length
        ? supabase
            .from("products")
            .select(
              "id, name"
            )
            .in(
              "id",
              productIds
            )
        : Promise.resolve({
            data: [],
          }),

      supabase
        .from("products")
        .select("*")
        .eq("enabled", true)
        .order("display_order", {
          ascending: true,
        }),
    ]);

    if (enabledProducts) {
      setProducts(
        enabledProducts as Product[]
      );
    }

    const merged: ClaimRow[] =
      claimRows.map(
        (claim: any) => ({
          ...claim,

          username:
            (profiles ?? []).find(
              (p: any) =>
                p.user_id ===
                claim.user_id
            )?.username ??
            "Unknown",

          email:
            (profiles ?? []).find(
              (p: any) =>
                p.user_id ===
                claim.user_id
            )?.email ??
            null,

          offer_title:
            (offers ?? []).find(
              (o: any) =>
                o.id ===
                claim.claimable_offer_id
            )?.title ??
            (regularOffers ?? []).find(
              (o: any) =>
                o.id ===
                claim.offer_id
            )?.title ??
            "Unknown Offer",

          product_name:
            (claimProducts ?? []).find(
              (p: any) =>
                p.id ===
                claim.product_id
            )?.name ??
            "Not selected",
        })
      );

    setRows(merged);
    setLoading(false);
  }

  useEffect(() => {
    load();

    const channel = supabase
      .channel(
        "admin-offer-claims-manager"
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "offer_claims",
        },
        () => {
          load();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(
        channel
      );
    };

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q =
      search.toLowerCase();

    return rows.filter((row) => {
      const matchesStatus =
        statusFilter === "all" ||
        row.status ===
          statusFilter;

      const matchesSearch =
        !q ||
        row.username
          .toLowerCase()
          .includes(q) ||
        (row.email ?? "")
          .toLowerCase()
          .includes(q) ||
        row.offer_title
          .toLowerCase()
          .includes(q) ||
        row.product_name
          .toLowerCase()
          .includes(q);

      return (
        matchesStatus &&
        matchesSearch
      );
    });
  }, [
    rows,
    search,
    statusFilter,
  ]);

  async function loadExistingLoginDetails(
    row: ClaimRow
  ) {
    setExistingLoginDetailId(
      null
    );
    setExistingLoginId("");
    setExistingLoginPassword("");

    if (
      !row.product_id ||
      row.product_name ===
        "Not selected"
    ) {
      return;
    }

    const {
      data,
      error: loginError,
    } = await supabase
      .from(
        "customer_login_details"
      )
      .select(
        "id, login_id, login_password"
      )
      .eq(
        "user_id",
        row.user_id
      )
      .eq(
        "product_id",
        row.product_id
      )
      .order(
        "updated_at",
        {
          ascending: false,
        }
      )
      .limit(1);

    if (loginError) {
      console.error(
        "Could not load existing login details:",
        loginError
      );
      return;
    }

    const existing =
      data?.[0];

    if (existing) {
      setExistingLoginDetailId(
        existing.id
      );

      setExistingLoginId(
        existing.login_id ??
          ""
      );

      setExistingLoginPassword(
        existing.login_password ??
          ""
      );

      setLoginId(
        existing.login_id ??
          ""
      );

      setLoginPassword(
        existing.login_password ??
          ""
      );
    }
  }

  async function openDetail(
    row: ClaimRow
  ) {
    setSelected(row);

    setEditProductId(
      row.product_id ?? ""
    );

    setStatus(row.status);
    setError(null);

    setLoginMode("login");
    setLoginId("");
    setLoginPassword("");

    setExistingLoginDetailId(
      null
    );

    setExistingLoginId("");
    setExistingLoginPassword("");

    if (row.status === "approved") {
      setMessage(
        row.approval_message ??
          ""
      );
    } else if (
      row.status ===
      "completed"
    ) {
      setMessage(
        row.completion_message ??
          ""
      );
    } else {
      setMessage("");
    }

    if (row.product_id) {
      await loadExistingLoginDetails(
        row
      );
    }
  }

  function getCurrentProduct() {
    return products.find(
      (product) =>
        product.id ===
        editProductId
    );
  }

  function getCurrentSelectedRow(): ClaimRow | null {
    if (!selected) {
      return null;
    }

    const currentProduct =
      getCurrentProduct();

    return {
      ...selected,
      product_id:
        currentProduct?.id ??
        null,
      product_name:
        currentProduct?.name ??
        "Not selected",
    };
  }

  function handlePlatformChange(
    productId: string
  ) {
    setEditProductId(
      productId
    );

    /*
     * Update the visible selected row immediately.
     * This makes the Game section above the dropdown
     * change instantly without waiting for Save.
     */
    setSelected((current) => {
      if (!current) {
        return current;
      }

      const product =
        products.find(
          (item) =>
            item.id ===
            productId
        );

      return {
        ...current,
        product_id:
          product?.id ??
          null,
        product_name:
          product?.name ??
          "Not selected",
      };
    });

    /*
     * The platform changed, so credentials must be
     * loaded again for the newly selected platform.
     */
    setExistingLoginDetailId(
      null
    );
    setExistingLoginId("");
    setExistingLoginPassword("");
    setLoginId("");
    setLoginPassword("");

    if (!productId) {
      return;
    }

    const product =
      products.find(
        (item) =>
          item.id ===
          productId
      );

    if (!product || !selected) {
      return;
    }

    const rowForLoginLookup: ClaimRow =
      {
        ...selected,
        product_id:
          product.id,
        product_name:
          product.name,
      };

    loadExistingLoginDetails(
      rowForLoginLookup
    );
  }

  function getCompletionMessage(
    row: ClaimRow,
    mode: LoginMode
  ) {
    return `🎮 Your ${row.product_name} FREEPLAY account is ready. Check Login Details for your ID and password.`;
  }

  async function saveLoginDetails(
    row: ClaimRow
  ): Promise<{
    changed: boolean;
    error: string | null;
  }> {
    if (
      !row.product_id
    ) {
      return {
        changed: false,
        error:
          "Please select a game/platform before adding login details.",
      };
    }

    if (
      loginMode !== "login"
    ) {
      return {
        changed: false,
        error: null,
      };
    }

    const trimmedId =
      loginId.trim();

    const trimmedPassword =
      loginPassword.trim();

    if (
      !trimmedId ||
      !trimmedPassword
    ) {
      return {
        changed: false,
        error:
          "Please enter both the ID and password.",
      };
    }

    const credentialsChanged =
      !existingLoginDetailId ||
      existingLoginId !==
        trimmedId ||
      existingLoginPassword !==
        trimmedPassword;

    if (!credentialsChanged) {
      return {
        changed: false,
        error: null,
      };
    }

    if (existingLoginDetailId) {
      const {
        error: updateError,
      } = await supabase
        .from(
          "customer_login_details"
        )
        .update({
          login_id:
            trimmedId,
          login_password:
            trimmedPassword,
          is_read: false,
          updated_at:
            new Date().toISOString(),
        })
        .eq(
          "id",
          existingLoginDetailId
        );

      if (updateError) {
        return {
          changed: false,
          error:
            updateError.message,
        };
      }

      return {
        changed: true,
        error: null,
      };
    }

    const {
      error: insertError,
    } = await supabase
      .from(
        "customer_login_details"
      )
      .insert({
        user_id:
          row.user_id,
        product_id:
          row.product_id,
        game_name:
          row.product_name,
        login_id:
          trimmedId,
        login_password:
          trimmedPassword,
        is_read: false,
      });

    if (insertError) {
      return {
        changed: false,
        error:
          insertError.message,
      };
    }

    return {
      changed: true,
      error: null,
    };
  }

  async function sendCredentialUpdateNotification(
    row: ClaimRow
  ) {
    const {
      error: notificationError,
    } = await supabase
      .from("notifications")
      .insert({
        user_id:
          row.user_id,
        title:
          "Login Details Updated 🔐",
        message:
          `🎮 ${row.product_name} account login details have been updated.\n\nCheck Login Details for your updated ID and password.`,
      });

    if (notificationError) {
      throw new Error(
        notificationError.message
      );
    }
  }

  async function handleSave() {
    if (!selected) {
      return;
    }

    setSaving(true);
    setError(null);

    const selectedProduct =
      products.find(
        (product) =>
          product.id ===
          editProductId
      );

    const selectedForSave: ClaimRow = {
      ...selected,
      product_id:
        selectedProduct?.id ??
        null,
      product_name:
        selectedProduct?.name ??
        "Not selected",
    };

    const trimmedMessage =
      message.trim();

    if (
      status === "completed" &&
      !selectedForSave.product_id
    ) {
      setError(
        "Please select a game/platform before completing the FREEPLAY."
      );
      setSaving(false);
      return;
    }

    if (
      status === "completed" &&
      loginMode === "login"
    ) {
      const loginResult =
        await saveLoginDetails(
          selectedForSave
        );

      if (loginResult.error) {
        setError(
          loginResult.error
        );
        setSaving(false);
        return;
      }

      if (
        loginResult.changed &&
        selectedForSave.product_id
      ) {
        try {
          /*
           * Only send a separate update notification
           * when an EXISTING login detail was changed.
           *
           * New login details will be communicated
           * through the FREEPLAY completion notification.
           */
          if (
            existingLoginDetailId
          ) {
            await sendCredentialUpdateNotification(
              selectedForSave
            );
          }
        } catch (
          notificationError
        ) {
          setError(
            `Login details were saved, but the notification could not be sent: ${
              notificationError instanceof
              Error
                ? notificationError.message
                : "Unknown error"
            }`
          );
          setSaving(false);
          return;
        }
      }
    }

    let finalMessage =
      trimmedMessage;

    /*
     * Completion message is generated automatically
     * using the currently selected platform.
     */
    if (
      status === "completed"
    ) {
      finalMessage =
        getCompletionMessage(
          selectedForSave,
          loginMode
        );
    }

    const {
      error: updateError,
    } = await supabase
      .from("offer_claims")
      .update({
        status,

        product_id:
          selectedForSave.product_id,

        approval_message:
          status === "approved"
            ? finalMessage ||
              null
            : null,

        completion_message:
          status === "completed"
            ? finalMessage
            : null,
      })
      .eq(
        "id",
        selected.id
      );

    if (updateError) {
      setError(
        updateError.message
      );
      setSaving(false);
      return;
    }

    setSaving(false);
    setSelected(null);
    await load();
  }

  const currentProductName =
    selected?.product_name ??
    "Not selected";

  if (loading) {
    return (
      <LoadingSpinner
        label="Loading special offer claims…"
      />
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-white">
        Special Offer Claims
      </h1>

      <div className="flex flex-wrap gap-3">
        <input
          className="input-field max-w-xs"
          placeholder="Search customer, offer, game…"
          value={search}
          onChange={(e) =>
            setSearch(
              e.target.value
            )
          }
        />

        <select
          className="input-field max-w-[160px]"
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(
              e.target.value
            )
          }
        >
          <option value="all">
            All statuses
          </option>

          <option value="pending">
            Pending
          </option>

          <option value="approved">
            Approved
          </option>

          <option value="rejected">
            Rejected
          </option>

          <option value="completed">
            Completed
          </option>
        </select>
      </div>

      <AdminTable<ClaimRow>
        rows={filtered}
        emptyMessage="No special offer claims found."
        columns={[
          {
            header: "Customer",
            render: (row) => (
              <div>
                <div className="font-medium text-gray-900">
                  {row.username}
                </div>

                {row.email && (
                  <div className="text-xs text-gray-500">
                    {row.email}
                  </div>
                )}
              </div>
            ),
          },

          {
            header: "Offer",
            render: (row) =>
              row.offer_title,
          },

          {
            header: "Game",
            render: (row) =>
              row.product_name,
          },

          {
            header: "Status",
            render: (row) => (
              <StatusBadge
                status={
                  row.status
                }
              />
            ),
          },

          {
            header: "Date",
            render: (row) =>
              new Date(
                row.created_at
              ).toLocaleDateString(),
          },

          {
            header: "",
            render: (row) => (
              <button
                onClick={() =>
                  openDetail(
                    row
                  )
                }
                className="text-accent-400 hover:underline"
              >
                Open
              </button>
            ),
          },
        ]}
      />

      <Modal
        open={!!selected}
        onClose={() =>
          setSelected(null)
        }
        title={
          selected?.claimable_offer_id
            ? "FREEPLAY Claim"
            : "Offer Booking"
        }
      >
        {selected && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-gray-500">
                  Customer
                </p>

                <p className="font-medium text-gray-200">
                  {
                    selected.username
                  }
                </p>

                {selected.email && (
                  <p className="text-gray-400">
                    {selected.email}
                  </p>
                )}
              </div>

              <div>
                <p className="text-gray-500">
                  Offer
                </p>

                <p className="font-medium text-gray-200">
                  {
                    selected.offer_title
                  }
                </p>
              </div>

              <div>
                <p className="text-gray-500">
                  Game
                </p>

                <p className="font-semibold text-accent-400">
                  {currentProductName}
                </p>

                <div className="mt-2">
                  <label className="label-text">
                    Change Platform
                  </label>

                  <select
                    className="input-field mt-1"
                    value={
                      editProductId
                    }
                    onChange={(e) =>
                      handlePlatformChange(
                        e.target.value
                      )
                    }
                  >
                    <option value="">
                      Not selected
                    </option>

                    {products.map(
                      (product) => (
                        <option
                          key={
                            product.id
                          }
                          value={
                            product.id
                          }
                        >
                          {
                            product.name
                          }
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              <div>
                <p className="text-gray-500">
                  Submitted
                </p>

                <p className="text-gray-200">
                  {new Date(
                    selected.created_at
                  ).toLocaleString()}
                </p>
              </div>
            </div>

            {selected.claimable_offer_id &&
            selected.status ===
              "pending" && (
              <div className="rounded-xl border border-yellow-500/20 bg-yellow-500/5 p-4">
                <p className="text-sm font-semibold text-yellow-400">
                  📸 Verify the player's completed tasks
                </p>

                <p className="mt-1 text-xs leading-5 text-white/60">
                  The player sent the proof through Facebook Messenger. Verify it manually before approving this claim.
                </p>
              </div>
            )}

            {selected.status ===
              "approved" &&
              !editProductId && (
                <div className="rounded-xl border border-accent-500/20 bg-accent-500/5 p-4">
                  <p className="text-sm font-semibold text-accent-400">
                    ⏳ Waiting for game selection
                  </p>

                  <p className="mt-1 text-xs leading-5 text-white/60">
                    The player has been approved but has not selected a game yet.
                  </p>
                </div>
              )}

            {selected.status ===
              "approved" &&
              editProductId && (
                <div className="rounded-xl border border-green-500/20 bg-green-500/5 p-4">
                  <p className="text-sm font-semibold text-green-400">
                    🎮 Game selected
                  </p>

                  <p className="mt-1 text-xs text-white/60">
                    The selected platform is{" "}
                    <strong className="text-white">
                      {
                        selected.product_name
                      }
                    </strong>
                    . Complete the FREEPLAY and provide the login details below.
                  </p>
                </div>
              )}

            <div>
              <label className="label-text">
                Status
              </label>

              <select
                className="input-field"
                value={status}
                onChange={(e) => {
                  const newStatus =
                    e.target
                      .value as ClaimRow["status"];

                  setStatus(
                    newStatus
                  );

                  if (
                    newStatus ===
                    "approved"
                  ) {
                    setMessage("");
                  }

                  if (
                    newStatus ===
                    "completed"
                  ) {
                    const currentRow =
                      getCurrentSelectedRow();

                    if (
                      currentRow
                    ) {
                      setMessage(
                        getCompletionMessage(
                          currentRow,
                          loginMode
                        )
                      );
                    }
                  }

                  if (
                    newStatus !==
                      "completed" &&
                    newStatus !==
                      "approved"
                  ) {
                    setMessage("");
                  }
                }}
              >
                <option value="pending">
                  Pending
                </option>

                <option value="approved">
                  Approved
                </option>

                <option value="rejected">
                  Rejected
                </option>

                <option value="completed">
                  Completed
                </option>
              </select>
            </div>

            {status ===
              "approved" && (
              <div>
                <label className="label-text">
                  Approval Message
                </label>

                <textarea
                  className="input-field min-h-[100px] resize-y"
                  placeholder="Optional approval message..."
                  value={message}
                  onChange={(e) =>
                    setMessage(
                      e.target.value
                    )
                  }
                />
              </div>
            )}

            {status ===
              "completed" &&
              editProductId && (
              <div className="space-y-4 rounded-2xl border border-accent-500/20 bg-accent-500/5 p-4">
                <div>
                  <h3 className="font-bold text-white">
                    🔐 FREEPLAY Account
                  </h3>

                  <p className="mt-1 text-xs leading-5 text-white/60">
                    Choose how this FREEPLAY account was completed.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMode(
                        "login"
                      );

                      const currentRow =
                        getCurrentSelectedRow();

                      if (
                        currentRow
                      ) {
                        setMessage(
                          getCompletionMessage(
                            currentRow,
                            "login"
                          )
                        );
                      }
                    }}
                    className={`rounded-xl px-3 py-3 text-xs font-bold transition ${
                      loginMode ===
                      "login"
                        ? "bg-accent-500 text-white"
                        : "bg-white/5 text-white/60 hover:bg-white/10"
                    }`}
                  >
                    🔐 Send Login Details
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setLoginMode(
                        "loaded"
                      );

                      const currentRow =
                        getCurrentSelectedRow();

                      if (
                        currentRow
                      ) {
                        setMessage(
                          getCompletionMessage(
                            currentRow,
                            "loaded"
                          )
                        );
                      }
                    }}
                    className={`rounded-xl px-3 py-3 text-xs font-bold transition ${
                      loginMode ===
                      "loaded"
                        ? "bg-green-500/20 text-green-400"
                        : "bg-white/5 text-white/60 hover:bg-white/10"
                    }`}
                  >
                    ✅ Account Loaded
                  </button>
                </div>

                {loginMode ===
                  "login" && (
                  <div className="space-y-3 rounded-xl border border-white/10 bg-black/20 p-4">
                    <div>
                      <label className="label-text">
                        Login ID
                      </label>

                      <input
                        className="input-field"
                        placeholder="Enter account ID"
                        value={loginId}
                        onChange={(e) =>
                          setLoginId(
                            e.target
                              .value
                          )
                        }
                      />
                    </div>

                    <div>
                      <label className="label-text">
                        Password
                      </label>

                      <input
                        type="text"
                        className="input-field"
                        placeholder="Enter password"
                        value={
                          loginPassword
                        }
                        onChange={(e) =>
                          setLoginPassword(
                            e.target
                              .value
                          )
                        }
                      />
                    </div>

                    {existingLoginDetailId && (
                      <div className="rounded-lg bg-accent-500/10 p-3">
                        <p className="text-xs font-semibold text-accent-400">
                          Existing login details loaded
                        </p>

                        <p className="mt-1 text-xs text-white/50">
                          Save only when the ID or password has changed.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {loginMode ===
                  "loaded" && (
                  <div className="rounded-xl border border-green-500/20 bg-green-500/10 p-4">
                    <p className="text-sm font-semibold text-green-400">
                      ✓ Account will be marked as loaded successfully.
                    </p>

                    <p className="mt-1 text-xs leading-5 text-white/50">
                      No login details will be added or changed.
                    </p>
                  </div>
                )}

                <div>
                  <label className="label-text">
                    Customer Notification
                  </label>

                  <div className="rounded-xl border border-white/10 bg-black/20 p-3 text-sm text-gray-300">
                    {(() => {
                      const currentRow =
                        getCurrentSelectedRow();

                      if (!currentRow) {
                        return "";
                      }

                      return getCompletionMessage(
                        currentRow,
                        loginMode
                      );
                    })()}
                  </div>

                  <p className="mt-2 text-xs text-white/40">
                    The actual ID and password are never included in the notification.
                  </p>
                </div>
              </div>
            )}

            {status ===
              "rejected" && (
              <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-4">
                <p className="text-sm text-red-400">
                  The player will receive a rejection notification.
                </p>
              </div>
            )}

            {error && (
              <ErrorState
                message={error}
              />
            )}

            <button
              onClick={handleSave}
              disabled={saving}
              className="btn-primary w-full"
            >
              {saving
                ? "Saving…"
                : status ===
                    "approved"
                  ? "Approve FREEPLAY"
                  : status ===
                      "rejected"
                    ? "Reject Claim"
                    : status ===
                        "completed"
                      ? "Complete FREEPLAY"
                      : "Save changes"}
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
}