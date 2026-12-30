/** Bucket for CMS thumbnails and notice-board images. */
export const CMS_MEDIA_BUCKET = "cms-media";

import { getSupabaseAdminClient } from "./supabase.js";
import { getEnv } from "../config/env.js";

type UploadInput = {
  bytes: Buffer;
  contentType: string;
  objectKey: string;
};

function normalizeImageContentType(contentType: string, objectKey: string): string {
  const lowered = contentType.trim().toLowerCase();
  if (lowered.startsWith("image/")) {
    return lowered === "image/jpg" ? "image/jpeg" : lowered;
  }
  const ext = objectKey.includes(".") ? objectKey.split(".").pop()?.toLowerCase() : "";
  const byExt: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
    heic: "image/heic",
    heif: "image/heif",
  };
  return byExt[ext ?? ""] ?? "image/jpeg";
}

function uploadFailureMessage(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes("bucket") && lower.includes("not found")) {
    return (
      "CMS media upload failed: storage bucket `cms-media` is missing. " +
      "Run supabase/cms_media_storage.sql in the Supabase SQL editor, then retry."
    );
  }
  if (lower.includes("row-level security") || lower.includes("policy")) {
    return (
      `CMS media upload failed: ${raw}. ` +
      "Set SUPABASE_SERVICE_ROLE_KEY in admin-backend (not only the anon key) for CMS uploads."
    );
  }
  if (lower.includes("mime") || lower.includes("invalid")) {
    return (
      `CMS media upload failed: ${raw}. ` +
      "Use PNG, JPEG, or WebP under 10 MB, or save without a banner image."
    );
  }
  return `CMS media upload failed: ${raw}`;
}

export async function uploadCmsMedia(input: UploadInput): Promise<{ storagePath: string; publicUrl: string }> {
  const env = getEnv();
  if (env.supabaseUsesAnonKey) {
    console.warn(
      "[cmsMedia] Upload with anon key may fail without storage policies; prefer SUPABASE_SERVICE_ROLE_KEY.",
    );
  }

  const supabase = getSupabaseAdminClient();
  const storagePath = input.objectKey;
  const contentType = normalizeImageContentType(input.contentType, storagePath);

  const { error: uploadError } = await supabase.storage.from(CMS_MEDIA_BUCKET).upload(storagePath, input.bytes, {
    contentType,
    upsert: true,
  });
  if (uploadError) throw new Error(uploadFailureMessage(uploadError.message));
  const { data } = supabase.storage.from(CMS_MEDIA_BUCKET).getPublicUrl(storagePath);
  return { storagePath, publicUrl: data.publicUrl };
}

export async function deleteCmsMedia(storagePath: string): Promise<void> {
  const supabase = getSupabaseAdminClient();
  const { error } = await supabase.storage.from(CMS_MEDIA_BUCKET).remove([storagePath]);
  if (error) throw new Error(`CMS media delete failed: ${error.message}`);
}