// Turns a clothing photo into a small transparent cut-out, on the phone.
// Ported from the Family Closet project: background removal, hanger removal and touch-up support.
import { segmentFile } from "./bgremove";

const WORK = 900; // longest edge of the working copy
const MAX_BYTES = 70_000; // each saved cut-out is kept under about 70 KB

const toBlob = (c: HTMLCanvasElement, type: string, q?: number) =>
  new Promise<Blob | null>((resolve) => c.toBlob(resolve, type, q));

async function scaled(file: Blob, max: number, type = "image/jpeg", q = 0.92) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * s));
  c.height = Math.max(1, Math.round(bmp.height * s));
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return { blob: (await toBlob(c, type, q))!, w: c.width, h: c.height };
}

// Removes thin structures (hanger hooks and wires) from a mask. Opens the shape on a small copy,
// grows it back a little and keeps only what was already in the mask, so the garment's edges stay as they were.
export function removeThin(alpha: Uint8ClampedArray, w: number, h: number): Uint8ClampedArray {
  const sc = Math.min(1, 300 / Math.max(w, h));
  const sw = Math.max(1, Math.round(w * sc));
  const sh = Math.max(1, Math.round(h * sc));
  const sx = w / sw;
  const sy = h / sh;
  let m = new Uint8Array(sw * sh);
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const xa = Math.floor(x * sx);
      const xb = Math.min(w, Math.max(xa + 1, Math.floor((x + 1) * sx)));
      const ya = Math.floor(y * sy);
      const yb = Math.min(h, Math.max(ya + 1, Math.floor((y + 1) * sy)));
      let on = 0;
      for (let yy = ya; yy < yb && !on; yy++)
        for (let xx = xa; xx < xb; xx++)
          if (alpha[yy * w + xx] > 128) {
            on = 1;
            break;
          }
      m[y * sw + x] = on;
    }
  }
  const pass = (src: Uint8Array, r: number, wantMax: boolean) => {
    const tmp = new Uint8Array(sw * sh);
    const out = new Uint8Array(sw * sh);
    for (let y = 0; y < sh; y++)
      for (let x = 0; x < sw; x++) {
        let v = wantMax ? 0 : 1;
        for (let k = -r; k <= r; k++) {
          const xx = x + k;
          const s = xx < 0 || xx >= sw ? 0 : src[y * sw + xx];
          if (wantMax ? s : !s) {
            v = wantMax ? 1 : 0;
            break;
          }
        }
        tmp[y * sw + x] = v;
      }
    for (let y = 0; y < sh; y++)
      for (let x = 0; x < sw; x++) {
        let v = wantMax ? 0 : 1;
        for (let k = -r; k <= r; k++) {
          const yy = y + k;
          const s = yy < 0 || yy >= sh ? 0 : tmp[yy * sw + x];
          if (wantMax ? s : !s) {
            v = wantMax ? 1 : 0;
            break;
          }
        }
        out[y * sw + x] = v;
      }
    return out;
  };
  const r = Math.max(2, Math.round(0.016 * Math.max(sw, sh)));
  m = pass(pass(m, r, false), r + 2, true); // erode, then dilate a little extra
  const out = new Uint8ClampedArray(alpha.length);
  for (let y = 0; y < h; y++) {
    const row = Math.min(sh - 1, Math.floor(y / sy)) * sw;
    for (let x = 0; x < w; x++) {
      if (m[row + Math.min(sw - 1, Math.floor(x / sx))]) out[y * w + x] = alpha[y * w + x];
    }
  }
  return out;
}

export type Cutout = {
  blob: Blob; // the small transparent picture that gets saved
  cleaned: boolean; // false when the background could not be removed automatically
  src: Blob; // the working photo, so the editor can restore removed parts
  alpha: Uint8ClampedArray;
  w: number;
  h: number;
};

export async function cutoutFile(file: File, removeHanger = true): Promise<Cutout> {
  const work = await scaled(file, WORK);
  const { w, h } = work;
  let alpha: Uint8ClampedArray = new Uint8ClampedArray(w * h).fill(255);
  let cleaned = false;
  try {
    const seg = await segmentFile(work.blob, WORK);
    if (seg.W === w && seg.H === h) {
      alpha = seg.alpha;
      if (removeHanger) alpha = removeThin(alpha, w, h);
      cleaned = true;
    }
  } catch (e) {
    console.warn("Background removal failed", e);
  }
  const blob = await exportCutout(work.blob, alpha, w, h);
  return { blob, cleaned, src: work.blob, alpha, w, h };
}

// Applies a mask to the working photo, crops tight to what is left, and shrinks it under the size limit.
export async function exportCutout(srcBlob: Blob, alpha: Uint8ClampedArray, w: number, h: number): Promise<Blob> {
  const bmp = await createImageBitmap(srcBlob);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const img = ctx.getImageData(0, 0, w, h);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const a = alpha[y * w + x];
      img.data[(y * w + x) * 4 + 3] = a;
      if (a > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  ctx.putImageData(img, 0, 0);

  let crop = c;
  if (x1 > x0 && y1 > y0) {
    const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.03);
    x0 = Math.max(0, x0 - pad);
    y0 = Math.max(0, y0 - pad);
    x1 = Math.min(w - 1, x1 + pad);
    y1 = Math.min(h - 1, y1 + pad);
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
    crop = document.createElement("canvas");
    crop.width = cw;
    crop.height = ch;
    crop.getContext("2d")!.drawImage(c, x0, y0, cw, ch, 0, 0, cw, ch);
  }

  // Try smaller sizes and lower quality until it is under the limit. WebP keeps transparency and is small.
  // Where the phone cannot make WebP it gives a PNG, which ignores the quality setting, so only the size changes.
  const longest = Math.max(crop.width, crop.height);
  let smallest: Blob | null = null;
  for (const m of [900, 760, 640, 520, 420]) {
    const s = Math.min(1, m / longest);
    const t = document.createElement("canvas");
    t.width = Math.max(1, Math.round(crop.width * s));
    t.height = Math.max(1, Math.round(crop.height * s));
    t.getContext("2d")!.drawImage(crop, 0, 0, t.width, t.height);
    for (const q of [0.8, 0.65, 0.5, 0.38]) {
      const b = await toBlob(t, "image/webp", q);
      if (!b) continue;
      if (!smallest || b.size < smallest.size) smallest = b;
      if (b.size <= (b.type === "image/webp" ? MAX_BYTES : 160_000)) return b;
      if (b.type !== "image/webp") break;
    }
  }
  return smallest!;
}

// A small flat copy for Claude to look at (transparent parts become a plain light background).
export async function flattenForAi(blob: Blob, max = 640): Promise<string> {
  const bmp = await createImageBitmap(blob);
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * s));
  c.height = Math.max(1, Math.round(bmp.height * s));
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#f4f5f2";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c.toDataURL("image/jpeg", 0.75);
}
