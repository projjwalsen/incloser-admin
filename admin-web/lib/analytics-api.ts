import type {
  AnalyticsLeaderboardKind,
  AnalyticsLeaderboardRow,
  LiveModelPresenceRow,
  LivePresenceSummary,
  ModelPresenceReportRow,
} from "@incloser/shared-types";
import { adminGet } from "@/lib/api-client";

export function fetchLivePresence() {
  return adminGet<{ summary: LivePresenceSummary; models: LiveModelPresenceRow[] }>("/analytics/live");
}

export function fetchPresenceReport(from: string, to: string) {
  const q = new URLSearchParams({ from, to });
  return adminGet<{ rows: ModelPresenceReportRow[]; from: string; to: string }>(
    `/analytics/presence-report?${q.toString()}`,
  );
}

export function fetchLeaderboard(kind: AnalyticsLeaderboardKind, period: string, limit = 25) {
  const q = new URLSearchParams({ kind, period, limit: String(limit) });
  return adminGet<{ kind: string; period: string; rows: AnalyticsLeaderboardRow[] }>(
    `/analytics/leaderboards?${q.toString()}`,
  );
}