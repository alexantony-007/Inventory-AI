"use client";
import { useEffect, useRef, useState } from "react";
import { removeThin } from "@/lib/cutout";

const BG = [47, 48, 56]; // matches the dark preview backdrop

const chip = (on: boolean) =>
  `min-h-11 rounded-full border px-4 text-sm font-medium transition-transform active:scale-95 disabled:opacity-40 ${
    on ? "border-tape bg-tape text-[#1C2530]" : "border-white/30 text-white"
  }`;

// Full-screen touch-up: Restore paints removed parts back, Erase removes leftovers.
export default function CutoutEditor(props: {
  src: Blob;
  alpha: Uint8ClampedArray;
  w: number;
  h: number;
  busy: boolean;
  onCancel: () => void;
  onDone: (alpha: Uint8ClampedArray) => void;
}) {
  const { src, alpha, w, h } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(1);
  const st = useRef<any>({ a: null, p: null, initial: null, undo: [], last: null, hover: null, raf: 0, drawing: false });
  const [mode, setMode] = useState<"restore" | "erase" | "move">("restore");
  const [size, setSize] = useState(24);
  const [zoom, setZoom] = useState(1);
  const [ghost, setGhost] = useState(true);
  const [ready, setReady] = useState(false);
  const [undoCount, setUndoCount] = useState(0);
  const live = useRef<any>({});
  live.current = { mode, size, ghost };

  useEffect(() => {
    const el = stageRef.current!;
    const measure = () => setFit(Math.min(el.clientWidth / w, el.clientHeight / h) || 1);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [w, h]);

  function render() {
    const s = st.current;
    const c = canvasRef.current;
    if (!c || !s.p) return;
    const ctx = c.getContext("2d")!;
    const img = ctx.createImageData(w, h);
    const o = img.data, p = s.p, a = s.a;
    const gh = live.current.ghost ? 0.3 : 0;
    for (let i = 0, j = 0; i < a.length; i++, j += 4) {
      const al = a[i] / 255;
      const t = al + (1 - al) * gh;
      o[j] = BG[0] + (p[j] - BG[0]) * t;
      o[j + 1] = BG[1] + (p[j + 1] - BG[1]) * t;
      o[j + 2] = BG[2] + (p[j + 2] - BG[2]) * t;
      o[j + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    if (s.hover) {
      const lw = Math.max(1, w / 450);
      ctx.beginPath();
      ctx.arc(s.hover.x, s.hover.y, s.hover.r, 0, Math.PI * 2);
      ctx.lineWidth = lw * 2.5;
      ctx.strokeStyle = "#fff";
      ctx.stroke();
      ctx.lineWidth = lw;
      ctx.strokeStyle = "#16203B";
      ctx.stroke();
    }
  }
  const schedule = () => {
    const s = st.current;
    if (!s.raf)
      s.raf = requestAnimationFrame(() => {
        s.raf = 0;
        render();
      });
  };

  useEffect(() => {
    let dead = false;
    (async () => {
      const bmp = await createImageBitmap(src);
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(bmp, 0, 0, w, h);
      if (dead) return;
      const s = st.current;
      s.p = ctx.getImageData(0, 0, w, h).data;
      s.a = new Uint8ClampedArray(alpha);
      s.initial = new Uint8ClampedArray(alpha);
      setReady(true);
    })();
    return () => {
      dead = true;
      cancelAnimationFrame(st.current.raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (ready) schedule();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, ghost]);

  function pos(e: React.PointerEvent) {
    const r = canvasRef.current!.getBoundingClientRect();
    const k = w / r.width;
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k, k };
  }
  function stamp(cx: number, cy: number, rad: number) {
    const a = st.current.a;
    const restore = live.current.mode === "restore";
    const xa = Math.max(0, Math.floor(cx - rad - 1)), xb = Math.min(w - 1, Math.ceil(cx + rad + 1));
    const ya = Math.max(0, Math.floor(cy - rad - 1)), yb = Math.min(h - 1, Math.ceil(cy + rad + 1));
    for (let y = ya; y <= yb; y++)
      for (let x = xa; x <= xb; x++) {
        const cov = Math.min(1, Math.max(0, rad - Math.hypot(x - cx, y - cy) + 0.5));
        if (!cov) continue;
        const i = y * w + x;
        if (restore) {
          const v = cov * 255;
          if (v > a[i]) a[i] = v;
        } else a[i] = a[i] * (1 - cov);
      }
  }
  const pushUndo = () => {
    const s = st.current;
    s.undo.push(new Uint8ClampedArray(s.a));
    if (s.undo.length > 15) s.undo.shift();
    setUndoCount(s.undo.length);
  };

  function down(e: React.PointerEvent) {
    if (!ready || live.current.mode === "move") return;
    canvasRef.current!.setPointerCapture(e.pointerId);
    const s = st.current, q = pos(e), rad = (live.current.size / 2) * q.k;
    pushUndo();
    s.drawing = true;
    s.last = q;
    s.hover = { x: q.x, y: q.y, r: rad };
    stamp(q.x, q.y, rad);
    schedule();
  }
  function move(e: React.PointerEvent) {
    if (!ready || live.current.mode === "move") return;
    const s = st.current, q = pos(e), rad = (live.current.size / 2) * q.k;
    s.hover = { x: q.x, y: q.y, r: rad };
    if (s.drawing) {
      const dx = q.x - s.last.x, dy = q.y - s.last.y;
      const n = Math.ceil(Math.hypot(dx, dy) / Math.max(1, rad / 3));
      for (let k = 1; k <= n; k++) stamp(s.last.x + (dx * k) / n, s.last.y + (dy * k) / n, rad);
      s.last = q;
    }
    schedule();
  }
  function up() {
    const s = st.current;
    s.drawing = false;
    s.last = null;
  }
  function leave() {
    st.current.hover = null;
    schedule();
  }
  function undo() {
    const s = st.current;
    if (!s.undo.length) return;
    s.a = s.undo.pop();
    setUndoCount(s.undo.length);
    schedule();
  }
  function reset() {
    const s = st.current;
    pushUndo();
    s.a = new Uint8ClampedArray(s.initial);
    schedule();
  }
  function hanger() {
    const s = st.current;
    pushUndo();
    s.a = removeThin(s.a, w, h);
    schedule();
  }

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-[#2F3038] text-white" role="dialog" aria-label="Touch up photo">
      <div className="px-4 pb-1 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <strong>Touch up</strong>
        <p className="text-sm text-white/70">
          {mode === "restore"
            ? "Paint over parts that were cut off."
            : mode === "erase"
            ? "Paint over anything that should go."
            : "Drag to move around the photo."}
        </p>
      </div>
      <div ref={stageRef} className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-2">
        <canvas
          ref={canvasRef}
          width={w}
          height={h}
          style={{ width: w * fit * zoom, height: h * fit * zoom, touchAction: mode === "move" ? "auto" : "none", flexShrink: 0 }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onPointerLeave={leave}
        />
        {!ready && <p className="text-white/70">Loading photo...</p>}
      </div>
      <div className="space-y-2 bg-[#1f2027] p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ["restore", "Restore"],
              ["erase", "Erase"],
              ["move", "Move"],
            ] as const
          ).map(([k, label]) => (
            <button key={k} className={chip(mode === k)} onClick={() => setMode(k)}>
              {label}
            </button>
          ))}
          <span className="mx-1 h-6 w-px bg-white/20" />
          {[1, 2, 3].map((z) => (
            <button key={z} className={chip(zoom === z)} onClick={() => setZoom(z)}>
              {z}×
            </button>
          ))}
        </div>
        <label className="block text-sm">
          Brush size {size}
          <input type="range" min={5} max={50} step={1} value={size} onChange={(e) => setSize(+e.target.value)} />
        </label>
        <div className="flex flex-wrap gap-2">
          <button className={chip(false)} onClick={undo} disabled={!undoCount}>
            Undo
          </button>
          <button className={chip(false)} onClick={hanger}>
            Remove hanger
          </button>
          <button className={chip(false)} onClick={reset}>
            Start over
          </button>
          <button className={chip(ghost)} onClick={() => setGhost(!ghost)}>
            Show removed area
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-save" disabled={!ready || props.busy} onClick={() => props.onDone(st.current.a)}>
            {props.busy ? "Saving..." : "Done"}
          </button>
          <button className="btn-outline" disabled={props.busy} onClick={props.onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
