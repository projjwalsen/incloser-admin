import type {
  AdminWalletTopupPackage,
  FinanceRevenuePayload,
  FinanceWalletRow,
} from "@incloser/shared-types";
import { adminDelete, adminGet, adminPatch, adminPost } from "./api-client";

export function fetchFinanceWallets() {
  return adminGet<FinanceWalletRow[]>("/finance/wallets");
}

export function fetchFinanceRevenue() {
  return adminGet<FinanceRevenuePayload>("/finance/revenue");
}

export function fetchTopupPackages() {
  return adminGet<AdminWalletTopupPackage[]>("/finance/topup-packages");
}

export type TopupPackageInput = {
  title: string;
  amountInr: number;
  bonusInr: number;
  sortOrder: number;
  isActive: boolean;
};

export function createTopupPackage(body: TopupPackageInput) {
  return adminPost<AdminWalletTopupPackage>("/finance/topup-packages", body);
}

export function updateTopupPackage(id: string, body: Partial<TopupPackageInput>) {
  return adminPatch<AdminWalletTopupPackage>(`/finance/topup-packages/${id}`, body);
}

export function deleteTopupPackage(id: string) {
  return adminDelete<{ id: string }>(`/finance/topup-packages/${id}`);
}
