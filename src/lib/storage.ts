import { supabaseBrowser } from "./supabase/client";

// Photo sizes. Claude gets a sharper copy so it can read small stamped sizes.
// The copy kept in storage is smaller, which saves space on the free plan.
export const AI_COPY = { max: 1600, quality: 0.85 };
export const TOOL_AI_COPY = { max: 1500, quality: 0.8 };
export const STORED_PHOTO = { max: 1200, quality: 0.7 };
export const STORED_BILL = { max: 1800, quality: 0.8 };

export async function uploadPhoto(householdId: string, file: File) {
  const supabase = supabaseBrowser();
  const path = `${householdId}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from("photos").upload(path, file, {
    contentType: "image/jpeg",
    cacheControl: "31536000",
  });
  if (error) throw error;
  return path;
}

export async function signedUrls(paths: string[]) {
  const map: Record<string, string> = {};
  if (!paths.length) return map;
  const supabase = supabaseBrowser();
  const { data } = await supabase.storage.from("photos").createSignedUrls(paths, 3600);
  data?.forEach((d) => {
    if (d.path && d.signedUrl) map[d.path] = d.signedUrl;
  });
  return map;
}

// Resizes and re-encodes a phone photo as JPEG. This also removes hidden
// photo data such as the location it was taken at.
export async function shrinkImage(
  file: File,
  opts: { max: number; quality: number } = STORED_PHOTO
): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, opts.max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob: Blob = await new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b!), "image/jpeg", opts.quality)
  );
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.readAsDataURL(file);
  });
}
