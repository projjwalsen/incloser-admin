import type { CmsNoticeBoardItem, CmsNoticeDisplayStyle } from "@incloser/shared-types";
import { adminGet, getAdminApiBaseUrl } from "@/lib/api-client";

function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("admin_token") ?? localStorage.getItem("adminToken") ?? localStorage.getItem("token");
}

async function requestWithForm<T>(path: string, method: "POST" | "PATCH", body: FormData): Promise<T> {
  const token = getAuthToken();
  const response = await fetch(`${getAdminApiBaseUrl()}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body,
  });
  const json = (await response.json()) as { message?: string; data?: T };
  if (!response.ok || !json.data) {
    throw new Error(json.message ?? "Notice board API request failed");
  }
  return json.data;
}

async function requestDelete(path: string): Promise<void> {
  const token = getAuthToken();
  const response = await fetch(`${getAdminApiBaseUrl()}${path}`, {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  const json = (await response.json()) as { message?: string };
  if (!response.ok) {
    throw new Error(json.message ?? "Notice delete failed");
  }
}

export type NoticeBoardWriteInput = {
  image?: File;
  title: string;
  subtitle?: string | null;
  accent: string;
  actionKey?: string | null;
  iconKey: string;
  detailBody?: string | null;
  cardCtaLabel: string;
  detailCtaLabel?: string | null;
  detailCtaUrl?: string | null;
  displayStyle: CmsNoticeDisplayStyle;
  sortOrder: number;
  isActive: boolean;
};

function appendNoticeFields(form: FormData, input: NoticeBoardWriteInput) {
  if (input.image) form.set("image", input.image);
  form.set("title", input.title);
  if (input.subtitle) form.set("subtitle", input.subtitle);
  form.set("accent", input.accent);
  if (input.actionKey) form.set("actionKey", input.actionKey);
  form.set("iconKey", input.iconKey);
  if (input.detailBody) form.set("detailBody", input.detailBody);
  form.set("cardCtaLabel", input.cardCtaLabel);
  if (input.detailCtaLabel) form.set("detailCtaLabel", input.detailCtaLabel);
  if (input.detailCtaUrl) form.set("detailCtaUrl", input.detailCtaUrl);
  form.set("displayStyle", input.displayStyle);
  form.set("sortOrder", String(input.sortOrder));
  form.set("isActive", String(input.isActive));
}

export function fetchNoticeBoardItems() {
  return adminGet<CmsNoticeBoardItem[]>("/cms/notice-board");
}

export function createNoticeBoardItem(input: NoticeBoardWriteInput) {
  const form = new FormData();
  appendNoticeFields(form, input);
  return requestWithForm<CmsNoticeBoardItem>("/cms/notice-board", "POST", form);
}

export function updateNoticeBoardItem(id: string, input: Partial<NoticeBoardWriteInput>) {
  const form = new FormData();
  if (input.image) form.set("image", input.image);
  if (input.title !== undefined) form.set("title", input.title);
  if (input.subtitle !== undefined) form.set("subtitle", input.subtitle ?? "");
  if (input.accent !== undefined) form.set("accent", input.accent);
  if (input.actionKey !== undefined) form.set("actionKey", input.actionKey ?? "");
  if (input.iconKey !== undefined) form.set("iconKey", input.iconKey);
  if (input.detailBody !== undefined) form.set("detailBody", input.detailBody ?? "");
  if (input.cardCtaLabel !== undefined) form.set("cardCtaLabel", input.cardCtaLabel);
  if (input.detailCtaLabel !== undefined) form.set("detailCtaLabel", input.detailCtaLabel ?? "");
  if (input.detailCtaUrl !== undefined) form.set("detailCtaUrl", input.detailCtaUrl ?? "");
  if (input.displayStyle !== undefined) form.set("displayStyle", input.displayStyle);
  if (input.sortOrder !== undefined) form.set("sortOrder", String(input.sortOrder));
  if (input.isActive !== undefined) form.set("isActive", String(input.isActive));
  return requestWithForm<CmsNoticeBoardItem>(`/cms/notice-board/${id}`, "PATCH", form);
}

export function deleteNoticeBoardItem(id: string) {
  return requestDelete(`/cms/notice-board/${id}`);
}