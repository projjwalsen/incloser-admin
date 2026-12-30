"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import type { AdminWalletTopupPackage } from "@incloser/shared-types";
import { AdminShell } from "@/components/layout/admin-shell";
import { PageContainer } from "@/components/layout/page-container";
import { CardShell } from "@/components/ui/card-shell";
import { PrimaryButton } from "@/components/ui/primary-button";
import { SecondaryButton } from "@/components/ui/secondary-button";
import { StatusBadge } from "@/components/ui/status-badge";
import { TableShell } from "@/components/ui/table-shell";
import {
  createTopupPackage,
  deleteTopupPackage,
  fetchTopupPackages,
  updateTopupPackage,
} from "@/lib/finance-api";

type Draft = {
  id?: string;
  title: string;
  amountInr: string;
  bonusInr: string;
  sortOrder: string;
  isActive: boolean;
};

function emptyDraft(sortOrder: number): Draft {
  return {
    title: "",
    amountInr: "100",
    bonusInr: "0",
    sortOrder: String(sortOrder),
    isActive: true,
  };
}

function parseDraft(draft: Draft) {
  const title = draft.title.trim();
  const amountInr = Number.parseFloat(draft.amountInr);
  const bonusInr = Number.parseFloat(draft.bonusInr);
  const sortOrder = Number.parseInt(draft.sortOrder, 10);
  return { title, amountInr, bonusInr, sortOrder, isActive: draft.isActive };
}

