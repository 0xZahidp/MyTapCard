import { supabase } from "@/integrations/supabase/client";
import { compressImage } from "@/lib/image";

/** English text for tr(), or null when the file can be used */
export function getPhotoError(file: File) {
  if (!file.type.startsWith("image/")) return "Please choose an image";
  if (file.size > 10 * 1024 * 1024) return "Image is too large (max 10MB)";
  return null;
}

/** Uploads a cropped photo, puts it on the card and returns its address. */
export async function saveAvatar(userId: string, cardId: string, cropped: Blob) {
  const blob = await compressImage(cropped, { maxSize: 512, quality: 0.85, mime: "image/webp" });
  const path = `${userId}/avatar-${Date.now()}.webp`;
  const { error: uploadError } = await supabase.storage.from("avatars").upload(path, blob, {
    contentType: "image/webp",
    upsert: true,
    cacheControl: "3600",
  });
  if (uploadError) throw uploadError;
  const url = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
  const { error } = await supabase.from("profiles").update({ avatar_url: url }).eq("id", cardId);
  if (error) throw error;
  return url;
}
