"use client";
import { useEffect, useState } from "react";

export type Kind = "" | "object" | "sticker" | "bill" | "order" | "product" | "screenshot" | "other";
export type Pic = {
  id: string;
  file: File;
  kind: Kind;
  cutout?: File;
  stored?: File;
  useCutout: boolean;
  cleaning: boolean;
};

const LABELS: Record<Kind, string> = {
  "": "Not read yet",
  object: "Item",
  sticker: "Sticker",
  bill: "Bill",
  order: "Order page",
  product: "Product page (info only)",
  screenshot: "Screenshot",
  other: "Other",
};

export default function PicThumb({
  pic,
  showKind,
  onKind,
  onRemove,
  onToggleCut,
}: {
  pic: Pic;
  showKind: boolean;
  onKind: () => void;
  onRemove: () => void;
  onToggleCut: () => void;
}) {
  const shown = pic.useCutout && pic.cutout ? pic.cutout : pic.file;
  const [url, setUrl] = useState("");

  useEffect(() => {
    const u = URL.createObjectURL(shown);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [shown]);

  return (
    <div className="space-y-1">
      <div className="relative aspect-square overflow-hidden rounded-xl bg-surface">
        {url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="h-full w-full object-cover" />
        )}
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remove photo"
          className="absolute right-1 top-1 flex h-9 w-9 items-center justify-center rounded-full bg-surface/90 text-lg leading-none shadow"
        >
          ×
        </button>
        {showKind && (
          <button
            type="button"
            onClick={onKind}
            className="absolute bottom-1 left-1 min-h-8 rounded-lg bg-tape px-2 text-xs font-semibold text-[#1C2530] shadow"
          >
            {LABELS[pic.kind]}
          </button>
        )}
      </div>
      {pic.cleaning && <p className="text-xs text-ink/60">Cleaning background...</p>}
      {(pic.useCutout && pic.cutout ? pic.cutout : pic.stored) && !pic.cleaning && (
        <p className="text-xs text-ink/60">
          Will save as {Math.max(1, Math.round((pic.useCutout && pic.cutout ? pic.cutout : pic.stored!).size / 1000))} KB
        </p>
      )}
      {pic.cutout && !pic.cleaning && (
        <button type="button" onClick={onToggleCut} className="min-h-8 text-xs font-medium underline">
          {pic.useCutout ? "Use original photo" : "Use cleaned photo"}
        </button>
      )}
    </div>
  );
}
