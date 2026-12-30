import { getSupabaseAdminClient } from "../lib/supabase.js";
import { pgErrorText } from "../lib/supabase-errors.js";

const RPC_SETUP =
  "Wallet prize credit RPC missing: run supabase/admin_wallet_prize_credit.sql in Supabase SQL editor.";

export type CreditModelWalletInput = {
  femaleProfileId: string;
  userId: string;
  amountInr: number;
  reason: string;
  adminId: string;
  adminEmail: string;
};

export type CreditModelWalletResult = {
  transactionId: string;
  walletId: string;
  newBalanceInr: number;
  amountInr: number;
};

export const walletAdminService = {
  async creditModelPrize(input: CreditModelWalletInput): Promise<CreditModelWalletResult> {
    const amount = Math.round(input.amountInr * 100) / 100;
    if (!Number.isFinite(amount) || amount <= 0 || amount > 500_000) {
      throw new Error("amountInr must be between 0.01 and 500000");
    }
    const reason = input.reason.trim();
    if (reason.length < 3) throw new Error("reason is required (at least 3 characters)");

    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase.rpc("admin_credit_wallet_prize", {
      p_user_id: input.userId,
      p_amount_inr: amount,
      p_reason: reason,
      p_admin_id: input.adminId,
      p_admin_email: input.adminEmail,
      p_female_profile_id: input.femaleProfileId,
    });

    if (error) {
      const msg = pgErrorText(error);
      if (msg.toLowerCase().includes("admin_credit_wallet_prize") || msg.includes("PGRST202")) {
        throw new Error(RPC_SETUP);
      }
      throw new Error(msg);
    }

    const row = data as Record<string, unknown> | null;
    if (!row || typeof row !== "object") {
      throw new Error("Wallet credit returned no data");
    }

    return {
      transactionId: String(row.transactionId ?? ""),
      walletId: String(row.walletId ?? ""),
      newBalanceInr: Number(row.newBalanceInr ?? 0),
      amountInr: Number(row.amountInr ?? amount),
    };
  },
};