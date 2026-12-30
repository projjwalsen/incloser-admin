"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  SafetyReportCategory,
  SafetyReportPriority,
  SafetyReportStatus,
  SafetyReportSummary,
} from "@incloser/shared-types";
import { AdminShell } from "@/components/layout/admin-shell";
import { PageContainer } from "@/components/layout/page-container";
import { PrimaryButton } from "@/components/ui/primary-button";
import { SecondaryButton } from "@/components/ui/secondary-button";
import { TableShell } from "@/components/ui/table-shell";
import { fetchSafetyReports, patchSafetyReport } from "@/lib/safety-reports-api";

const STATUSES: (SafetyReportStatus | "all")[] = [
  "all",
  "open",
  "in_review",
  "escalated",
  "resolved",
  "dismissed",
];

const CATEGORIES: (SafetyReportCategory | "all")[] = [
  "all",
  "child_safety",
  "harassment",
  "harmful_content",
  "fake_account",
  "other",
];

export default function SafetyReportsPage() {
  const [rows, setRows] = useState<SafetyReportSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<string | null>(null);
  const [status, setStatus] = useState<SafetyReportStatus | "all">("open");
  const [category, setCategory] = useState<SafetyReportCategory | "all">("all");
  const [priority, setPriority] = useState<SafetyReportPriority | "all">("all");
  const [selected, setSelected] = useState<SafetyReportSummary | null>(null);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchSafetyReports({ page: 1, limit: 100, status, category, priority });
      setRows(data.items);
      setBanner(null);
    } catch (e) {
      setBanner(e instanceof Error ? e.message : "Failed to load safety reports");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [status, category, priority]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const openDetail = (row: SafetyReportSummary) => {
    setSelected(row);
    setNotes(row.moderatorNotes ?? "");
  };

  const saveSelected = async () => {
    if (!selected || saving) return;
    setSaving(true);
    try {
      const updated = await patchSafetyReport(selected.id, {
        status: selected.status,
        priority: selected.priority,
        moderatorNotes: notes.trim() || null,
      });
      setRows((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setSelected(updated);
      setBanner(null);
    } catch (e) {
      setBanner(e instanceof Error ? e.message : "Update failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminShell>
      <PageContainer>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-heading-1 text-[var(--text-primary)]">Safety reports</h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              In-app reports from InCloser. Child safety entries are auto-prioritized as critical.
            </p>
          </div>
          <SecondaryButton type="button" onClick={() => void reload()}>
            Refresh
          </SecondaryButton>
        </div>

        {banner ? (
          <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {banner}
          </p>
        ) : null}

        <div className="mb-4 flex flex-wrap gap-3">
          <label className="text-xs font-semibold text-[var(--text-secondary)]">
            Status
            <select
              className="soft-input ml-2"
              value={status}
              onChange={(e) => setStatus(e.target.value as SafetyReportStatus | "all")}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-[var(--text-secondary)]">
            Category
            <select
              className="soft-input ml-2"
              value={category}
              onChange={(e) => setCategory(e.target.value as SafetyReportCategory | "all")}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-[var(--text-secondary)]">
            Priority
            <select
              className="soft-input ml-2"
              value={priority}
              onChange={(e) => setPriority(e.target.value as SafetyReportPriority | "all")}
            >
              <option value="all">all</option>
              <option value="critical">critical</option>
              <option value="high">high</option>
              <option value="standard">standard</option>
            </select>
          </label>
        </div>

        <TableShell title="Submitted reports" subtitle="Review in-app safety reports from mobile clients">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] text-xs uppercase text-[var(--text-secondary)]">
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[var(--text-secondary)]">
                    Loading…
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[var(--text-secondary)]">
                    No reports match these filters.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id} className="border-b border-[var(--border)]">
                    <td className="px-4 py-3 font-mono text-xs">{row.publicReference}</td>
                    <td className="px-4 py-3">{row.category}</td>
                    <td className="px-4 py-3">{row.priority}</td>
                    <td className="px-4 py-3">{row.status}</td>
                    <td className="px-4 py-3">{new Date(row.createdAt).toLocaleString()}</td>
                    <td className="px-4 py-3">
                      <SecondaryButton type="button" onClick={() => openDetail(row)}>
                        Review
                      </SecondaryButton>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </TableShell>

        {selected ? (
          <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="text-heading-2 text-[var(--text-primary)]">
              {selected.publicReference}
            </h2>
            <p className="mt-2 text-xs text-[var(--text-secondary)]">
              Reporter: {selected.reporterUserId ?? "—"} · Reported user:{" "}
              {selected.reportedUserId ?? "—"}
            </p>
            <pre className="mt-4 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-[var(--surface-muted)] p-3 text-sm">
              {selected.description}
            </pre>
            <div className="mt-4 flex flex-wrap gap-3">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">
                Status
                <select
                  className="soft-input ml-2"
                  value={selected.status}
                  onChange={(e) =>
                    setSelected({
                      ...selected,
                      status: e.target.value as SafetyReportStatus,
                    })
                  }
                >
                  {STATUSES.filter((s) => s !== "all").map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-[var(--text-secondary)]">
                Priority
                <select
                  className="soft-input ml-2"
                  value={selected.priority}
                  onChange={(e) =>
                    setSelected({
                      ...selected,
                      priority: e.target.value as SafetyReportPriority,
                    })
                  }
                >
                  <option value="critical">critical</option>
                  <option value="high">high</option>
                  <option value="standard">standard</option>
                </select>
              </label>
            </div>
            <label className="mt-4 block text-xs font-semibold text-[var(--text-secondary)]">
              Moderator notes
              <textarea
                className="soft-input mt-1 min-h-[80px] w-full"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>
            <div className="mt-4 flex gap-2">
              <PrimaryButton type="button" disabled={saving} onClick={() => void saveSelected()}>
                {saving ? "Saving…" : "Save"}
              </PrimaryButton>
              <SecondaryButton type="button" onClick={() => setSelected(null)}>
                Close
              </SecondaryButton>
            </div>
          </div>
        ) : null}
      </PageContainer>
    </AdminShell>
  );
}