import type {
  AnalyticsLeaderboardKind,
  AnalyticsLeaderboardRow,
  LiveModelPresenceRow,
  LivePresenceSummary,
  ModelPresenceReportRow,
} from "@incloser/shared-types";
import { isMissingRelationError, pgErrorText } from "../lib/supabase-errors.js";
import { getSupabaseAdminClient } from "../lib/supabase.js";

const VOICE_HEARTBEAT_STALE_SEC = 15;
const TEXT_HEARTBEAT_STALE_SEC = 90;

const INTERVALS_SETUP =
  "Run supabase/model_presence_analytics.sql in Supabase SQL editor for online-time history.";

type FemalePresenceRow = {
  user_id: string;
  nickname: string | null;
  online_status: string | null;
  online_heartbeat_at: string | null;
  online_status_since: string | null;
  rating_avg: number | null;
  rating_count: number | null;
  users?: { phone: string | null } | { phone: string | null }[] | null;
};

function phoneFromRow(row: FemalePresenceRow): string | null {
  const u = row.users;
  if (!u) return null;
  if (Array.isArray(u)) return u[0]?.phone ?? null;
  return u.phone ?? null;
}

function normalizeStatus(raw: string | null): string {
  if (!raw) return "offline";
  if (raw === "call") return "voice_call";
  if (raw === "call_and_video") return "voice_and_video";
  if (raw === "chat") return "text";
  return raw;
}

function isHeartbeatLive(status: string, heartbeatAt: string | null): boolean {
  if (!heartbeatAt) return false;
  if (status === "offline" || status === "blocked") return false;
  const ageSec = (Date.now() - new Date(heartbeatAt).getTime()) / 1000;
  if (status === "text") return ageSec <= TEXT_HEARTBEAT_STALE_SEC;
  return ageSec <= VOICE_HEARTBEAT_STALE_SEC;
}

function parsePeriodToIso(period: string): string | null {
  const now = Date.now();
  if (period === "24h") return new Date(now - 24 * 60 * 60 * 1000).toISOString();
  if (period === "7d") return new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
  if (period === "30d") return new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();
  return null;
}

async function loadFemalePresenceRows(): Promise<FemalePresenceRow[]> {
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from("female_profiles")
    .select(
      "user_id,nickname,online_status,online_heartbeat_at,online_status_since,rating_avg,rating_count,users(phone)",
    );
  if (error) throw new Error(pgErrorText(error));
  return (data ?? []) as FemalePresenceRow[];
}

