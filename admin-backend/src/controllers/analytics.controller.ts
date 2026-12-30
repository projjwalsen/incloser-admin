import type { AnalyticsLeaderboardKind } from "@incloser/shared-types";
import type { Request, Response } from "express";
import { analyticsService } from "../services/analytics.service.js";
import { fail, ok } from "../utils/http.js";

const LEADERBOARD_KINDS = new Set<AnalyticsLeaderboardKind>([
  "online_time",
  "earnings_total",
  "earnings_video",
  "earnings_voice",
  "earnings_text",
  "rating",
]);

export const analyticsController = {
  async live(_req: Request, res: Response) {
    try {
      const data = await analyticsService.getLivePresence();
      return ok(res, data);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load live presence";
      return fail(res, message, 502);
    }
  },

  async presenceReport(req: Request, res: Response) {
    const from = typeof req.query.from === "string" ? req.query.from : "";
    const to = typeof req.query.to === "string" ? req.query.to : "";
    if (!from || !to) return fail(res, "Query params from and to (ISO dates) are required", 422);
    try {
      const rows = await analyticsService.getPresenceReport(from, to);
      return ok(res, { rows, from, to });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load presence report";
      return fail(res, message, 502);
    }
  },

  async leaderboard(req: Request, res: Response) {
    const kindRaw = typeof req.query.kind === "string" ? req.query.kind : "earnings_total";
    if (!LEADERBOARD_KINDS.has(kindRaw as AnalyticsLeaderboardKind)) {
      return fail(res, `Invalid kind. Use: ${[...LEADERBOARD_KINDS].join(", ")}`, 422);
    }
    const period = typeof req.query.period === "string" ? req.query.period : "7d";
    const limitRaw = typeof req.query.limit === "string" ? Number(req.query.limit) : 25;
    const limit = Number.isFinite(limitRaw) ? Math.min(100, Math.max(1, limitRaw)) : 25;
    try {
      const rows = await analyticsService.getLeaderboard(
        kindRaw as AnalyticsLeaderboardKind,
        period,
        limit,
      );
      return ok(res, { kind: kindRaw, period, rows });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load leaderboard";
      return fail(res, message, 502);
    }
  },
};