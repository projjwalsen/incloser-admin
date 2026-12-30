import type { Request, Response } from "express";
import type {
  SafetyReportCategory,
  SafetyReportPriority,
  SafetyReportStatus,
} from "@incloser/shared-types";
import { createAuditLog } from "../services/audit-logs.service.js";
import { safetyReportsService } from "../services/safetyReports.service.js";
import { fail, ok } from "../utils/http.js";

type RequestWithAdmin = Request & { admin?: { id: string; email: string } };

const STATUSES = new Set<SafetyReportStatus>([
  "open",
  "in_review",
  "resolved",
  "escalated",
  "dismissed",
]);

const PRIORITIES = new Set<SafetyReportPriority>(["standard", "high", "critical"]);

const CATEGORIES = new Set<SafetyReportCategory>([
  "child_safety",
  "harassment",
  "harmful_content",
  "fake_account",
  "other",
]);

export const safetyReportsController = {
  async list(req: Request, res: Response) {
    try {
      const q = req.query;
      const page = q.page ? Number(q.page) : 1;
      const limit = q.limit ? Number(q.limit) : 25;
      const statusRaw = typeof q.status === "string" ? q.status : "all";
      const categoryRaw = typeof q.category === "string" ? q.category : "all";
      const priorityRaw = typeof q.priority === "string" ? q.priority : "all";

      if (statusRaw !== "all" && !STATUSES.has(statusRaw as SafetyReportStatus)) {
        return fail(res, "Invalid status filter", 422);
      }
      if (categoryRaw !== "all" && !CATEGORIES.has(categoryRaw as SafetyReportCategory)) {
        return fail(res, "Invalid category filter", 422);
      }
      if (priorityRaw !== "all" && !PRIORITIES.has(priorityRaw as SafetyReportPriority)) {
        return fail(res, "Invalid priority filter", 422);
      }

      const data = await safetyReportsService.list({
        page,
        limit,
        status: statusRaw as SafetyReportStatus | "all",
        category: categoryRaw as SafetyReportCategory | "all",
        priority: priorityRaw as SafetyReportPriority | "all",
      });
      return ok(res, data);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load safety reports";
      return fail(res, message, 502);
    }
  },

  async update(req: Request, res: Response) {
    const idRaw = req.params.id;
    const id = Array.isArray(idRaw) ? idRaw[0] : idRaw;
    if (!id) return fail(res, "Report id required", 422);

    const body = req.body as Record<string, unknown>;
    const status = typeof body.status === "string" ? (body.status as SafetyReportStatus) : undefined;
    const priority =
      typeof body.priority === "string" ? (body.priority as SafetyReportPriority) : undefined;
    const moderatorNotes =
      body.moderatorNotes === null
        ? null
        : typeof body.moderatorNotes === "string"
          ? body.moderatorNotes
          : undefined;

    if (!status && !priority && moderatorNotes === undefined) {
      return fail(res, "No fields to update", 422);
    }
    if (status && !STATUSES.has(status)) {
      return fail(res, "Invalid status", 422);
    }
    if (priority && !PRIORITIES.has(priority)) {
      return fail(res, "Invalid priority", 422);
    }
    if (
      moderatorNotes !== undefined &&
      moderatorNotes !== null &&
      moderatorNotes.length > 8000
    ) {
      return fail(res, "Moderator notes too long", 422);
    }

    try {
      const row = await safetyReportsService.update(id, { status, priority, moderatorNotes });
      const admin = (req as RequestWithAdmin).admin;
      if (admin) {
        await createAuditLog({
          adminId: admin.id,
          action: "safety_report.update",
          entityType: "safety_report",
          entityId: id,
          metadata: {
            adminEmail: admin.email,
            status: row.status,
            priority: row.priority,
            publicReference: row.publicReference,
          },
        });
      }
      return ok(res, row);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to update safety report";
      return fail(res, message, 502);
    }
  },
};