export const analyticsService = {
  async getLivePresence(): Promise<{ summary: LivePresenceSummary; models: LiveModelPresenceRow[] }> {
    const rows = await loadFemalePresenceRows();
    const models: LiveModelPresenceRow[] = [];
    let modelsLiveCount = 0;
    let modelsBusyCount = 0;
    let modelsVoiceOnlineCount = 0;
    let modelsTextOnlineCount = 0;

    for (const row of rows) {
      const status = normalizeStatus(row.online_status);
      const live = isHeartbeatLive(status, row.online_heartbeat_at);
      if (live) {
        if (status === "busy") modelsBusyCount += 1;
        else if (status === "text") modelsTextOnlineCount += 1;
        else if (status === "voice_call" || status === "voice_and_video") modelsVoiceOnlineCount += 1;
        if (status !== "offline" && status !== "blocked") modelsLiveCount += 1;
      }
      if (status !== "offline" && status !== "blocked") {
        models.push({
          modelUserId: row.user_id,
          nickname: row.nickname?.trim() || "Model",
          phone: phoneFromRow(row),
          onlineStatus: status,
          isLive: live,
          onlineSince: row.online_status_since ?? row.online_heartbeat_at,
          lastHeartbeatAt: row.online_heartbeat_at,
        });
      }
    }

    models.sort((a, b) => {
      if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
      const at = a.onlineSince ? new Date(a.onlineSince).getTime() : 0;
      const bt = b.onlineSince ? new Date(b.onlineSince).getTime() : 0;
      return bt - at;
    });

    const summary: LivePresenceSummary = {
      modelsLiveCount,
      modelsBusyCount,
      modelsVoiceOnlineCount,
      modelsTextOnlineCount,
      maleUsersOnlineCount: 0,
      generatedAt: new Date().toISOString(),
    };

    return { summary, models };
  },

  async getPresenceReport(fromIso: string, toIso: string): Promise<ModelPresenceReportRow[]> {
    const supabase = getSupabaseAdminClient();
    const { data: intervals, error } = await supabase
      .from("model_online_intervals")
      .select("model_user_id,status,started_at,ended_at")
      .lte("started_at", toIso)
      .order("started_at", { ascending: false })
      .limit(25_000);
    if (error) {
      if (isMissingRelationError(error)) throw new Error(INTERVALS_SETUP);
      throw new Error(pgErrorText(error));
    }

    const fromMs = new Date(fromIso).getTime();
    const toMs = new Date(toIso).getTime();
    const acc = new Map<
      string,
      {
        secondsVoice: number;
        secondsVideo: number;
        secondsText: number;
        secondsBusy: number;
      }
    >();

    for (const row of intervals ?? []) {
      const started = new Date(row.started_at as string).getTime();
      const endedRaw = row.ended_at as string | null;
      const ended = endedRaw ? new Date(endedRaw).getTime() : Date.now();
      const segStart = Math.max(started, fromMs);
      const segEnd = Math.min(ended, toMs);
      if (segEnd <= segStart) continue;
      const sec = Math.round((segEnd - segStart) / 1000);
      const status = normalizeStatus(row.status as string);
      const bucket = acc.get(row.model_user_id as string) ?? {
        secondsVoice: 0,
        secondsVideo: 0,
        secondsText: 0,
        secondsBusy: 0,
      };
      if (status === "voice_call") bucket.secondsVoice += sec;
      else if (status === "voice_and_video") bucket.secondsVideo += sec;
      else if (status === "text") bucket.secondsText += sec;
      else if (status === "busy") bucket.secondsBusy += sec;
      acc.set(row.model_user_id as string, bucket);
    }

    const profiles = await loadFemalePresenceRows();
    const profileById = new Map(profiles.map((p) => [p.user_id, p]));

    const report: ModelPresenceReportRow[] = [];
    for (const [modelUserId, bucket] of acc) {
      const p = profileById.get(modelUserId);
      const total =
        bucket.secondsVoice + bucket.secondsVideo + bucket.secondsText + bucket.secondsBusy;
      if (total <= 0) continue;
      report.push({
        modelUserId,
        nickname: p?.nickname?.trim() || "Model",
        phone: p ? phoneFromRow(p) : null,
        secondsVoiceOnline: bucket.secondsVoice,
        secondsVideoCapableOnline: bucket.secondsVideo,
        secondsTextOnline: bucket.secondsText,
        secondsBusy: bucket.secondsBusy,
        secondsTotalTracked: total,
      });
    }

    report.sort((a, b) => b.secondsTotalTracked - a.secondsTotalTracked);
    return report;
  },

  async getLeaderboard(
    kind: AnalyticsLeaderboardKind,
    period: string,
    limit: number,
  ): Promise<AnalyticsLeaderboardRow[]> {
    const sinceIso = parsePeriodToIso(period);
    const profiles = await loadFemalePresenceRows();
    const profileById = new Map(profiles.map((p) => [p.user_id, p]));

    if (kind === "online_time") {
      const toIso = new Date().toISOString();
      const fromIso = sinceIso ?? new Date(0).toISOString();
      const report = await this.getPresenceReport(fromIso, toIso);
      const activeStatuses = report.filter((r) => r.secondsTotalTracked > 0);
      return activeStatuses.slice(0, limit).map((r, i) => ({
        rank: i + 1,
        modelUserId: r.modelUserId,
        nickname: r.nickname,
        phone: r.phone,
        value: r.secondsTotalTracked,
        valueLabel: formatDuration(r.secondsTotalTracked),
        extra: `Voice ${formatDuration(r.secondsVoiceOnline)} · Text ${formatDuration(r.secondsTextOnline)}`,
      }));
    }

    if (kind === "rating") {
      const rated = profiles
        .filter((p) => (p.rating_count ?? 0) >= 1 && (p.rating_avg ?? 0) > 0)
        .sort((a, b) => (b.rating_avg ?? 0) - (a.rating_avg ?? 0));
      return rated.slice(0, limit).map((p, i) => ({
        rank: i + 1,
        modelUserId: p.user_id,
        nickname: p.nickname?.trim() || "Model",
        phone: phoneFromRow(p),
        value: Number(p.rating_avg ?? 0),
        valueLabel: `${Number(p.rating_avg ?? 0).toFixed(2)} ★`,
        extra: `${p.rating_count ?? 0} ratings`,
      }));
    }

    const earnings = await aggregateEarningsByModel(sinceIso);
    const pick = (key: keyof EarningsBucket) =>
      [...earnings.entries()]
        .map(([modelUserId, bucket]) => ({
          modelUserId,
          amount: bucket[key],
        }))
        .filter((x) => x.amount > 0)
        .sort((a, b) => b.amount - a.amount);

    let sorted: { modelUserId: string; amount: number }[] = [];
    if (kind === "earnings_total") sorted = pick("totalInr");
    else if (kind === "earnings_video") sorted = pick("videoInr");
    else if (kind === "earnings_voice") sorted = pick("voiceInr");
    else if (kind === "earnings_text") sorted = pick("textInr");

    return sorted.slice(0, limit).map((row, i) => {
      const p = profileById.get(row.modelUserId);
      return {
        rank: i + 1,
        modelUserId: row.modelUserId,
        nickname: p?.nickname?.trim() || "Model",
        phone: p ? phoneFromRow(p) : null,
        value: row.amount,
        valueLabel: `₹${Math.round(row.amount).toLocaleString("en-IN")}`,
        extra: null,
      };
    });
  },
};

