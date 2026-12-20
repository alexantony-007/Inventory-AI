"use client";
import { useEffect, useState } from "react";
import { signedUrls } from "@/lib/storage";

export default function PhotoGrid({ paths }: { paths: string[] }) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<string | null>(null);
  const key = paths.join(",");

  useEffect(() => {
    signedUrls(paths).then(setUrls);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <>
      <div className="grid grid-cols-3 gap-2">
        {paths.map(
          (p) =>
            urls[p] && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={p}
                src={urls[p]}
                alt="Tap to enlarge"
                onClick={() => setOpen(urls[p])}
                className="aspect-square cursor-pointer rounded-lg object-cover"
              />
            )
        )}
      </div>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-2"
          onClick={() => setOpen(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={open} alt="" className="max-h-full max-w-full object-contain" />
        </div>
      )}
    </>
  );
}
