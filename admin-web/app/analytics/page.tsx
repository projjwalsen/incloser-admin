"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { AnalyticsLeaderboardKind, AnalyticsLeaderboardRow, LiveModelPresenceRow } from "@incloser/shared-types";
import {
  Clock,
  MessageSquare,
  Mic,
  Pause,
  Phone,
  Play,
  RefreshCw,
  Star,
  Trophy,
  Video,
  Wallet,
  Wifi,
} from "lucide-react";
import { AdminShell } from "@/components/layout/admin-shell";
import { PageContainer } from "@/components/layout/page-container";
import { CardShell } from "@/components/ui/card-shell";
import { SecondaryButton } from "@/components/ui/secondary-button";
import { TableShell } from "@/components/ui/table-shell";
import { StatusBadge } from "@/components/ui/status-badge";
import { fetchLeaderboard, fetchLivePresence, fetchPresenceReport } from "@/lib/analytics-api";

const AUTO_REFRESH_MS = 20_000;

function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

type LeaderMeta = {
  kind: AnalyticsLeaderboardKind;
  label: string;
  shortLabel: string;
  icon: typeof Trophy;
  accent: string;
  bg: string;
  description: string;
};

const LEADERBOARD_GROUPS: { title: string; items: LeaderMeta[] }[] = [
  {
    title: "Presence",
    items: [
      {
        kind: "online_time",
        label: "Most online time",
        shortLabel: "Online",
        icon: Clock,
        accent: "#059669",
        bg: "linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)",
        description: "Total time in voice, video, text, and busy states",
      },
    ],
  },
  {
    title: "Earnings",
    items: [
      {
        kind: "earnings_total",
        label: "Total earnings",
        shortLabel: "Total",
        icon: Wallet,
        accent: "#2563eb",
        bg: "linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)",
        description: "Voice, video, and text session payouts combined",
      },
      {
        kind: "earnings_video",
        label: "Video call",
        shortLabel: "Video",
        icon: Video,
        accent: "#7c3aed",
        bg: "linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%)",
        description: "Model share from video minutes",
      },
      {
        kind: "earnings_voice",
        label: "Voice call",
        shortLabel: "Voice",
        icon: Mic,
        accent: "#db2777",
        bg: "linear-gradient(135deg, #fdf2f8 0%, #fce7f3 100%)",
        description: "Model share from voice minutes",
      },
      {
        kind: "earnings_text",
        label: "Text chat",
        shortLabel: "Text",
        icon: MessageSquare,
        accent: "#0891b2",
        bg: "linear-gradient(135deg, #ecfeff 0%, #cffafe 100%)",
        description: "Model share from paid text sessions",
      },
    ],
  },
  {
    title: "Quality",
    items: [
      {
        kind: "rating",
        label: "Top rated",
        shortLabel: "Rating",
        icon: Star,
        accent: "#d97706",
        bg: "linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)",
        description: "Highest average call rating",
      },
    ],
  },
];

const ALL_LEADER_META = LEADERBOARD_GROUPS.flatMap((g) => g.items);

function metaForKind(kind: AnalyticsLeaderboardKind): LeaderMeta {
  return ALL_LEADER_META.find((m) => m.kind === kind) ?? ALL_LEADER_META[0]!;
}

const PERIOD_LABELS: Record<string, string> = {
  "24h": "Last 24 hours",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  all: "All time",
};

