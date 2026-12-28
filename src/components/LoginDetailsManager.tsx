"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Product } from "@/types/database";

type Customer = {
  user_id: string;
  username: string;
};

type LoginDetail = {
  id: string;
  user_id: string;
  product_id: string | null;
  game_name: string;
  login_id: string;
  login_password: string;
  is_read: boolean;
  updated_at: string;
};

export default function LoginDetailsManager() {
  const supabase = createClient();

  const [search, setSearch] = useState("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomer, setSelectedCustomer] =
    useState<Customer | null>(null);
  const [details, setDetails] = useState<LoginDetail[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [loadingCustomers, setLoadingCustomers] = useState(true);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editProductId, setEditProductId] = useState("");
  const [editLoginId, setEditLoginId] = useState("");
  const [editPassword, setEditPassword] = useState("");

  const [showAddForm, setShowAddForm] = useState(false);
  const [newProductId, setNewProductId] = useState("");
  const [newLoginId, setNewLoginId] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const [saving, setSaving] = useState(false);
  const [adding, setAdding] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadCustomers() {
    setLoadingCustomers(true);
    setError(null);

    const { data, error: customerError } = await supabase
      .from("profiles")
      .select("user_id, username")
      .eq("role", "customer")
      .order("username", {
        ascending: true,
      });

    setLoadingCustomers(false);

    if (customerError) {
      setError(customerError.message);
      return;
    }

    setCustomers((data as Customer[]) ?? []);
  }

  async function loadProducts() {
    setLoadingProducts(true);

    const { data, error: productsError } = await supabase
      .from("products")
      .select("*")
      .eq("enabled", true)
      .order("display_order", {
        ascending: true,
      });

    setLoadingProducts(false);

    if (productsError) {
      setError(productsError.message);
      return;
    }

    setProducts((data as Product[]) ?? []);
  }

  async function loadDetails(customer: Customer) {
    setSelectedCustomer(customer);
    setLoadingDetails(true);
    setError(null);
    setMessage(null);
    setEditingId(null);
    setShowAddForm(false);

    const { data, error: detailsError } = await supabase
      .from("customer_login_details")
      .select(
        "id, user_id, product_id, game_name, login_id, login_password, is_read, updated_at"
      )
      .eq("user_id", customer.user_id)
      .order("updated_at", {
        ascending: false,
      });

    setLoadingDetails(false);

    if (detailsError) {
      setError(detailsError.message);
      return;
    }

    setDetails((data as LoginDetail[]) ?? []);
  }

  function resetAddForm() {
    setNewProductId("");
    setNewLoginId("");
    setNewPassword("");
  }

  function openAddForm() {
    setError(null);
    setMessage(null);
    setEditingId(null);
    resetAddForm();
    setShowAddForm(true);
  }

  function cancelAddForm() {
    setShowAddForm(false);
    resetAddForm();
  }

  function getProductName(productId: string) {
    return (
      products.find((product) => product.id === productId)?.name ?? ""
    );
  }

  /**
   * Sends the customer an in-app notification AND an email that their
   * login details are ready / updated. Routed through the staff API so
   * it works for both admins and sub-agents (RLS-safe). Never throws.
   */
  async function notifyCustomer(
    userId: string,
    gameName: string,
    updated: boolean
  ): Promise<{ inApp: boolean; email: boolean; error: string | null }> {
    try {
      const response = await fetch("/api/staff/login-details-notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: userId,
          game_name: gameName,
          updated,
        }),
      });

      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        console.error(
          "Login details notification failed:",
          payload.error || response.statusText
        );
        return {
          inApp: false,
          email: false,
          error: payload.error || "Unable to notify the customer right now.",
        };
      }

      return {
        inApp: Boolean(payload.notified),
        email: Boolean(payload.emailed),
        error: null,
      };
    } catch (err) {
      console.error("Login details notification failed:", err);
      return {
        inApp: false,
        email: false,
        error: "Unable to notify the customer right now.",
      };
    }
  }

  async function addLoginDetails() {
    if (!selectedCustomer) return;

    const productId = newProductId.trim();
    const loginId = newLoginId.trim();
    const password = newPassword.trim();

    if (!productId) {
      setError("Please select a game / platform.");
      return;
    }

    const selectedProduct = products.find(
      (product) => product.id === productId
    );

    if (!selectedProduct) {
      setError("Selected game / platform could not be found.");
      return;
    }

    if (!loginId || !password) {
      setError("Login ID and password cannot be empty.");
      return;
    }

    setAdding(true);
    setError(null);
    setMessage(null);

    const { data, error: insertError } = await supabase
      .from("customer_login_details")
      .insert({
        user_id: selectedCustomer.user_id,
        product_id: selectedProduct.id,
        game_name: selectedProduct.name,
        login_id: loginId,
        login_password: password,
        is_read: false,
        updated_at: new Date().toISOString(),
      })
      .select(
        "id, user_id, product_id, game_name, login_id, login_password, is_read, updated_at"
      )
      .single();

    setAdding(false);

    if (insertError) {
      setError(insertError.message);
      return;
    }

    const newDetail = data as LoginDetail;

    // Tell the customer (in-app notification + email) that their login
    // details are ready. Runs server-side so sub-agents work too.
    const notifyResult = await notifyCustomer(
      selectedCustomer.user_id,
      selectedProduct.name,
      false
    );

    setDetails((previous) => {
      const exists = previous.some(
        (item) => item.id === newDetail.id
      );

      if (exists) {
        return previous.map((item) =>
          item.id === newDetail.id ? newDetail : item
        );
      }

      return [newDetail, ...previous];
    });

    setShowAddForm(false);
    resetAddForm();

    if (!notifyResult.inApp && !notifyResult.email) {
      setError(
        `${selectedProduct.name} login details were added, but the customer could not be notified: ${notifyResult.error}`
      );
      return;
    }

    setMessage(
      `${selectedProduct.name} login details added. The customer was notified${
        notifyResult.email ? " by email" : ""
      }${notifyResult.inApp ? " and in-app" : ""}.`
    );
  }

  function startEditing(detail: LoginDetail) {
    setEditingId(detail.id);

    setEditProductId(
      detail.product_id ??
        products.find(
          (product) => product.name === detail.game_name
        )?.id ??
        ""
    );

    setEditLoginId(detail.login_id);
    setEditPassword(detail.login_password);

    setShowAddForm(false);
    setMessage(null);
    setError(null);
  }

  function cancelEditing() {
    setEditingId(null);
    setEditProductId("");
    setEditLoginId("");
    setEditPassword("");
  }

  async function saveDetail(detail: LoginDetail) {
    const productId = editProductId.trim();
    const loginId = editLoginId.trim();
    const password = editPassword.trim();

    if (!productId) {
      setError("Please select a game / platform.");
      return;
    }

    const selectedProduct = products.find(
      (product) => product.id === productId
    );

    if (!selectedProduct) {
      setError("Selected game / platform could not be found.");
      return;
    }

    if (!loginId || !password) {
      setError("Login ID and password cannot be empty.");
      return;
    }

    setSaving(true);
    setError(null);
    setMessage(null);

    const changed =
      productId !== (detail.product_id ?? "") ||
      selectedProduct.name !== detail.game_name ||
      loginId !== detail.login_id ||
      password !== detail.login_password;

    const { data, error: updateError } = await supabase
      .from("customer_login_details")
      .update({
        product_id: selectedProduct.id,
        game_name: selectedProduct.name,
        login_id: loginId,
        login_password: password,
        ...(changed ? { is_read: false } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq("id", detail.id)
      .select(
        "id, user_id, product_id, game_name, login_id, login_password, is_read, updated_at"
      )
      .single();

    setSaving(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    const updatedDetail = data as LoginDetail;

    // Notify the customer (in-app notification + email) when their login
    // details actually changed. Runs server-side so sub-agents work too.
    if (changed) {
      const notifyResult = await notifyCustomer(
        detail.user_id,
        selectedProduct.name,
        true
      );

      if (!notifyResult.inApp && !notifyResult.email) {
        setError(
          `Login details were saved, but the customer could not be notified: ${notifyResult.error}`
        );
      }
    }

    setDetails((previous) =>
      previous.map((item) =>
        item.id === detail.id ? updatedDetail : item
      )
    );

    setEditingId(null);
    setEditProductId("");
    setEditLoginId("");
    setEditPassword("");

    setMessage(
      changed
        ? `${selectedProduct.name} login details updated successfully.`
        : "No changes were made."
    );
  }

  async function deleteDetail(detail: LoginDetail) {
    if (deletingId) return;

    const confirmed = window.confirm(
      `Delete the entire ${detail.game_name} login details for ${selectedCustomer?.username}?\n\nThis will permanently remove the game, Login ID, and Password from this customer.`
    );

    if (!confirmed) return;

    setDeletingId(detail.id);
    setError(null);
    setMessage(null);

    const { error: deleteError } = await supabase
      .from("customer_login_details")
      .delete()
      .eq("id", detail.id);

    setDeletingId(null);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setDetails((previous) =>
      previous.filter((item) => item.id !== detail.id)
    );

    if (editingId === detail.id) {
      setEditingId(null);
      setEditProductId("");
      setEditLoginId("");
      setEditPassword("");
    }

    setMessage(
      `${detail.game_name} login details deleted successfully.`
    );
  }

  function goBackToCustomers() {
    setSelectedCustomer(null);
    setDetails([]);
    setEditingId(null);
    setShowAddForm(false);
    resetAddForm();
    setEditProductId("");
    setEditLoginId("");
    setEditPassword("");
    setMessage(null);
    setError(null);
  }

  useEffect(() => {
    loadCustomers();
    loadProducts();

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedCustomer) return;

    /*
     * KEEPING THE EXISTING REAL-TIME LOGIN DETAILS SYSTEM.
     *
     * This listens for INSERT, UPDATE and DELETE events for the
     * currently selected customer.
     */

    const channel = supabase
      .channel(
        `admin-login-details-${selectedCustomer.user_id}`
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "customer_login_details",
          filter: `user_id=eq.${selectedCustomer.user_id}`,
        },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const deleted = payload.old as LoginDetail;

            setDetails((previous) =>
              previous.filter(
                (item) => item.id !== deleted.id
              )
            );

            return;
          }

          const updated = payload.new as LoginDetail;

          setDetails((previous) => {
            const exists = previous.some(
              (item) => item.id === updated.id
            );

            if (exists) {
              return previous.map((item) =>
                item.id === updated.id
                  ? updated
                  : item
              );
            }

            return [updated, ...previous];
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCustomer?.user_id]);

  const filteredCustomers = customers.filter((customer) =>
    customer.username
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  );

  if (selectedCustomer) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-wide text-gray-500">
              Customer
            </p>

            <h1 className="truncate text-2xl font-bold text-white">
              🔐 {selectedCustomer.username}
            </h1>
          </div>

          <button
            type="button"
            onClick={goBackToCustomers}
            className="shrink-0 rounded-lg border border-base-600 px-3 py-2 text-xs font-semibold text-gray-300 hover:bg-base-800"
          >
            ← Customers
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}

        {message && (
          <div className="rounded-xl border border-ocean-500/30 bg-ocean-500/10 px-4 py-3 text-sm text-ocean-300">
            {message}
          </div>
        )}

        {!showAddForm && !editingId && (
          <button
            type="button"
            onClick={openAddForm}
            className="btn-primary"
          >
            ➕ Add Login Details
          </button>
        )}

        {showAddForm && (
          <div className="overflow-hidden rounded-2xl border border-accent-500/30 bg-base-900/80 shadow-lg">
            <div className="border-b border-white/10 bg-accent-500/5 px-5 py-4">
              <h2 className="font-bold text-white">
                ➕ Add Login Details
              </h2>

              <p className="mt-1 text-xs text-gray-500">
                Add a game account manually for{" "}
                <span className="font-semibold text-gray-300">
                  {selectedCustomer.username}
                </span>
              </p>
            </div>

            <div className="space-y-4 p-5">
              <div>
                <label className="label-text">
                  Game / Platform
                </label>

                <select
                  value={newProductId}
                  onChange={(event) =>
                    setNewProductId(event.target.value)
                  }
                  disabled={loadingProducts || adding}
                  className="input mt-1 w-full"
                >
                  <option value="">
                    {loadingProducts
                      ? "Loading platforms..."
                      : "Select a game / platform"}
                  </option>

                  {products.map((product) => (
                    <option
                      key={product.id}
                      value={product.id}
                    >
                      {product.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label-text">
                  Login ID
                </label>

                <input
                  type="text"
                  value={newLoginId}
                  onChange={(event) =>
                    setNewLoginId(event.target.value)
                  }
                  placeholder="Enter login ID..."
                  className="input mt-1"
                  disabled={adding}
                />
              </div>

              <div>
                <label className="label-text">
                  Password
                </label>

                <input
                  type="text"
                  value={newPassword}
                  onChange={(event) =>
                    setNewPassword(event.target.value)
                  }
                  placeholder="Enter password..."
                  className="input mt-1"
                  disabled={adding}
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={addLoginDetails}
                  disabled={adding || loadingProducts}
                  className="btn-primary"
                >
                  {adding
                    ? "Adding..."
                    : "Add Login Details"}
                </button>

                <button
                  type="button"
                  onClick={cancelAddForm}
                  disabled={adding}
                  className="btn-secondary"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {loadingDetails ? (
          <div className="card p-6 text-center text-sm text-gray-400">
            Loading login details...
          </div>
        ) : details.length === 0 ? (
          <div className="card p-6 text-center">
            <div className="text-3xl">🎮</div>

            <p className="mt-2 font-semibold text-gray-200">
              No Login Details
            </p>

            <p className="mt-1 text-sm text-gray-500">
              This customer does not have any saved game
              accounts yet.
            </p>

            {!showAddForm && (
              <button
                type="button"
                onClick={openAddForm}
                className="btn-primary mt-4"
              >
                ➕ Add First Game
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {details.map((detail) => {
              const editing =
                editingId === detail.id;

              return (
                <div
                  key={detail.id}
                  className="overflow-hidden rounded-2xl border border-accent-500/20 bg-base-900/80 shadow-lg"
                >
                  <div className="flex items-center justify-between border-b border-white/10 bg-accent-500/5 px-5 py-4">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">
                        🎮
                      </span>

                      <h2 className="font-bold text-white">
                        {detail.game_name}
                      </h2>
                    </div>

                    <span
                      className={
                        detail.is_read
                          ? "text-xs text-gray-500"
                          : "rounded-full bg-accent-500 px-2.5 py-1 text-[10px] font-black uppercase text-base-950"
                      }
                    >
                      {detail.is_read
                        ? "Read"
                        : "NEW"}
                    </span>
                  </div>

                  <div className="space-y-4 p-5">
                    {editing ? (
                      <>
                        <div>
                          <label className="label-text">
                            Game / Platform
                          </label>

                          <select
                            value={editProductId}
                            onChange={(event) =>
                              setEditProductId(
                                event.target.value
                              )
                            }
                            disabled={
                              saving ||
                              loadingProducts
                            }
                            className="input mt-1 w-full"
                          >
                            <option value="">
                              {loadingProducts
                                ? "Loading platforms..."
                                : "Select a game / platform"}
                            </option>

                            {products.map((product) => (
                              <option
                                key={product.id}
                                value={product.id}
                              >
                                {product.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="label-text">
                            Login ID
                          </label>

                          <input
                            type="text"
                            value={editLoginId}
                            onChange={(event) =>
                              setEditLoginId(
                                event.target.value
                              )
                            }
                            className="input mt-1"
                            disabled={saving}
                          />
                        </div>

                        <div>
                          <label className="label-text">
                            Password
                          </label>

                          <input
                            type="text"
                            value={editPassword}
                            onChange={(event) =>
                              setEditPassword(
                                event.target.value
                              )
                            }
                            className="input mt-1"
                            disabled={saving}
                          />
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              saveDetail(detail)
                            }
                            disabled={
                              saving ||
                              loadingProducts
                            }
                            className="btn-primary"
                          >
                            {saving
                              ? "Saving..."
                              : "Save Changes"}
                          </button>

                          <button
                            type="button"
                            onClick={cancelEditing}
                            disabled={saving}
                            className="btn-secondary"
                          >
                            Cancel
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              deleteDetail(detail)
                            }
                            disabled={
                              saving ||
                              deletingId === detail.id
                            }
                            className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-300 transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {deletingId === detail.id
                              ? "Deleting..."
                              : "🗑️ Delete"}
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                            Login ID
                          </p>

                          <p className="break-all text-sm font-semibold text-gray-100">
                            {detail.login_id}
                          </p>
                        </div>

                        <div>
                          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                            Password
                          </p>

                          <p className="break-all text-sm font-semibold text-gray-100">
                            {detail.login_password}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              startEditing(detail)
                            }
                            className="btn-primary"
                          >
                            ✏️ Edit
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              deleteDetail(detail)
                            }
                            disabled={
                              deletingId === detail.id
                            }
                            className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-300 transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {deletingId === detail.id
                              ? "Deleting..."
                              : "🗑️ Delete"}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">
          🔐 Login Details
        </h1>

        <p className="mt-1 text-sm text-gray-400">
          Select a customer to view and manage their
          game accounts.
        </p>
      </div>

      <div className="card p-5">
        <label className="label-text">
          Search Customer
        </label>

        <input
          type="text"
          value={search}
          onChange={(event) =>
            setSearch(event.target.value)
          }
          placeholder="Type customer username..."
          className="input mt-2 w-full"
        />
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-base-700 px-5 py-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-gray-200">
              Customer Usernames
            </h2>

            <span className="text-xs text-gray-500">
              {filteredCustomers.length} customer
              {filteredCustomers.length === 1
                ? ""
                : "s"}
            </span>
          </div>
        </div>

        {loadingCustomers ? (
          <div className="p-6 text-center text-sm text-gray-400">
            Loading customers...
          </div>
        ) : filteredCustomers.length === 0 ? (
          <div className="p-6 text-center text-sm text-gray-500">
            No matching customers found.
          </div>
        ) : (
          <div className="divide-y divide-base-800">
            {filteredCustomers.map((customer) => (
              <button
                key={customer.user_id}
                type="button"
                onClick={() =>
                  loadDetails(customer)
                }
                className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-base-800"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-500/10">
                    👤
                  </span>

                  <span className="truncate font-medium text-gray-200">
                    {customer.username}
                  </span>
                </div>

                <span className="ml-3 shrink-0 text-sm text-accent-400">
                  View →
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}