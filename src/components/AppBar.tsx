"use client";
import { useState } from "react";
import { usePathname } from "next/navigation";
import HouseList, { type HouseSummary } from "./HouseList";

const HIDDEN = ["/login", "/setup", "/offline"];

export default function AppBar({
  households,
  activeId,
  canCreate,
}: {
  households: HouseSummary[];
  activeId: string;
  canCreate: boolean;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  if (HIDDEN.some((p) => path.startsWith(p))) return null;

  const active = households.find((h) => h.id === activeId);
  const switchable = households.length > 1 || canCreate;

  const label = (
    <>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
      </svg>
      <span className="truncate font-semibold">{active?.name ?? "Home Inventory"}</span>
      {active?.is_business && <span className="label-tag !text-xs">Business</span>}
      {switchable && (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-ink/50" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      )}
    </>
  );

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-line bg-surface/90 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-14 max-w-xl items-center px-4">
          {switchable ? (
            <button
              onClick={() => setOpen(true)}
              aria-haspopup="dialog"
              className="-ml-2 flex min-h-12 max-w-full items-center gap-2 rounded-xl px-2 active:bg-ink/5"
            >
              {label}
            </button>
          ) : (
            <div className="flex min-h-12 max-w-full items-center gap-2">{label}</div>
          )}
        </div>
      </header>

      {open && (
        <>
          <div className="fixed inset-0 z-40 bg-black/40" onClick={() => setOpen(false)} aria-hidden="true" />
          <div
            role="dialog"
            aria-label="Your houses"
            className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-xl space-y-3 rounded-t-3xl bg-paper p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl"
          >
            <div className="mx-auto h-1.5 w-10 rounded-full bg-ink/20" aria-hidden="true" />
            <div className="flex items-center justify-between">
              <h2>Your houses</h2>
              <button onClick={() => setOpen(false)} className="min-h-11 px-2 text-sm font-medium">
                Close
              </button>
            </div>
            <HouseList households={households} activeId={activeId} canCreate={canCreate} />
          </div>
        </>
      )}
    </>
  );
}
