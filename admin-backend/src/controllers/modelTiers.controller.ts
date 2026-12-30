import type { Request, Response } from "express";
import { modelTiersService } from "../services/modelTiers.service.js";
import { createAuditLog } from "../services/audit-logs.service.js";
import { fail, ok } from "../utils/http.js";

type RequestWithAdmin = Request & { admin?: { id: string; email: string } };

function parseOptionalNumber(body: Record<string, unknown>, key: string): number | undefined {
  if (!(key in body)) return undefined;
  const v = body[key];
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim()) {
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

export const modelTiersController = {
  async list(_req: Request, res: Response) {
    try {
      const data = await modelTiersService.list();
      return ok(res, data);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load model tiers";
      return fail(res, message, 502);
    }
  },

  async update(req: Request, res: Response) {
    const id = typeof req.params.id === "string" ? req.params.id : "";
    if (!id.trim()) return fail(res, "id is required", 422);

    const body = req.body as Record<string, unknown>;
    const minLifetimeCalls = parseOptionalNumber(body, "minLifetimeCalls");
    if (minLifetimeCalls !== undefined && (minLifetimeCalls < 0 || !Number.isInteger(minLifetimeCalls))) {
      return fail(res, "minLifetimeCalls must be a non-negative integer", 422);
    }

    const sortOrder = parseOptionalNumber(body, "sortOrder");
    const cardGradient = modelTiersService.parseGradientInput(body.cardGradient);
    const barGradient = modelTiersService.parseGradientInput(body.barGradient);

    try {
      const row = await modelTiersService.update(id, {
        displayName: typeof body.displayName === "string" ? body.displayName : undefined,
        minLifetimeCalls,
        sortOrder: sortOrder !== undefined ? Math.trunc(sortOrder) : undefined,
        benefitsMarkdown:
          "benefitsMarkdown" in body
            ? typeof body.benefitsMarkdown === "string"
              ? body.benefitsMarkdown
              : body.benefitsMarkdown === null
                ? null
                : undefined
            : undefined,
        cardGradient,
        barGradient,
        accent: typeof body.accent === "string" ? body.accent : undefined,
        trophyColor: typeof body.trophyColor === "string" ? body.trophyColor : undefined,
        shadowColor: typeof body.shadowColor === "string" ? body.shadowColor : undefined,
        isActive:
          typeof body.isActive === "boolean"
            ? body.isActive
            : body.isActive === "true"
              ? true
              : body.isActive === "false"
                ? false
                : undefined,
      });

      const admin = (req as RequestWithAdmin).admin;
      if (admin) {
        await createAuditLog({
          adminId: admin.id,
          action: "UPDATE_MODEL_TIER",
          entityType: "model_tier_definitions",
          entityId: row.id,
          metadata: { adminEmail: admin.email, displayName: row.displayName },
        });
      }

      return ok(res, row);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to update model tier";
      return fail(res, message, 502);
    }
  },
};