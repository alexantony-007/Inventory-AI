"use client";
import Link from "next/link";
import { useState } from "react";

export type HouseSummary = { id: string; name: string; is_business: boolean; role: "owner" | "member" };

export default function HouseList({
  households,
  activeId,
  canCreate,
}: {
  households: HouseSummary[];
  activeId: string;
  canCreate: boolean;
}) {
  const [busy, setBusy] = useState(false);

  async function pick(id: string) {
    if (id === activeId || busy) return;
    setBusy(true);
    const res = await fetch("/api/household/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ householdId: id }),
    });
    if (!res.ok) {
      setBusy(false);
      return alert("Could not switch");
    }
    location.href = "/";
  }

  return (
    <div className="space-y-2">
      {households.map((h) => (
        <button
          key={h.id}
          onClick={() => pick(h.id)}
          disabled={busy}
          className="card flex min-h-16 w-full items-center justify-between text-left transition-colors active:bg-ink/5"
        >
          <span>
            <span className="block font-medium">{h.name}</span>
            <span className="muted">
              {h.is_business ? "Business" : "Home"}
              {h.role === "member" ? " · member" : ""}
            </span>
          </span>
          {h.id === activeId && (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"
              strokeLinecap="round" strokeLinejoin="round" className="text-pine" aria-label="Current house">
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            </svg>
          )}
        </button>
      ))}
      {canCreate && (
        <Link href="/setup?new=1" className="btn-outline">
          Add another house or business
        </Link>
      )}
    </div>
  );
}
