"use client";
import { useState } from "react";

export type AccessRow = {
  user_id: string;
  email: string;
  note: string | null;
  state: "pending" | "approved" | "denied" | "expired";
  created_at: string;
  expires_at: string;
};

export default function AccessAdmin({ rows }: { rows: AccessRow[] }) {
  const [busy, setBusy] = useState("");
  async function act(userId: string, action: "approve" | "deny") {
    setBusy(userId);
    const res = await fetch("/api/access/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, action }),
    });
    if (!res.ok) alert((await res.json()).message ?? "Could not do that");
    location.reload();
  }
  const label = { pending: "Waiting", approved: "Approved", denied: "Denied", expired: "Expired" } as const;

  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.user_id} className="card space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-medium break-all">{r.email}</div>
              {r.note && <div className="muted">{r.note}</div>}
              <div className="muted">
                Asked {new Date(r.created_at).toLocaleString()}
                {r.state === "pending" && <> · expires {new Date(r.expires_at).toLocaleString()}</>}
              </div>
            </div>
            <span className="label-tag !text-xs">{label[r.state]}</span>
          </div>
          <div className="flex gap-2">
            {(r.state === "pending" || r.state === "denied") && (
              <button className="btn-save" disabled={busy === r.user_id} onClick={() => act(r.user_id, "approve")}>
                Approve
              </button>
            )}
            {(r.state === "pending" || r.state === "approved") && (
              <button className="btn-outline" disabled={busy === r.user_id} onClick={() => act(r.user_id, "deny")}>
                {r.state === "approved" ? "Remove access" : "Deny"}
              </button>
            )}
            {r.state === "expired" && <p className="muted">Expired. They need to ask again.</p>}
          </div>
        </li>
      ))}
      {rows.length === 0 && <li className="muted">No requests yet.</li>}
    </ul>
  );
}
