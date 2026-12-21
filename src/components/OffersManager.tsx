"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import AdminTable from "@/components/AdminTable";
import Modal from "@/components/Modal";
import { LoadingSpinner, ErrorState } from "@/components/Feedback";
import type { Offer } from "@/types/database";

const emptyForm = { id: "", title: "", description: "", offer_type: "", button_text: "Claim Now", enabled: true, display_order: 0 };

/**
 * Direct Supabase reads/writes from the browser, protected entirely by
 * RLS: admins can always write; sub-agents can only write if their
 * `sub_agents.permissions` array contains 'manage_offers' (enforced by
 * the offers_subagent_* policies in 06_major_update.sql). If this
 * component were somehow reached by an unauthorized sub-agent, every
 * insert/update/delete below would be rejected by the database itself.
 */
export default function OffersManager() {
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    const { data } = await supabase.from("offers").select("*").order("display_order");
    setOffers((data as Offer[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openAdd() {
    setForm({ ...emptyForm, display_order: offers.length });
    setError(null);
    setModalOpen(true);
  }

  function openEdit(o: Offer) {
    setForm({
      id: o.id,
      title: o.title,
      description: o.description ?? "",
      offer_type: o.offer_type ?? "",
      button_text: o.button_text ?? "Claim Now",
      enabled: o.enabled,
      display_order: o.display_order,
    });
    setError(null);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    const payload = {
      title: form.title,
      description: form.description || null,
      offer_type: form.offer_type || null,
      button_text: form.button_text.trim() || "Claim Now",
      enabled: form.enabled,
      display_order: form.display_order,
      updated_by: user?.id ?? null,
    };

    const { error } = form.id
      ? await supabase.from("offers").update(payload).eq("id", form.id)
      : await supabase.from("offers").insert({ ...payload, created_by: user?.id ?? null });

    setSaving(false);
    if (error) {
      setError(error.message);
      return;
    }
    setModalOpen(false);
    load();
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this offer?")) return;
    await supabase.from("offers").delete().eq("id", id);
    load();
  }

  async function toggleEnabled(o: Offer) {
    await supabase.from("offers").update({ enabled: !o.enabled }).eq("id", o.id);
    load();
  }

  async function move(o: Offer, direction: -1 | 1) {
    const sorted = [...offers].sort((a, b) => a.display_order - b.display_order);
    const idx = sorted.findIndex((x) => x.id === o.id);
    const swapWith = sorted[idx + direction];
    if (!swapWith) return;
    await Promise.all([
      supabase.from("offers").update({ display_order: swapWith.display_order }).eq("id", o.id),
      supabase.from("offers").update({ display_order: o.display_order }).eq("id", swapWith.id),
    ]);
    load();
  }

  if (loading) return <LoadingSpinner label="Loading offers…" />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Offers</h1>
        <button onClick={openAdd} className="btn-primary">+ Add offer</button>
      </div>

      <AdminTable<Offer>
        rows={offers}
        emptyMessage="No offers yet. Add your first one."
        columns={[
          { header: "Title", render: (o) => o.title },
          { header: "Type", render: (o) => o.offer_type ?? "—" },
          {
            header: "Enabled",
            render: (o) => (
              <button onClick={() => toggleEnabled(o)} className={o.enabled ? "text-ocean-400" : "text-gray-500"}>
                {o.enabled ? "Enabled" : "Disabled"}
              </button>
            ),
          },
          {
            header: "Order",
            render: (o) => (
              <div className="flex gap-1">
                <button onClick={() => move(o, -1)} className="text-gray-400 hover:text-white">↑</button>
                <button onClick={() => move(o, 1)} className="text-gray-400 hover:text-white">↓</button>
              </div>
            ),
          },
          {
            header: "Actions",
            render: (o) => (
              <div className="flex gap-3">
                <button onClick={() => openEdit(o)} className="text-accent-400 hover:underline">Edit</button>
                <button onClick={() => handleDelete(o.id)} className="text-red-400 hover:underline">Delete</button>
              </div>
            ),
          },
        ]}
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={form.id ? "Edit offer" : "Add offer"}>
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="label-text">Title</label>
            <input required className="input-field" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div>
            <label className="label-text">Description</label>
            <textarea rows={3} className="input-field" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div>
            <label className="label-text">Offer type</label>
            <input
              className="input-field"
              placeholder="e.g. signup, daily, reload, referral, weekend, special…"
              value={form.offer_type}
              onChange={(e) => setForm({ ...form, offer_type: e.target.value })}
            />
            <p className="mt-1 text-xs text-gray-500">
              Free text — use "signup" for the Signup Bonus to give it the larger display treatment.
            </p>
          </div>
          <div>
            <label className="label-text">Button text</label>
            <input
              className="input-field"
              placeholder="Claim Now"
              value={form.button_text}
              onChange={(e) => setForm({ ...form, button_text: e.target.value })}
            />
            <p className="mt-1 text-xs text-gray-500">
              Label on the offer button players tap to book the offer.
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-300">
            <input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} />
            Enabled
          </label>
          {error && <ErrorState message={error} />}
          <button type="submit" disabled={saving} className="btn-primary w-full">
            {saving ? "Saving…" : "Save offer"}
          </button>
        </form>
      </Modal>
    </div>
  );
}
