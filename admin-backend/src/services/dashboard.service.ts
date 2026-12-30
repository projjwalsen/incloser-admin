import type { PostgrestError } from "@supabase/supabase-js";
import type { DashboardCharts, DashboardSummary } from "@incloser/shared-types";
import { isLikelySupabaseInfraFailure, isMissingRelationError, pgErrorText } from "../lib/supabase-errors.js";
import { getSupabaseAdminClient } from "../lib/supabase.js";

const IST_TIME_ZONE = "Asia/Kolkata";

/** Calendar day key in IST (YYYY-MM-DD) for bucketing timestamptz rows. */
function dayKeyFromIso(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-CA", { timeZone: IST_TIME_ZONE });
}

function isoDateOnlyInIst(date: Date): string {
  return dayKeyFromIso(date.toISOString());
}

function startOfTodayIso(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function buildLastNDays(n: number): { key: string; label: string }[] {
  const days: { key: string; label: string }[] = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push({
      key: isoDateOnlyInIst(d),
      label: d.toLocaleDateString("en-IN", { weekday: "short", timeZone: IST_TIME_ZONE }),
    });
  }
  return days;
}

function emptyDashboardSummary(): DashboardSummary {
  return {
    totalUsers: 0,
    totalMaleUsers: 0,
    totalModels: 0,
    newRegistrationsToday: 0,
    newMaleRegistrationsToday: 0,
    pendingProfileVerifications: 0,
    pendingAudioVerifications: 0,
    pendingWithdrawals: 0,
    totalTokenRevenue: 0,
    platformEarnings: 0,
  };
}

function emptyDashboardCharts(): DashboardCharts {
  const days = buildLastNDays(7);
  return {
    registrationsTrend: days.map(({ label }) => ({ label, value: 0 })),
    revenueTrend: days.map(({ label }) => ({ label, value: 0 })),
    verificationTrend: days.map(({ label }) => ({ label, value: 0 })),
  };
}

const SESSION_CHARGE_SOURCES = new Set([
  "text_charge",
  "voice_charge",
  "video_charge",
  "call_charge",
]);

type SupabaseAdmin = ReturnType<typeof getSupabaseAdminClient>;

async function fetchRowsSince(
  supabase: SupabaseAdmin,
  table: string,
  select: string,
  sinceIso: string,
  options?: {
    dateColumn?: string;
    pageSize?: number;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    applyFilter?: (query: any) => any;
  }
): Promise<Array<Record<string, unknown>>> {
  const dateColumn = options?.dateColumn ?? "created_at";
  const pageSize = options?.pageSize ?? 1000;
  const rows: Array<Record<string, unknown>> = [];
  let from = 0;

  while (true) {
    let query = supabase.from(table).select(select).gte(dateColumn, sinceIso).order(dateColumn, {
      ascending: true,
    });
    if (options?.applyFilter) {
      query = options.applyFilter(query);
    }
    const { data, error } = await query.range(from, from + pageSize - 1);
    if (error) throw error;
    const batch = (data ?? []) as unknown as Array<Record<string, unknown>>;
    rows.push(...batch);
    if (batch.length < pageSize) break;
    from += pageSize;
    if (from > 100_000) break;
  }

  return rows;
}

function dayKeyFromRow(row: Record<string, unknown>, fieldCandidates: string[]): string {
  const raw = fieldCandidates.map((key) => row[key]).find((v) => typeof v === "string") as string | undefined;
  if (!raw) return "";
  return dayKeyFromIso(raw);
}

function groupByDayCountIst(rows: Array<Record<string, unknown>>, fieldCandidates: string[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    const key = dayKeyFromRow(row, fieldCandidates);
    if (!key) continue;
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return map;
}

function groupByDayAmountIst(
  rows: Array<Record<string, unknown>>,
  dateFieldCandidates: string[],
  amountField = "amount_rupees"
): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    const key = dayKeyFromRow(row, dateFieldCandidates);
    if (!key) continue;
    const amount = Math.abs(Number(row[amountField] ?? row.amount ?? 0));
    if (!Number.isFinite(amount)) continue;
    map.set(key, (map.get(key) ?? 0) + amount);
  }
  return map;
}

function asPostgrestError(err: unknown): PostgrestError {
  if (err && typeof err === "object" && "message" in err) {
    return err as PostgrestError;
  }
  return { message: String(err) } as PostgrestError;
}

