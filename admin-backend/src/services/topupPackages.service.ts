import type { AdminWalletTopupPackage } from "@incloser/shared-types";
import { isMissingRelationError, pgErrorText } from "../lib/supabase-errors.js";
import { getSupabaseAdminClient } from "../lib/supabase.js";

const TABLE_SETUP =
  "wallet_topup_packages table is missing: run `supabase/billing.sql` in Supabase, then reload.";

type Row = {
  id: string;
  title: string;
  amount_inr: number;
  bonus_inr: number;
  sort_order: number;
  is_active: boolean;
  created_at: string;
};

function mapRow(row: Row): AdminWalletTopupPackage {
  return {
    id: row.id,
    title: row.title,
    amountInr: Number(row.amount_inr),
    bonusInr: Number(row.bonus_inr),
    sortOrder: row.sort_order,
    isActive: row.is_active,
    createdAt: row.created_at,
  };
}

const SELECT_COLS = "id,title,amount_inr,bonus_inr,sort_order,is_active,created_at";

export type CreateTopupPackageInput = {
  title: string;
  amountInr: number;
  bonusInr: number;
  sortOrder: number;
  isActive: boolean;
};

export type UpdateTopupPackageInput = {
  title?: string;
  amountInr?: number;
  bonusInr?: number;
  sortOrder?: number;
  isActive?: boolean;
};

export const topupPackagesService = {
  async list(): Promise<AdminWalletTopupPackage[]> {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from("wallet_topup_packages")
      .select(SELECT_COLS)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) {
      if (isMissingRelationError(error)) return [];
      throw new Error(`Top-up packages list failed: ${pgErrorText(error)}`);
    }
    return ((data ?? []) as Row[]).map(mapRow);
  },

  async create(input: CreateTopupPackageInput): Promise<AdminWalletTopupPackage> {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from("wallet_topup_packages")
      .insert({
        title: input.title.trim(),
        amount_inr: input.amountInr,
        bonus_inr: input.bonusInr,
        sort_order: input.sortOrder,
        is_active: input.isActive,
      })
      .select(SELECT_COLS)
      .single();
    if (error) {
      if (isMissingRelationError(error)) throw new Error(TABLE_SETUP);
      throw new Error(`Create top-up package failed: ${pgErrorText(error)}`);
    }
    return mapRow(data as Row);
  },

  async update(id: string, input: UpdateTopupPackageInput): Promise<AdminWalletTopupPackage> {
    const supabase = getSupabaseAdminClient();
    const patch: Record<string, unknown> = {};
    if (input.title !== undefined) patch.title = input.title.trim();
    if (input.amountInr !== undefined) patch.amount_inr = input.amountInr;
    if (input.bonusInr !== undefined) patch.bonus_inr = input.bonusInr;
    if (input.sortOrder !== undefined) patch.sort_order = input.sortOrder;
    if (input.isActive !== undefined) patch.is_active = input.isActive;

    const { data, error } = await supabase
      .from("wallet_topup_packages")
      .update(patch)
      .eq("id", id)
      .select(SELECT_COLS)
      .maybeSingle();
    if (error) {
      throw new Error(`Update top-up package failed: ${pgErrorText(error)}`);
    }
    if (!data) {
      throw new Error("Top-up package not found");
    }
    return mapRow(data as Row);
  },

  async remove(id: string): Promise<void> {
    const supabase = getSupabaseAdminClient();
    const { error } = await supabase.from("wallet_topup_packages").delete().eq("id", id);
    if (error) {
      const msg = pgErrorText(error);
      if (msg.includes("foreign key") || msg.includes("violates")) {
        throw new Error(
          "Cannot delete: this package has payment orders. Set it inactive instead."
        );
      }
      throw new Error(`Delete top-up package failed: ${msg}`);
    }
  },
};