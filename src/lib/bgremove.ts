// Removes the background from a photo on the phone itself.
// Uses the small U2-Net model (public/models/u2netp.onnx) and ONNX Runtime (public/ort).
// Nothing is uploaded. The files download once and are then kept by the browser.

let ortPromise: Promise<any> | null = null;
let sessionPromise: Promise<any> | null = null;

function loadOrt(): Promise<any> {
  const w = window as any;
  if (w.ort) return Promise.resolve(w.ort);
  if (!ortPromise) {
    ortPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "/ort/ort.wasm.min.js";
      s.onload = () => resolve(w.ort);
      s.onerror = () => {
        ortPromise = null;
        reject(new Error("Could not load the photo cleaner"));
      };
      document.head.appendChild(s);
    });
  }
  return ortPromise;
}

function getSession(): Promise<any> {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const ort = await loadOrt();
      ort.env.wasm.wasmPaths = "/ort/";
      ort.env.wasm.numThreads = 1;
      return ort.InferenceSession.create("/models/u2netp.onnx", { executionProviders: ["wasm"] });
    })().catch((e) => {
      sessionPromise = null;
      throw e;
    });
  }
  return sessionPromise;
}

const PAPER = [244, 245, 242]; // the app's background colour

// Finds the item in a photo. Returns the photo (at working size) and a mask: 255 is the item, 0 is background.
export async function segmentFile(file: File | Blob, max = 1200) {
  const ort = await loadOrt();
  const session = await getSession();

  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const W = Math.max(1, Math.round(bitmap.width * scale));
  const H = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0, W, H);
  bitmap.close();

  // The model looks at a 320 by 320 copy
  const S = 320;
  const small = document.createElement("canvas");
  small.width = S;
  small.height = S;
  const sctx = small.getContext("2d", { willReadFrequently: true })!;
  sctx.imageSmoothingQuality = "high";
  sctx.drawImage(canvas, 0, 0, S, S);
  const sd = sctx.getImageData(0, 0, S, S).data;

  let mx = 1;
  for (let i = 0; i < sd.length; i += 4) mx = Math.max(mx, sd[i], sd[i + 1], sd[i + 2]);
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  const input = new Float32Array(3 * S * S);
  for (let i = 0, p = 0; i < S * S; i++, p += 4) {
    for (let c = 0; c < 3; c++) input[c * S * S + i] = (sd[p + c] / mx - mean[c]) / std[c];
  }

  const out = await session.run({
    [session.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, S, S]),
  });
  const pred = out[session.outputNames[0]].data as Float32Array;

  let mn = Infinity;
  let mp = -Infinity;
  for (let i = 0; i < pred.length; i++) {
    if (pred[i] < mn) mn = pred[i];
    if (pred[i] > mp) mp = pred[i];
  }
  const range = mp - mn || 1;

  const maskSmall = document.createElement("canvas");
  maskSmall.width = S;
  maskSmall.height = S;
  const mctx = maskSmall.getContext("2d")!;
  const mimg = mctx.createImageData(S, S);
  let coverage = 0;
  for (let i = 0; i < S * S; i++) {
    const m = (pred[i] - mn) / range;
    const a = Math.max(0, Math.min(1, (m - 0.25) / 0.5));
    coverage += a;
    const v = Math.round(a * 255);
    mimg.data[i * 4] = v;
    mimg.data[i * 4 + 1] = v;
    mimg.data[i * 4 + 2] = v;
    mimg.data[i * 4 + 3] = 255;
  }
  coverage /= S * S;
  // If almost nothing, or almost everything, was found, the cut would look wrong.
  if (coverage < 0.03 || coverage > 0.97) throw new Error("No clear item found");
  mctx.putImageData(mimg, 0, 0);

  const maskBig = document.createElement("canvas");
  maskBig.width = W;
  maskBig.height = H;
  const bctx = maskBig.getContext("2d", { willReadFrequently: true })!;
  bctx.imageSmoothingQuality = "high";
  bctx.drawImage(maskSmall, 0, 0, W, H);
  const md = bctx.getImageData(0, 0, W, H).data;

  const alpha = new Uint8ClampedArray(W * H);
  for (let i = 0; i < W * H; i++) alpha[i] = md[i * 4];
  return { W, H, canvas, ctx, alpha };
}

// Replaces the background with the app's paper colour and returns a small JPEG.
export async function removeBackground(file: File, max = 1200, quality = 0.7): Promise<File> {
  const { W, H, canvas, ctx, alpha } = await segmentFile(file, max);
  const fg = ctx.getImageData(0, 0, W, H);
  const d = fg.data;
  for (let i = 0; i < W * H; i++) {
    const a = alpha[i] / 255;
    d[i * 4] = d[i * 4] * a + PAPER[0] * (1 - a);
    d[i * 4 + 1] = d[i * 4 + 1] * a + PAPER[1] * (1 - a);
    d[i * 4 + 2] = d[i * 4 + 2] * a + PAPER[2] * (1 - a);
    d[i * 4 + 3] = 255;
  }
  ctx.putImageData(fg, 0, 0);

  const blob: Blob = await new Promise((resolve) => canvas.toBlob((b) => resolve(b!), "image/jpeg", quality));
  return new File([blob], "item.jpg", { type: "image/jpeg" });
}