function isRevenueTransaction(row: Record<string, unknown>): boolean {
  const source = String(row.source ?? "");
  const type = String(row.transaction_type ?? "").toLowerCase();
  if (SESSION_CHARGE_SOURCES.has(source) && type === "debit") return true;
  if ((source === "topup" || source === "token_purchase") && type === "credit") return true;
  return false;
}

export const dashboardService = {
  async summary(): Promise<DashboardSummary> {
    const supabase = getSupabaseAdminClient();
    const todayIso = startOfTodayIso();

    const [
      usersCountRes,
      maleUsersCountRes,
      modelsCountRes,
      pendingProfilesRes,
      pendingAudioRes,
      pendingWithdrawalsRes,
      newUsersTodayRes,
      newMaleUsersTodayRes,
      todayTxRes,
    ] = await Promise.all([
      supabase.from("users").select("id", { count: "exact", head: true }),
      supabase.from("users").select("id", { count: "exact", head: true }).eq("role", "user"),
      supabase.from("female_profiles").select("id", { count: "exact", head: true }),
      supabase.from("female_profiles").select("id", { count: "exact", head: true }).eq("verification_status", "pending"),
      supabase.from("audio_verifications").select("id", { count: "exact", head: true }).eq("status", "pending"),
      supabase.from("withdrawals").select("id", { count: "exact", head: true }).eq("status", "pending"),
      supabase.from("users").select("id", { count: "exact", head: true }).gte("created_at", todayIso),
      supabase
        .from("users")
        .select("id", { count: "exact", head: true })
        .eq("role", "user")
        .gte("created_at", todayIso),
      supabase
        .from("wallet_transactions")
        .select("amount_rupees,source,transaction_type")
        .gte("created_at", todayIso)
        .limit(10_000),
    ]);

    let skipTransactionsSummary = false;
    /** Per-query failures use 0 for that metric instead of failing the whole dashboard. */
    const summaryDegraded = new Set<string>();
    for (const [label, res] of [
      ["users", usersCountRes],
      ["users (male)", maleUsersCountRes],
      ["female_profiles", modelsCountRes],
      ["female_profiles (pending)", pendingProfilesRes],
      ["audio_verifications", pendingAudioRes],
      ["withdrawals", pendingWithdrawalsRes],
      ["users (today)", newUsersTodayRes],
      ["users (male today)", newMaleUsersTodayRes],
      ["wallet_transactions", todayTxRes],
    ] as const) {
      const err = res.error;
      if (!err) continue;
      if (isLikelySupabaseInfraFailure(err)) {
        console.warn("[dashboard] summary: Supabase unreachable, using empty summary:", pgErrorText(err));
        return emptyDashboardSummary();
      }
      if (label === "wallet_transactions") {
        console.warn("[dashboard] summary: wallet_transactions skipped:", pgErrorText(err));
        skipTransactionsSummary = true;
        continue;
      }
      if (isMissingRelationError(err)) {
        console.warn(`[dashboard] summary: skipping missing relation (${label}):`, pgErrorText(err));
        summaryDegraded.add(label);
        continue;
      }
      console.warn(`[dashboard] summary: ${label} failed, using 0 for that metric:`, pgErrorText(err));
      summaryDegraded.add(label);
    }

    const txRows = (skipTransactionsSummary ? [] : (todayTxRes.data ?? [])) as Array<Record<string, unknown>>;
    let sessionGross = 0;
    let topupGross = 0;
    let modelCredited = 0;
    for (const row of txRows) {
      const amount = Math.abs(Number(row.amount_rupees ?? 0));
      if (!Number.isFinite(amount)) continue;
      const source = String(row.source ?? "");
      const type = String(row.transaction_type ?? "").toLowerCase();
      if (SESSION_CHARGE_SOURCES.has(source) && type === "debit") {
        sessionGross += amount;
      } else if ((source === "topup" || source === "token_purchase") && type === "credit") {
        topupGross += amount;
      }
      if ((source === "model_earning" || source === "host_payout") && type === "credit") {
        modelCredited += amount;
      }
    }
    const totalTokenRevenue = Math.round(sessionGross > 0 ? sessionGross : topupGross);
    const platformEarnings = Math.max(
      0,
      Math.round(sessionGross > 0 ? sessionGross - modelCredited : 0)
    );

    const countOrZero = (label: string, res: { count: number | null; error: PostgrestError | null }): number => {
      if (summaryDegraded.has(label)) return 0;
      if (!res.error) return res.count ?? 0;
      if (isMissingRelationError(res.error)) return 0;
      return res.count ?? 0;
    };

    return {
      totalUsers: countOrZero("users", usersCountRes),
      totalMaleUsers: countOrZero("users (male)", maleUsersCountRes),
      totalModels: countOrZero("female_profiles", modelsCountRes),
      newRegistrationsToday: countOrZero("users (today)", newUsersTodayRes),
      newMaleRegistrationsToday: countOrZero("users (male today)", newMaleUsersTodayRes),
      pendingProfileVerifications: countOrZero("female_profiles (pending)", pendingProfilesRes),
      pendingAudioVerifications: countOrZero("audio_verifications", pendingAudioRes),
      pendingWithdrawals: countOrZero("withdrawals", pendingWithdrawalsRes),
      totalTokenRevenue,
      platformEarnings: platformEarnings > 0 ? platformEarnings : Math.round(totalTokenRevenue * 0.2),
    };
  },

  async charts(): Promise<DashboardCharts> {
    const supabase = getSupabaseAdminClient();
    const days = buildLastNDays(7);
    const oldest = new Date();
    oldest.setDate(oldest.getDate() - 6);
    oldest.setHours(0, 0, 0, 0);
    const oldestIso = oldest.toISOString();

    const load = async (
      label: string,
      loader: () => Promise<Array<Record<string, unknown>>>
    ): Promise<Array<Record<string, unknown>>> => {
      try {
        return await loader();
      } catch (err) {
        const pgErr = asPostgrestError(err);
        if (isLikelySupabaseInfraFailure(pgErr)) {
          console.warn("[dashboard] charts: Supabase unreachable, using empty trends:", pgErrorText(pgErr));
          throw err;
        }
        if (isMissingRelationError(pgErr)) {
          console.warn(`[dashboard] charts: skipping missing relation (${label}):`, pgErrorText(pgErr));
          return [];
        }
        console.warn(`[dashboard] charts: ${label} failed:`, pgErrorText(pgErr));
        return [];
      }
    };

    let maleUserRows: Array<Record<string, unknown>> = [];
    let txRowsCharts: Array<Record<string, unknown>> = [];
    let profileRows: Array<Record<string, unknown>> = [];
    let audioRows: Array<Record<string, unknown>> = [];

    try {
      [maleUserRows, txRowsCharts, profileRows, audioRows] = await Promise.all([
        load("users (male)", () =>
          fetchRowsSince(supabase, "users", "created_at", oldestIso, {
            applyFilter: (q) => q.eq("role", "user"),
          })
        ),
        load("wallet_transactions", () =>
          fetchRowsSince(
            supabase,
            "wallet_transactions",
            "created_at,amount_rupees,source,transaction_type",
            oldestIso
          )
        ),
        load("female_profiles", () =>
          fetchRowsSince(supabase, "female_profiles", "created_at", oldestIso)
        ),
        load("audio_verifications", () =>
          fetchRowsSince(supabase, "audio_verifications", "submitted_at,created_at", oldestIso, {
            dateColumn: "submitted_at",
          })
        ),
      ]);
    } catch {
      return emptyDashboardCharts();
    }

    const chargeRows = txRowsCharts.filter(isRevenueTransaction);
    const registrationsByDay = groupByDayCountIst(maleUserRows, ["created_at"]);
    const revenueByDay = groupByDayAmountIst(chargeRows, ["created_at"], "amount_rupees");
    const profileByDay = groupByDayCountIst(profileRows, ["created_at"]);
    const audioByDay = groupByDayCountIst(audioRows, ["submitted_at", "created_at"]);

    const verificationByDay = new Map<string, number>();
    for (const { key } of days) {
      verificationByDay.set(key, (profileByDay.get(key) ?? 0) + (audioByDay.get(key) ?? 0));
    }

    return {
      registrationsTrend: days.map(({ key, label }) => ({ label, value: registrationsByDay.get(key) ?? 0 })),
      revenueTrend: days.map(({ key, label }) => ({ label, value: Math.round(revenueByDay.get(key) ?? 0) })),
      verificationTrend: days.map(({ key, label }) => ({ label, value: verificationByDay.get(key) ?? 0 })),
    };
  },
};