export default function AnalyticsPage() {
  const [liveModels, setLiveModels] = useState<LiveModelPresenceRow[]>([]);
  const [liveCounts, setLiveCounts] = useState({
    modelsLiveCount: 0,
    modelsBusyCount: 0,
    modelsVoiceOnlineCount: 0,
    modelsTextOnlineCount: 0,
  });
  const [leaderKind, setLeaderKind] = useState<AnalyticsLeaderboardKind>("earnings_total");
  const [leaderPeriod, setLeaderPeriod] = useState("7d");
  const [leaderRows, setLeaderRows] = useState<AnalyticsLeaderboardRow[]>([]);
  const [presenceRows, setPresenceRows] = useState<
    Awaited<ReturnType<typeof fetchPresenceReport>>["rows"]
  >([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const load = useCallback(
    async (opts?: { silent?: boolean }) => {
      const silent = opts?.silent ?? false;
      if (!silent) setInitialLoading(true);
      else setRefreshing(true);
      if (!silent) setBanner(null);
      try {
        const [live, leaders, presence] = await Promise.all([
          fetchLivePresence(),
          fetchLeaderboard(leaderKind, leaderPeriod),
          fetchPresenceReport(isoDaysAgo(7), new Date().toISOString()),
        ]);
        setLiveModels(live.models);
        setLiveCounts({
          modelsLiveCount: live.summary.modelsLiveCount,
          modelsBusyCount: live.summary.modelsBusyCount,
          modelsVoiceOnlineCount: live.summary.modelsVoiceOnlineCount,
          modelsTextOnlineCount: live.summary.modelsTextOnlineCount,
        });
        setLeaderRows(leaders.rows);
        setPresenceRows(presence.rows);
        setLastUpdated(new Date());
      } catch (e) {
        if (!silent) setBanner(e instanceof Error ? e.message : "Failed to load analytics");
      } finally {
        setInitialLoading(false);
        setRefreshing(false);
      }
    },
    [leaderKind, leaderPeriod],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void load({ silent: true });
    }, AUTO_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [autoRefresh, load]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && autoRefresh) {
        void load({ silent: true });
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [autoRefresh, load]);

  const liveOnly = useMemo(() => liveModels.filter((m) => m.isLive), [liveModels]);
  const activeMeta = metaForKind(leaderKind);

  return (
    <AdminShell>
      <PageContainer>
        <div className="flex flex-col gap-4 rounded-[20px] border border-white/80 bg-white/85 p-5 shadow-[var(--shadow-soft)] md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">Operations</p>
            <h1 className="text-heading-2 text-[var(--text-primary)]">Live & leaderboards</h1>
            <p className="text-body-sm text-[var(--text-muted)]">
              Auto-refreshes every {AUTO_REFRESH_MS / 1000}s while this tab is open.
              {lastUpdated ? (
                <span className="ml-1 font-medium text-[var(--text-secondary)]">
                  Last update: {lastUpdated.toLocaleTimeString("en-IN")}
                </span>
              ) : null}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SecondaryButton type="button" className="gap-2" onClick={() => setAutoRefresh((v) => !v)}>
              {autoRefresh ? <Pause className="size-4" /> : <Play className="size-4" />}
              {autoRefresh ? "Pause" : "Resume"}
            </SecondaryButton>
            <SecondaryButton
              type="button"
              className="gap-2"
              disabled={initialLoading}
              onClick={() => void load({ silent: true })}
            >
              <RefreshCw className={`size-4 ${refreshing ? "animate-spin" : ""}`} />
              Refresh now
            </SecondaryButton>
          </div>
        </div>

        {banner ? (
          <div className="rounded-[16px] border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-sm text-[#b91c1c]">{banner}</div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <LiveKpi
            label="Models live"
            value={liveCounts.modelsLiveCount}
            icon={Wifi}
            accent="#059669"
            pulse={liveCounts.modelsLiveCount > 0}
          />
          <LiveKpi label="On call / busy" value={liveCounts.modelsBusyCount} icon={Phone} accent="#db2777" />
          <LiveKpi label="Voice / video queue" value={liveCounts.modelsVoiceOnlineCount} icon={Mic} accent="#7c3aed" />
          <LiveKpi label="Text online" value={liveCounts.modelsTextOnlineCount} icon={MessageSquare} accent="#0891b2" />
        </div>

        <TableShell title="Who is online" subtitle="Live = fresh app heartbeat (same rules as male discovery).">
          <LiveModelsTable loading={initialLoading} models={liveOnly} />
        </TableShell>

        <LeaderboardSection
          meta={activeMeta}
          leaderKind={leaderKind}
          leaderPeriod={leaderPeriod}
          rows={leaderRows}
          loading={initialLoading}
          onKindChange={setLeaderKind}
          onPeriodChange={setLeaderPeriod}
        />

        <TableShell title="Online time report (last 7 days)" subtitle="Interval log from model status changes.">
          <PresenceTable loading={initialLoading} rows={presenceRows} />
        </TableShell>
      </PageContainer>
    </AdminShell>
  );
}

function IconBadge({ children, accent }: { children: ReactNode; accent: string }) {
  return (
    <div
      className="flex size-11 shrink-0 items-center justify-center rounded-xl"
      style={{ backgroundColor: `${accent}18`, color: accent }}
    >
      {children}
    </div>
  );
}

function LiveKpi({
  label,
  value,
  icon: Icon,
  accent,
  pulse,
}: {
  label: string;
  value: number;
  icon: typeof Wifi;
  accent: string;
  pulse?: boolean;
}) {
  return (
    <CardShell className="relative overflow-hidden">
      {pulse ? (
        <span className="absolute right-3 top-3 flex size-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ backgroundColor: accent }} />
          <span className="relative inline-flex size-2.5 rounded-full" style={{ backgroundColor: accent }} />
        </span>
      ) : null}
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-body-sm text-[var(--text-muted)]">{label}</p>
          <p className="mt-2 text-3xl font-bold text-[var(--text-primary)]">{value}</p>
        </div>
        <IconBadge accent={accent}>
          <Icon className="size-5" />
        </IconBadge>
      </div>
    </CardShell>
  );
}

function LiveModelsTable({ loading, models }: { loading: boolean; models: LiveModelPresenceRow[] }) {
  if (loading) {
    return <p className="px-5 py-8 text-center text-sm text-[var(--text-muted)]">Loading…</p>;
  }
  if (models.length === 0) {
    return <p className="px-5 py-8 text-center text-sm text-[var(--text-muted)]">No models live right now.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
            <th className="px-5 py-3 font-semibold">Model</th>
            <th className="px-5 py-3 font-semibold">Phone</th>
            <th className="px-5 py-3 font-semibold">Status</th>
            <th className="px-5 py-3 font-semibold">Since</th>
          </tr>
        </thead>
        <tbody>
          {models.map((m) => (
            <tr key={m.modelUserId} className="border-b border-[var(--border-subtle)] last:border-0">
              <td className="px-5 py-3 font-medium">{m.nickname}</td>
              <td className="px-5 py-3 text-[var(--text-muted)]">{m.phone ?? "—"}</td>
              <td className="px-5 py-3">
                <StatusBadge variant="success" label={m.onlineStatus.replaceAll("_", " ")} />
              </td>
              <td className="px-5 py-3 text-[var(--text-muted)]">
                {m.onlineSince ? new Date(m.onlineSince).toLocaleString("en-IN") : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LeaderboardSection({
  meta,
  leaderKind,
  leaderPeriod,
  rows,
  loading,
  onKindChange,
  onPeriodChange,
}: {
  meta: LeaderMeta;
  leaderKind: AnalyticsLeaderboardKind;
  leaderPeriod: string;
  rows: AnalyticsLeaderboardRow[];
  loading: boolean;
  onKindChange: (k: AnalyticsLeaderboardKind) => void;
  onPeriodChange: (p: string) => void;
}) {
  const top3 = rows.slice(0, 3);
  const rest = rows.slice(3);
  const maxValue = rows[0]?.value ?? 1;

  return (
    <div className="space-y-4">
      <LeaderboardHero meta={meta} period={leaderPeriod} />

      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <CardShell className="p-4">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">Rankings</p>
          <div className="space-y-5">
            {LEADERBOARD_GROUPS.map((group) => (
              <div key={group.title}>
                <p className="mb-2 text-[11px] font-semibold uppercase text-[var(--text-muted)]">{group.title}</p>
                <div className="flex flex-col gap-1.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = item.kind === leaderKind;
                    return (
                      <button
                        key={item.kind}
                        type="button"
                        onClick={() => onKindChange(item.kind)}
                        className={
                          active
                            ? "flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-white shadow-md"
                            : "flex items-center gap-2 rounded-xl border border-transparent px-3 py-2.5 text-left text-sm font-medium text-[var(--text-secondary)] hover:border-[var(--border-subtle)] hover:bg-[#f8fafc]"
                        }
                        style={active ? { backgroundColor: item.accent } : undefined}
                      >
                        <Icon className="size-4 shrink-0 opacity-90" />
                        {item.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-6 border-t border-[var(--border-subtle)] pt-4">
            <p className="mb-2 text-[11px] font-semibold uppercase text-[var(--text-muted)]">Period</p>
            <div className="grid grid-cols-2 gap-1.5">
              {(["24h", "7d", "30d", "all"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => onPeriodChange(p)}
                  className={
                    leaderPeriod === p
                      ? "rounded-lg bg-[#edf2ff] px-2 py-2 text-xs font-semibold text-[var(--brand-primary)]"
                      : "rounded-lg px-2 py-2 text-xs font-medium text-[var(--text-muted)] hover:bg-[#f3f4f6]"
                  }
                >
                  {PERIOD_LABELS[p]}
                </button>
              ))}
            </div>
          </div>
        </CardShell>

        <div className="space-y-4">
          {loading ? (
            <CardShell>
              <div className="flex h-64 items-center justify-center text-sm text-[var(--text-muted)]">Loading leaderboard…</div>
            </CardShell>
          ) : rows.length === 0 ? (
            <CardShell>
              <div className="flex h-48 flex-col items-center justify-center gap-2 text-center">
                <Trophy className="size-10 text-[#d1d5db]" />
                <p className="text-sm font-medium text-[var(--text-primary)]">No rankings yet</p>
                <p className="max-w-sm text-xs text-[var(--text-muted)]">
                  Try a longer period or wait for finalized sessions / presence data.
                </p>
              </div>
            </CardShell>
          ) : (
            <>
              <Podium top3={top3} meta={meta} />
              <CardShell className="overflow-hidden p-0">
                <LeaderboardList rest={rest} maxValue={maxValue} accent={meta.accent} />
              </CardShell>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function LeaderboardHero({ meta, period }: { meta: LeaderMeta; period: string }) {
  const Icon = meta.icon;
  return (
    <div className="rounded-[20px] border border-white/80 p-5 shadow-[var(--shadow-soft)]" style={{ background: meta.bg }}>
      <div className="flex flex-wrap items-center gap-4">
        <IconBadge accent={meta.accent}>
          <Icon className="size-6" />
        </IconBadge>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold text-[var(--text-primary)]">{meta.label}</h2>
          <p className="text-sm text-[var(--text-secondary)]">{meta.description}</p>
          <p className="mt-1 text-xs font-medium text-[var(--text-muted)]">{PERIOD_LABELS[period] ?? period}</p>
        </div>
        <Trophy className="size-8 opacity-20" style={{ color: meta.accent }} />
      </div>
    </div>
  );
}

function Podium({
  top3,
  meta,
}: {
  top3: AnalyticsLeaderboardRow[];
  meta: LeaderMeta;
}) {
  const order = [top3[1], top3[0], top3[2]].filter(Boolean) as AnalyticsLeaderboardRow[];
  const heights = ["h-28", "h-36", "h-24"];
  const medals = ["🥈", "🥇", "🥉"];

  return (
    <div className="grid grid-cols-3 items-end gap-3 px-2 pt-4">
      {order.map((row, i) => {
        if (!row) {
          return <div key={`empty-${i}`} />;
        }
        const place = row.rank;
        const heightClass = heights[i] ?? "h-24";
        return (
          <div key={row.modelUserId} className="flex flex-col items-center text-center">
            <span className="text-2xl">{medals[i]}</span>
            <p className="mt-1 line-clamp-2 text-sm font-bold text-[var(--text-primary)]">{row.nickname}</p>
            <p className="text-lg font-extrabold" style={{ color: meta.accent }}>
              {row.valueLabel}
            </p>
            {row.extra ? <p className="mt-0.5 line-clamp-2 text-[10px] text-[var(--text-muted)]">{row.extra}</p> : null}
            <div
              className={`mt-3 w-full rounded-t-2xl ${heightClass}`}
              style={{
                background: `linear-gradient(180deg, ${meta.accent}33 0%, ${meta.accent}12 100%)`,
                borderTop: `3px solid ${meta.accent}`,
              }}
            />
            <span className="mt-1 text-xs font-semibold text-[var(--text-muted)]">#{place}</span>
          </div>
        );
      })}
    </div>
  );
}

function LeaderboardList({
  rest,
  maxValue,
  accent,
}: {
  rest: AnalyticsLeaderboardRow[];
  maxValue: number;
  accent: string;
}) {
  if (rest.length === 0) return null;
  return (
    <ul className="divide-y divide-[var(--border-subtle)]">
      {rest.map((row) => {
        const pct = maxValue > 0 ? Math.max(4, (row.value / maxValue) * 100) : 0;
        return (
          <li key={row.modelUserId} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center">
            <span className="w-8 shrink-0 text-sm font-bold text-[var(--text-muted)]">#{row.rank}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-[var(--text-primary)]">{row.nickname}</p>
              <p className="truncate text-xs text-[var(--text-muted)]">{row.phone ?? "—"}</p>
              {row.extra ? <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{row.extra}</p> : null}
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#eef2ff]">
                <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: accent }} />
              </div>
            </div>
            <span className="shrink-0 text-right text-sm font-bold" style={{ color: accent }}>
              {row.valueLabel}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function PresenceTable({
  loading,
  rows,
}: {
  loading: boolean;
  rows: Awaited<ReturnType<typeof fetchPresenceReport>>["rows"];
}) {
  if (loading) {
    return <p className="px-5 py-8 text-center text-sm text-[var(--text-muted)]">Loading…</p>;
  }
  if (rows.length === 0) {
    return (
      <p className="px-5 py-8 text-center text-sm text-[var(--text-muted)]">
        No intervals yet — run model_presence_analytics.sql and have models go online.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead>
          <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
            <th className="px-5 py-3 font-semibold">Model</th>
            <th className="px-5 py-3 font-semibold">Total</th>
            <th className="px-5 py-3 font-semibold">Voice</th>
            <th className="px-5 py-3 font-semibold">Video</th>
            <th className="px-5 py-3 font-semibold">Text</th>
            <th className="px-5 py-3 font-semibold">Busy</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.modelUserId} className="border-b border-[var(--border-subtle)] last:border-0">
              <td className="px-5 py-3">
                <p className="font-medium">{r.nickname}</p>
                <p className="text-xs text-[var(--text-muted)]">{r.phone ?? "—"}</p>
              </td>
              <td className="px-5 py-3 font-semibold">{formatDuration(r.secondsTotalTracked)}</td>
              <td className="px-5 py-3">{formatDuration(r.secondsVoiceOnline)}</td>
              <td className="px-5 py-3">{formatDuration(r.secondsVideoCapableOnline)}</td>
              <td className="px-5 py-3">{formatDuration(r.secondsTextOnline)}</td>
              <td className="px-5 py-3">{formatDuration(r.secondsBusy)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}