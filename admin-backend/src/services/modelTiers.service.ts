import type { ModelTierDefinition } from "@incloser/shared-types";
import { isMissingRelationError, pgErrorText } from "../lib/supabase-errors.js";
import { getSupabaseAdminClient } from "../lib/supabase.js";

const TABLE_SETUP =
  "Model tier table is missing: run `supabase/model_tier_system.sql` in the Supabase SQL editor, then reload.";

type TierRecord = {
  id: string;
  display_name: string;
  min_lifetime_calls: number | string;
  sort_order: number;
  benefits_markdown: string | null;
  card_gradient: unknown;
  bar_gradient: unknown;
  accent: string;
  trophy_color: string;
  shadow_color: string;
  is_active: boolean;
  created_at: string;
  updated_at: string | null;
};

function parseGradient(raw: unknown, fallback: string[]): string[] {
  if (!Array.isArray(raw)) return fallback;
  const colors = raw.filter((c): c is string => typeof c === "string" && c.trim().length > 0);
  return colors.length >= 2 ? colors : fallback;
}

function mapRow(row: TierRecord): ModelTierDefinition {
  return {
    id: row.id,
    displayName: row.display_name,
    minLifetimeCalls: Number(row.min_lifetime_calls),
    sortOrder: row.sort_order,
    benefitsMarkdown: row.benefits_markdown,
    cardGradient: parseGradient(row.card_gradient, ["#6B4423", "#A97142", "#CD9B5C"]),
    barGradient: parseGradient(row.bar_gradient, ["#F0D5B8", "#CD9B5C", "#A97142"]),
    accent: row.accent,
    trophyColor: row.trophy_color,
    shadowColor: row.shadow_color,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? row.created_at,
  };
}

const SELECT_COLS =
  "id,display_name,min_lifetime_calls,sort_order,benefits_markdown,card_gradient,bar_gradient,accent,trophy_color,shadow_color,is_active,created_at,updated_at";

export type UpdateModelTierInput = {
  displayName?: string;
  minLifetimeCalls?: number;
  sortOrder?: number;
  benefitsMarkdown?: string | null;
  cardGradient?: string[];
  barGradient?: string[];
  accent?: string;
  trophyColor?: string;
  shadowColor?: string;
  isActive?: boolean;
};

function parseGradientInput(body: unknown): string[] | undefined {
  if (body === undefined) return undefined;
  if (typeof body === "string") {
    try {
      const parsed = JSON.parse(body) as unknown;
      if (Array.isArray(parsed)) return parsed.filter((c): c is string => typeof c === "string");
    } catch {
      return body
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  if (Array.isArray(body)) return body.filter((c): c is string => typeof c === "string");
  return undefined;
}

export const modelTiersService = {
  async list(): Promise<ModelTierDefinition[]> {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from("model_tier_definitions")
      .select(SELECT_COLS)
      .order("sort_order", { ascending: true });

    if (error) {
      if (isMissingRelationError(error)) throw new Error(TABLE_SETUP);
      throw new Error(pgErrorText(error));
    }

    return (data as TierRecord[]).map(mapRow);
  },

  async update(id: string, input: UpdateModelTierInput): Promise<ModelTierDefinition> {
    const supabase = getSupabaseAdminClient();
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };

    if (input.displayName !== undefined) patch.display_name = input.displayName.trim();
    if (input.minLifetimeCalls !== undefined) patch.min_lifetime_calls = input.minLifetimeCalls;
    if (input.sortOrder !== undefined) patch.sort_order = input.sortOrder;
    if (input.benefitsMarkdown !== undefined) patch.benefits_markdown = input.benefitsMarkdown;
    if (input.cardGradient !== undefined) patch.card_gradient = input.cardGradient;
    if (input.barGradient !== undefined) patch.bar_gradient = input.barGradient;
    if (input.accent !== undefined) patch.accent = input.accent.trim();
    if (input.trophyColor !== undefined) patch.trophy_color = input.trophyColor.trim();
    if (input.shadowColor !== undefined) patch.shadow_color = input.shadowColor.trim();
    if (input.isActive !== undefined) patch.is_active = input.isActive;

    const { data, error } = await supabase
      .from("model_tier_definitions")
      .update(patch)
      .eq("id", id)
      .select(SELECT_COLS)
      .single();

    if (error) {
      if (isMissingRelationError(error)) throw new Error(TABLE_SETUP);
      throw new Error(pgErrorText(error));
    }

    return mapRow(data as TierRecord);
  },

  parseGradientInput,
};