type EarningsBucket = {
  totalInr: number;
  voiceInr: number;
  videoInr: number;
  textInr: number;
};

async function aggregateEarningsByModel(sinceIso: string | null): Promise<Map<string, EarningsBucket>> {
  const supabase = getSupabaseAdminClient();
  const map = new Map<string, EarningsBucket>();

  const bump = (modelId: string, patch: Partial<EarningsBucket>) => {
    const cur = map.get(modelId) ?? { totalInr: 0, voiceInr: 0, videoInr: 0, textInr: 0 };
    map.set(modelId, {
      totalInr: cur.totalInr + (patch.totalInr ?? 0),
      voiceInr: cur.voiceInr + (patch.voiceInr ?? 0),
      videoInr: cur.videoInr + (patch.videoInr ?? 0),
      textInr: cur.textInr + (patch.textInr ?? 0),
    });
  };

  let callQuery = supabase
    .from("call_sessions")
    .select(
      "receiver_user_id,billing_model_voice_inr,billing_model_video_inr,billing_model_credited_inr,billing_finalized,ended_at",
    )
    .eq("billing_finalized", true);
  if (sinceIso) callQuery = callQuery.gte("ended_at", sinceIso);

  const { data: calls, error: callErr } = await callQuery;
  if (callErr) throw new Error(pgErrorText(callErr));

  for (const row of calls ?? []) {
    const modelId = row.receiver_user_id as string;
    const voice = Number(row.billing_model_voice_inr ?? 0);
    const video = Number(row.billing_model_video_inr ?? 0);
    let total = voice + video;
    if (total <= 0) total = Number(row.billing_model_credited_inr ?? 0);
    bump(modelId, { totalInr: total, voiceInr: voice, videoInr: video });
  }

  let chatQuery = supabase
    .from("chat_sessions")
    .select("receiver_user_id,billing_model_credited_inr,billing_finalized,ended_at")
    .eq("billing_finalized", true);
  if (sinceIso) chatQuery = chatQuery.gte("ended_at", sinceIso);

  const { data: chats, error: chatErr } = await chatQuery;
  if (chatErr) throw new Error(pgErrorText(chatErr));

  for (const row of chats ?? []) {
    const modelId = row.receiver_user_id as string;
    const text = Number(row.billing_model_credited_inr ?? 0);
    bump(modelId, { totalInr: text, textInr: text });
  }

  return map;
}

function formatDuration(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}