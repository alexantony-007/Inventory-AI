import { supabaseBrowser } from "./supabase/client";

// Photo sizes. Claude gets a sharper copy so it can read small stamped sizes.
// The copy kept in storage is smaller, which saves space on the free plan.
export const AI_COPY = { max: 1600, quality: 0.85 };
// Several photos go to Claude in one request, so each one is a little smaller.
export const READ_COPY = { max: 1400, quality: 0.8 };
export const TOOL_AI_COPY = { max: 1500, quality: 0.8 };

// Stored photos are squeezed to a size target before they are uploaded.
export const TARGET = {
  item: 50 * 1024, // photos of items and parts
  sticker: 80 * 1024, // stickers must stay readable
  tools: 80 * 1024, // many small tools in one photo
  bill: 100 * 1024, // bills and order screenshots
};

let webpPromise: Promise<boolean> | null = null;
// Safari cannot save WebP from a canvas, so check first and fall back to JPEG.
function supportsWebp() {
  if (!webpPromise) {
    webpPromise = new Promise((resolve) => {
      const c = document.createElement("canvas");
      c.width = c.height = 2;
      c.toBlob((b) => resolve(!!b && b.type === "image/webp"), "image/webp", 0.5);
    });
  }
  return webpPromise;
}

function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b!), type, quality));
}

// Makes the photo as good as possible while staying under maxBytes.
// It lowers the quality step by step, then shrinks the picture, until it fits.
export async function compressToTarget(
  file: File,
  opts: { maxBytes: number; maxSide?: number; minSide?: number; grayscale?: boolean }
): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const type = (await supportsWebp()) ? "image/webp" : "image/jpeg";
  const ext = type === "image/webp" ? "webp" : "jpg";
  const longest = Math.max(bitmap.width, bitmap.height);
  let side = Math.min(opts.maxSide ?? 1200, longest);
  const minSide = Math.min(opts.minSide ?? 480, side);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  let smallest: Blob | null = null;

  for (;;) {
    const scale = side / longest;
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    if (opts.grayscale) {
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        d[i] = d[i + 1] = d[i + 2] = g;
      }
      ctx.putImageData(img, 0, 0);
    }
    for (const q of [0.75, 0.65, 0.55, 0.45, 0.35]) {
      const blob = await encode(canvas, type, q);
      if (!smallest || blob.size < smallest.size) smallest = blob;
      if (blob.size <= opts.maxBytes) {
        bitmap.close();
        return new File([blob], `photo.${ext}`, { type });
      }
    }
    if (side <= minSide) break;
    side = Math.max(minSide, Math.round(side * 0.82));
  }
  bitmap.close();
  return new File([smallest!], `photo.${ext}`, { type });
}

export async function uploadPhoto(householdId: string, file: File) {
  const supabase = supabaseBrowser();
  const ext = file.type === "image/webp" ? "webp" : file.type === "image/png" ? "png" : "jpg";
  const path = `${householdId}/${crypto.randomUUID()}.${ext}`;
  const send = () =>
    supabase.storage.from("photos").upload(path, file, {
      contentType: file.type || "image/jpeg",
      cacheControl: "31536000",
    });
  let { error } = await send();
  // The photo storage folder (called a bucket) is created automatically the first time it is missing
  if (error && /bucket not found/i.test(error.message)) {
    const r = await fetch("/api/storage/ensure", { method: "POST" });
    if (r.ok) ({ error } = await send());
  }
  if (error && /row-level security|not authorized|violates/i.test(error.message))
    throw new Error("Photo storage is not set up yet. Run the storage part of supabase/schema.sql in the Supabase SQL Editor.");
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
  opts: { max: number; quality: number } = { max: 1200, quality: 0.7 }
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

// Photos sent to Claude when building an assembly from many photos
export const BUILD_COPY = { max: 1200, quality: 0.75 };
