import type {
  PaginatedResult,
  SafetyReportCategory,
  SafetyReportPriority,
  SafetyReportStatus,
  SafetyReportSummary,
  UpdateSafetyReportInput,
} from "@incloser/shared-types";
import { isMissingRelationError, pgErrorText } from "../lib/supabase-errors.js";
import { getSupabaseAdminClient } from "../lib/supabase.js";

const TABLE_SETUP =
  "Safety reports table is missing: run `supabase/safety_reports.sql` in Supabase SQL editor.";

type ReportRow = {
  id: string;
  public_reference: string;
  reporter_user_id: string | null;
  reported_user_id: string | null;
  reported_content_id: string | null;
  reported_content_type: string | null;
  category: SafetyReportCategory;
  description: string;
  attachment_reference: string | null;
  status: SafetyReportStatus;
  priority: SafetyReportPriority;
  moderator_notes: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
};

const SELECT_COLS =
  "id,public_reference,reporter_user_id,reported_user_id,reported_content_id,reported_content_type,category,description,attachment_reference,status,priority,moderator_notes,reviewed_at,created_at,updated_at";

function mapRow(row: ReportRow): SafetyReportSummary {
  return {
    id: row.id,
    publicReference: row.public_reference,
    reporterUserId: row.reporter_user_id,
    reportedUserId: row.reported_user_id,
    reportedContentId: row.reported_content_id,
    reportedContentType: row.reported_content_type,
    category: row.category,
    description: row.description,
    attachmentReference: row.attachment_reference,
    status: row.status,
    priority: row.priority,
    moderatorNotes: row.moderator_notes,
    reviewedAt: row.reviewed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export type ListSafetyReportsQuery = {
  page?: number;
  limit?: number;
  status?: SafetyReportStatus | "all";
  category?: SafetyReportCategory | "all";
  priority?: SafetyReportPriority | "all";
};

export const safetyReportsService = {
  async list(query: ListSafetyReportsQuery): Promise<PaginatedResult<SafetyReportSummary>> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 25));
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    const supabase = getSupabaseAdminClient();
    let q = supabase
      .from("safety_reports")
      .select(SELECT_COLS, { count: "exact" })
      .order("created_at", { ascending: false });

    if (query.status && query.status !== "all") {
      q = q.eq("status", query.status);
    }
    if (query.category && query.category !== "all") {
      q = q.eq("category", query.category);
    }
    if (query.priority && query.priority !== "all") {
      q = q.eq("priority", query.priority);
    }

    const { data, error, count } = await q.range(from, to);
    if (error) {
      if (isMissingRelationError(error)) {
        throw new Error(TABLE_SETUP);
      }
      throw new Error(`Safety reports list failed: ${pgErrorText(error)}`);
    }

    const total = count ?? 0;
    return {
      items: (data as ReportRow[]).map(mapRow),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  },

  async update(id: string, input: UpdateSafetyReportInput): Promise<SafetyReportSummary> {
    const supabase = getSupabaseAdminClient();
    const patch: Record<string, unknown> = {};
    if (input.status) patch.status = input.status;
    if (input.priority) patch.priority = input.priority;
    if (input.moderatorNotes !== undefined) patch.moderator_notes = input.moderatorNotes;
    if (input.status && input.status !== "open") {
      patch.reviewed_at = new Date().toISOString();
    }

    const { data, error } = await supabase
      .from("safety_reports")
      .update(patch)
      .eq("id", id)
      .select(SELECT_COLS)
      .single();

    if (error) {
      if (isMissingRelationError(error)) {
        throw new Error(TABLE_SETUP);
      }
      throw new Error(`Safety report update failed: ${pgErrorText(error)}`);
    }

    return mapRow(data as ReportRow);
  },
};