import type { Request, Response } from "express";
import { createAuditLog } from "../services/audit-logs.service.js";
import { financeService } from "../services/finance.service.js";
import { topupPackagesService } from "../services/topupPackages.service.js";
import { fail, ok } from "../utils/http.js";

type RequestWithAdmin = Request & { admin?: { id: string; email: string } };

function parseTopupBody(body: Record<string, unknown>) {
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const amountInr = Number(body.amountInr);
  const bonusInr = body.bonusInr != null ? Number(body.bonusInr) : 0;
  const sortOrder = body.sortOrder != null ? Number(body.sortOrder) : NaN;
  const isActive =
    typeof body.isActive === "boolean"
      ? body.isActive
      : body.isActive === "true"
        ? true
        : body.isActive === "false"
          ? false
          : undefined;
  return { title, amountInr, bonusInr, sortOrder, isActive };
}

function validateCreate(fields: ReturnType<typeof parseTopupBody>): string | null {
  if (!fields.title) return "title is required";
  if (!Number.isFinite(fields.amountInr) || fields.amountInr <= 0) {
    return "amountInr must be a positive number";
  }
  if (!Number.isFinite(fields.bonusInr) || fields.bonusInr < 0) {
    return "bonusInr must be zero or greater";
  }
  if (!Number.isFinite(fields.sortOrder)) return "sortOrder must be a number";
  if (fields.isActive === undefined) return "isActive is required";
  return null;
}

export const financeController = {
  async wallets(_req: Request, res: Response) {
    try {
      return ok(res, await financeService.wallets());
    } catch (error) {
      return fail(res, error instanceof Error ? error.message : "Failed to load wallets", 502);
    }
  },

  async revenue(_req: Request, res: Response) {
    try {
      return ok(res, await financeService.revenue());
    } catch (error) {
      return fail(res, error instanceof Error ? error.message : "Failed to load revenue", 502);
    }
  },

  async listTopupPackages(_req: Request, res: Response) {
    try {
      return ok(res, await topupPackagesService.list());
    } catch (error) {
      return fail(res, error instanceof Error ? error.message : "Failed to load top-up packages", 502);
    }
  },

  async createTopupPackage(req: Request, res: Response) {
    const fields = parseTopupBody((req.body ?? {}) as Record<string, unknown>);
    const err = validateCreate(fields);
    if (err) return fail(res, err, 422);
    try {
      const row = await topupPackagesService.create({
        title: fields.title,
        amountInr: fields.amountInr,
        bonusInr: fields.bonusInr,
        sortOrder: Math.trunc(fields.sortOrder),
        isActive: fields.isActive!,
      });
      const admin = (req as RequestWithAdmin).admin;
      if (admin) {
        await createAuditLog({
          adminId: admin.id,
          action: "CREATE_TOPUP_PACKAGE",
          entityType: "wallet_topup_packages",
          entityId: row.id,
          metadata: { adminEmail: admin.email, title: row.title, amountInr: row.amountInr },
        });
      }
      return ok(res, row, "Created", 201);
    } catch (error) {
      return fail(res, error instanceof Error ? error.message : "Failed to create package", 502);
    }
  },

  async patchTopupPackage(req: Request, res: Response) {
    const id = typeof req.params.id === "string" ? req.params.id : req.params.id?.[0];
    if (!id) return fail(res, "Missing id", 400);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const patch: Parameters<typeof topupPackagesService.update>[1] = {};
    if ("title" in body) {
      if (typeof body.title !== "string" || !body.title.trim()) {
        return fail(res, "title must be a non-empty string", 422);
      }
      patch.title = body.title.trim();
    }
    if ("amountInr" in body) {
      const n = Number(body.amountInr);
      if (!Number.isFinite(n) || n <= 0) return fail(res, "amountInr must be positive", 422);
      patch.amountInr = n;
    }
    if ("bonusInr" in body) {
      const n = Number(body.bonusInr);
      if (!Number.isFinite(n) || n < 0) return fail(res, "bonusInr must be >= 0", 422);
      patch.bonusInr = n;
    }
    if ("sortOrder" in body) {
      const n = Number(body.sortOrder);
      if (!Number.isFinite(n)) return fail(res, "sortOrder must be a number", 422);
      patch.sortOrder = Math.trunc(n);
    }
    if ("isActive" in body) {
      patch.isActive =
        typeof body.isActive === "boolean"
          ? body.isActive
          : body.isActive === "true";
    }
    if (Object.keys(patch).length === 0) return fail(res, "No fields to update", 422);
    try {
      const row = await topupPackagesService.update(id, patch);
      const admin = (req as RequestWithAdmin).admin;
      if (admin) {
        await createAuditLog({
          adminId: admin.id,
          action: "UPDATE_TOPUP_PACKAGE",
          entityType: "wallet_topup_packages",
          entityId: row.id,
          metadata: { adminEmail: admin.email, ...patch },
        });
      }
      return ok(res, row, "Updated");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to update package";
      const status = message.includes("not found") ? 404 : 502;
      return fail(res, message, status);
    }
  },

  async deleteTopupPackage(req: Request, res: Response) {
    const id = typeof req.params.id === "string" ? req.params.id : req.params.id?.[0];
    if (!id) return fail(res, "Missing id", 400);
    try {
      await topupPackagesService.remove(id);
      const admin = (req as RequestWithAdmin).admin;
      if (admin) {
        await createAuditLog({
          adminId: admin.id,
          action: "DELETE_TOPUP_PACKAGE",
          entityType: "wallet_topup_packages",
          entityId: id,
          metadata: { adminEmail: admin.email },
        });
      }
      return ok(res, { id }, "Deleted");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to delete package";
      const status = message.includes("Cannot delete") ? 409 : 502;
      return fail(res, message, status);
    }
  },
};
