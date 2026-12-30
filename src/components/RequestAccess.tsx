"use client";
import { useState } from "react";

export default function RequestAccess({ state, expiresAt }: { state: string; expiresAt: string | null }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function send() {
    setBusy(true);
    setMsg("");
    const res = await fetch("/api/access/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note }),
    });
    const d = await res.json();
    setBusy(false);
    if (!res.ok) return setMsg(d.error ?? "Something went wrong");
    if (d.state === "ok") return (location.href = "/");
    location.reload();
  }

  const canRequest = state === "none" || state === "expired";
  return (
    <div className="space-y-3">
      {state === "pending" && (
        <p>
          Your request was sent to the admin.
          {expiresAt && <> It stays open until {new Date(expiresAt).toLocaleString()}. If it is not approved by then, it expires and you can ask again.</>}
        </p>
      )}
      {state === "expired" && <p>Your last request expired because it was not approved within 24 hours. You can ask again.</p>}
      {state === "denied" && <p>Your request was not approved.</p>}
      {state === "setup" && (
        <p>
          This site is not fully set up yet. The admin needs to run <code>supabase/migrations/002_access_and_keys.sql</code> in Supabase.
        </p>
      )}
      {state === "none" && <p>This site is private. Ask the admin for access. They will get an email.</p>}
      {canRequest && (
        <>
          <textarea
            className="input"
            rows={3}
            placeholder="Who are you? (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <button className="btn-primary" disabled={busy} onClick={send}>
            {state === "expired" ? "Ask again" : "Request access"}
          </button>
        </>
      )}
      {state === "pending" && (
        <button className="btn-outline" onClick={() => location.reload()}>
          Check again
        </button>
      )}
      {msg && <p className="text-sm text-red-700 dark:text-red-400">{msg}</p>}
    </div>
  );
}
