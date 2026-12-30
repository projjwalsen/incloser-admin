import type { ModelTierDefinition } from "@incloser/shared-types";
import { adminGet, adminPatch } from "@/lib/api-client";

export function fetchModelTiers(): Promise<ModelTierDefinition[]> {
  return adminGet<ModelTierDefinition[]>("/cms/model-tiers");
}

export type UpdateModelTierPayload = {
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

export function updateModelTier(id: string, payload: UpdateModelTierPayload): Promise<ModelTierDefinition> {
  return adminPatch<ModelTierDefinition>(`/cms/model-tiers/${id}`, payload);
}