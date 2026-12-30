"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Pencil, X } from "lucide-react";
import type { ModelTierDefinition } from "@incloser/shared-types";
import { AdminShell } from "@/components/layout/admin-shell";
import { PageContainer } from "@/components/layout/page-container";
import { PrimaryButton } from "@/components/ui/primary-button";
import { SecondaryButton } from "@/components/ui/secondary-button";
import { StatusBadge } from "@/components/ui/status-badge";
import { TableShell } from "@/components/ui/table-shell";
import { fetchModelTiers, updateModelTier } from "@/lib/model-tiers-api";

type Draft = {
  displayName: string;
  minLifetimeCalls: number;
  sortOrder: number;
  benefitsMarkdown: string;
  cardGradient: string;
  barGradient: string;
  accent: string;
  trophyColor: string;
  shadowColor: string;
  isActive: boolean;
};

function gradientToText(colors: string[]) {
  return colors.join(", ");
}

function parseGradientText(text: string): string[] {
  return text
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function toDraft(row: ModelTierDefinition): Draft {
  return {
    displayName: row.displayName,
    minLifetimeCalls: row.minLifetimeCalls,
    sortOrder: row.sortOrder,
    benefitsMarkdown: row.benefitsMarkdown ?? "",
    cardGradient: gradientToText(row.cardGradient),
    barGradient: gradientToText(row.barGradient),
    accent: row.accent,
    trophyColor: row.trophyColor,
    shadowColor: row.shadowColor,
    isActive: row.isActive ?? true,
  };
}

export default function ModelTiersPage() {
  const [rows, setRows] = useState<ModelTierDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ModelTierDefinition | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchModelTiers();
      setRows(data);
      setBanner(null);
    } catch (e) {
      setBanner(e instanceof Error ? e.message : "Failed to load model tiers");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const sorted = useMemo(
    () => [...rows].sort((a, b) => a.sortOrder - b.sortOrder || a.minLifetimeCalls - b.minLifetimeCalls),
    [rows],
  );

  const openEdit = (row: ModelTierDefinition) => {
    setEditing(row);
    setDraft(toDraft(row));
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditing(null);
    setDraft(null);
  };

  const save = async () => {
    if (!editing || !draft) return;
    setSaving(true);
    try {
      const updated = await updateModelTier(editing.id, {
        displayName: draft.displayName.trim(),
        minLifetimeCalls: Math.max(0, Math.trunc(draft.minLifetimeCalls)),
        sortOrder: Math.trunc(draft.sortOrder),
        benefitsMarkdown: draft.benefitsMarkdown.trim() || null,
        cardGradient: parseGradientText(draft.cardGradient),
        barGradient: parseGradientText(draft.barGradient),
        accent: draft.accent.trim(),
        trophyColor: draft.trophyColor.trim(),
        shadowColor: draft.shadowColor.trim(),
        isActive: draft.isActive,
      });
      setRows((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      closeModal();
      setBanner(`Saved ${updated.displayName} tier.`);
    } catch (e) {
      setBanner(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminShell>
      <PageContainer
        title="Model tiers"
        subtitle="Lifetime completed calls unlock Bronze → Kohinoor. Benefits copy is shown in the app; perks can be filled in later."
      >
        {banner ? (
          <p className="mb-4 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3 text-sm text-[var(--text-secondary)]">
            {banner}
          </p>
        ) : null}

        <p className="mb-4 text-sm text-[var(--text-muted)]">
          Run <code className="rounded bg-[#f3f4f6] px-1">supabase/model_tier_system.sql</code> once on Supabase if this
          page reports a missing table.
        </p>

        <TableShell title="Tier definitions" subtitle="Calls count ended voice/video sessions where the model was the receiver and the call connected.">
          {loading ? (
            <p className="p-6 text-sm text-[var(--text-muted)]">Loading…</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-[var(--border)] text-xs uppercase tracking-wide text-[var(--text-muted)]">
                  <tr>
                    <th className="px-4 py-3">Tier</th>
                    <th className="px-4 py-3">Min calls</th>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Benefits</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((row) => (
                    <tr key={row.id} className="border-b border-[var(--border)]">
                      <td className="px-4 py-3 font-medium capitalize text-[var(--text-primary)]">
                        {row.displayName}
                        <span className="ml-2 text-xs text-[var(--text-muted)]">({row.id})</span>
                      </td>
                      <td className="px-4 py-3">{row.minLifetimeCalls.toLocaleString()}</td>
                      <td className="px-4 py-3">{row.sortOrder}</td>
                      <td className="px-4 py-3">
                        <StatusBadge label={row.isActive ? "Active" : "Hidden"} variant={row.isActive ? "success" : "warning"} />
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 text-[var(--text-secondary)]">
                        {row.benefitsMarkdown?.trim() || "—"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline"
                          onClick={() => openEdit(row)}
                        >
                          <Pencil className="h-4 w-4" />
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </TableShell>

        {modalOpen && draft ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
              <div className="mb-4 flex items-start justify-between">
                <div>
                  <h2 className="text-lg font-semibold">Edit tier — {editing?.id}</h2>
                  <p className="text-sm text-[var(--text-muted)]">Gradients: comma-separated hex colors (2–4 stops).</p>
                </div>
                <button type="button" onClick={closeModal} aria-label="Close">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <TierEditFields draft={draft} setDraft={setDraft} />

              <div className="mt-6 flex justify-end gap-2">
                <SecondaryButton onClick={closeModal}>Cancel</SecondaryButton>
                <PrimaryButton disabled={saving} onClick={() => void save()}>
                  {saving ? "Saving…" : "Save tier"}
                </PrimaryButton>
              </div>
            </div>
          </div>
        ) : null}
      </PageContainer>
    </AdminShell>
  );
}

function TierEditFields({
  draft,
  setDraft,
}: {
  draft: Draft;
  setDraft: (d: Draft) => void;
}) {
  const field = (label: string, key: keyof Draft, type: "text" | "number" | "textarea" = "text") => (
    <label className="mb-3 block text-sm" key={key}>
      <span className="mb-1 block font-medium text-[var(--text-secondary)]">{label}</span>
      {type === "textarea" ? (
        <textarea
          className="w-full rounded-lg border border-[var(--border)] px-3 py-2"
          rows={4}
          value={String(draft[key])}
          onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
        />
      ) : (
        <input
          type={type}
          className="w-full rounded-lg border border-[var(--border)] px-3 py-2"
          value={draft[key] as string | number}
          onChange={(e) =>
            setDraft({
              ...draft,
              [key]: type === "number" ? Number(e.target.value) : e.target.value,
            })
          }
        />
      )}
    </label>
  );

  return (
    <div>
      {field("Display name", "displayName")}
      {field("Minimum lifetime calls", "minLifetimeCalls", "number")}
      {field("Sort order", "sortOrder", "number")}
      {field("Benefits (shown in app)", "benefitsMarkdown", "textarea")}
      {field("Card gradient", "cardGradient")}
      {field("Progress bar gradient", "barGradient")}
      {field("Accent", "accent")}
      {field("Trophy color", "trophyColor")}
      {field("Shadow color", "shadowColor")}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={draft.isActive}
          onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
        />
        Active (visible in app)
      </label>
    </div>
  );
}