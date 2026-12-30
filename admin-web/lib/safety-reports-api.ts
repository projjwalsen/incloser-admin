import type {
  PaginatedResult,
  SafetyReportCategory,
  SafetyReportPriority,
  SafetyReportStatus,
  SafetyReportSummary,
  UpdateSafetyReportInput,
} from "@incloser/shared-types";
import { adminGet, adminPatch } from "./api-client";

export async function fetchSafetyReports(params: {
  page?: number;
  limit?: number;
  status?: SafetyReportStatus | "all";
  category?: SafetyReportCategory | "all";
  priority?: SafetyReportPriority | "all";
}): Promise<PaginatedResult<SafetyReportSummary>> {
  const qs = new URLSearchParams();
  if (params.page) qs.set("page", String(params.page));
  if (params.limit) qs.set("limit", String(params.limit));
  if (params.status) qs.set("status", params.status);
  if (params.category) qs.set("category", params.category);
  if (params.priority) qs.set("priority", params.priority);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return adminGet<PaginatedResult<SafetyReportSummary>>(`/safety/reports${suffix}`);
}

export async function patchSafetyReport(
  id: string,
  input: UpdateSafetyReportInput
): Promise<SafetyReportSummary> {
  return adminPatch<SafetyReportSummary>(`/safety/reports/${id}`, input);
}