export default function TopupPackagesPage() {
  const [rows, setRows] = useState<AdminWalletTopupPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await fetchTopupPackages());
      setBanner(null);
    } catch (e) {
      setBanner(e instanceof Error ? e.message : "Failed to load packages");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const activeCount = useMemo(() => rows.filter((r) => r.isActive).length, [rows]);

  const closeModal = () => {
    setModalOpen(false);
    setDraft(null);
  };

  const openCreate = () => {
    const nextOrder = rows.length > 0 ? Math.max(...rows.map((r) => r.sortOrder)) + 1 : 1;
    setDraft(emptyDraft(nextOrder));
    setModalOpen(true);
  };

  const openEdit = (row: AdminWalletTopupPackage) => {
    setDraft({
      id: row.id,
      title: row.title,
      amountInr: String(row.amountInr),
      bonusInr: String(row.bonusInr),
      sortOrder: String(row.sortOrder),
      isActive: row.isActive,
    });
    setModalOpen(true);
  };

  const saveDraft = async () => {
    if (!draft) return;
    const parsed = parseDraft(draft);
    if (!parsed.title) {
      setBanner("Title is required.");
      return;
    }
    if (!Number.isFinite(parsed.amountInr) || parsed.amountInr <= 0) {
      setBanner("Pay amount must be greater than zero.");
      return;
    }
    if (!Number.isFinite(parsed.bonusInr) || parsed.bonusInr < 0) {
      setBanner("Bonus cannot be negative.");
      return;
    }
    if (!Number.isFinite(parsed.sortOrder)) {
      setBanner("Sort order must be a whole number.");
      return;
    }

    setSaving(true);
    setBanner(null);
    try {
      const payload = {
        title: parsed.title,
        amountInr: parsed.amountInr,
        bonusInr: parsed.bonusInr,
        sortOrder: parsed.sortOrder,
        isActive: parsed.isActive,
      };
      if (draft.id) {
        await updateTopupPackage(draft.id, payload);
      } else {
        await createTopupPackage(payload);
      }
      closeModal();
      await reload();
    } catch (e) {
      setBanner(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (row: AdminWalletTopupPackage) => {
    setSaving(true);
    setBanner(null);
    try {
      await updateTopupPackage(row.id, { isActive: !row.isActive });
      await reload();
    } catch (e) {
      setBanner(e instanceof Error ? e.message : "Update failed");
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async (row: AdminWalletTopupPackage) => {
    if (!window.confirm(`Delete package “${row.title}”? If it was used in payments, deactivate instead.`)) {
      return;
    }
    setSaving(true);
    setBanner(null);
    try {
      await deleteTopupPackage(row.id);
      await reload();
    } catch (e) {
      setBanner(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminShell>
      <PageContainer>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-heading-1 text-[var(--text-primary)]">Wallet top-up packages</h1>
            <p className="mt-1 text-body-sm text-[var(--text-muted)]">
              Cards shown on the male Add money screen. Active packages sync to the app immediately.
            </p>
          </div>
          <PrimaryButton type="button" onClick={openCreate} disabled={loading || saving}>
            <Plus className="mr-2 inline h-4 w-4" />
            New package
          </PrimaryButton>
        </div>

        {banner ? (
          <div className="mt-4 rounded-[16px] border border-[#f1c2c9] bg-[var(--status-danger-bg)] px-4 py-3 text-sm font-semibold text-[var(--status-danger-text)]">
            {banner}
          </div>
        ) : null}

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <CardShell>
            <p className="text-body-sm text-[var(--text-muted)]">Total packages</p>
            <p className="mt-2 text-3xl font-bold text-[var(--text-primary)]">{rows.length}</p>
          </CardShell>
          <CardShell>
            <p className="text-body-sm text-[var(--text-muted)]">Active in app</p>
            <p className="mt-2 text-3xl font-bold text-[var(--text-primary)]">{activeCount}</p>
            <div className="mt-3">
              <StatusBadge label="Live via Supabase RPC" variant="info" />
            </div>
          </CardShell>
          <CardShell>
            <p className="text-body-sm text-[var(--text-muted)]">User receives</p>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">Pay amount + bonus credited to wallet after payment</p>
          </CardShell>
        </div>

        <div className="mt-6">
          <TableShell title="Packages" subtitle="Lower sort order appears first in the app grid">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] text-left text-sm">
                <thead className="bg-[var(--surface-subtle)] text-[var(--text-secondary)]">
                  <tr>
                    <th className="px-5 py-4 font-semibold">Order</th>
                    <th className="px-5 py-4 font-semibold">Title</th>
                    <th className="px-5 py-4 font-semibold">Pay (₹)</th>
                    <th className="px-5 py-4 font-semibold">Bonus (₹)</th>
                    <th className="px-5 py-4 font-semibold">Wallet credit</th>
                    <th className="px-5 py-4 font-semibold">Status</th>
                    <th className="px-5 py-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="bg-white">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-8 text-center text-[var(--text-muted)]">
                        Loading packages…
                      </td>
                    </tr>
                  ) : rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-8 text-center text-[var(--text-muted)]">
                        No packages yet. Create one to show on the mobile wallet screen.
                      </td>
                    </tr>
                  ) : (
                    rows.map((row) => (
                      <tr key={row.id} className="border-t border-[var(--border-subtle)]">
                        <td className="px-5 py-4 font-mono text-xs">{row.sortOrder}</td>
                        <td className="px-5 py-4 font-semibold text-[var(--text-primary)]">{row.title}</td>
                        <td className="px-5 py-4">₹ {row.amountInr.toLocaleString("en-IN")}</td>
                        <td className="px-5 py-4">₹ {row.bonusInr.toLocaleString("en-IN")}</td>
                        <td className="px-5 py-4 font-semibold">
                          ₹ {(row.amountInr + row.bonusInr).toLocaleString("en-IN")}
                        </td>
                        <td className="px-5 py-4">
                          <StatusBadge
                            label={row.isActive ? "Active" : "Hidden"}
                            variant={row.isActive ? "success" : "warning"}
                          />
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex justify-end gap-2">
                            <SecondaryButton type="button" onClick={() => void toggleActive(row)} disabled={saving}>
                              {row.isActive ? "Hide" : "Show"}
                            </SecondaryButton>
                            <SecondaryButton type="button" onClick={() => openEdit(row)} disabled={saving}>
                              <Pencil className="h-4 w-4" />
                            </SecondaryButton>
                            <SecondaryButton type="button" onClick={() => void onDelete(row)} disabled={saving}>
                              <Trash2 className="h-4 w-4 text-[var(--status-danger-text)]" />
                            </SecondaryButton>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </TableShell>
        </div>

        {modalOpen && draft ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="w-full max-w-md rounded-[20px] bg-white p-6 shadow-xl">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-lg font-bold text-[var(--text-primary)]">
                  {draft.id ? "Edit package" : "New package"}
                </h2>
                <button type="button" onClick={closeModal} className="text-[var(--text-muted)]" aria-label="Close">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="mt-5 space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">Title</label>
                  <input
                    className="soft-input w-full"
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    placeholder="Popular"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">Pay (₹)</label>
                    <input
                      className="soft-input w-full"
                      inputMode="decimal"
                      value={draft.amountInr}
                      onChange={(e) => setDraft({ ...draft, amountInr: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">Bonus (₹)</label>
                    <input
                      className="soft-input w-full"
                      inputMode="decimal"
                      value={draft.bonusInr}
                      onChange={(e) => setDraft({ ...draft, bonusInr: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">Sort order</label>
                  <input
                    className="soft-input w-full"
                    inputMode="numeric"
                    value={draft.sortOrder}
                    onChange={(e) => setDraft({ ...draft, sortOrder: e.target.value })}
                  />
                  <p className="mt-1 text-xs text-[var(--text-muted)]">Lower numbers appear first in the app.</p>
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={draft.isActive}
                    onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
                  />
                  Active (visible in mobile app)
                </label>
              </div>
              <div className="mt-6 flex justify-end gap-2">
                <SecondaryButton type="button" onClick={closeModal} disabled={saving}>
                  Cancel
                </SecondaryButton>
                <PrimaryButton type="button" onClick={() => void saveDraft()} disabled={saving}>
                  {saving ? "Saving…" : "Save"}
                </PrimaryButton>
              </div>
            </div>
          </div>
        ) : null}
      </PageContainer>
    </AdminShell>
  );
}