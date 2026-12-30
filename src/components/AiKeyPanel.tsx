"use client";
import { useEffect, useState } from "react";

type Status = { source: "own" | "server" | "none"; last4: string | null; canEdit: boolean; requireOwn: boolean; needsSql: boolean };

export default function AiKeyPanel() {
  const [st, setSt] = useState<Status | null>(null);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function load() {
    const res = await fetch("/api/settings/ai-key");
    if (res.ok) setSt(await res.json());
  }
  useEffect(() => {
    void load();
  }, []);

  async function save() {
    setBusy(true);
    setMsg("");
    const res = await fetch("/api/settings/ai-key", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key }),
    });
    const d = await res.json();
    setBusy(false);
    if (!res.ok) return setMsg(d.error ?? "Could not save the key");
    setKey("");
    setMsg("Saved. Your key is used from now on.");
    void load();
  }

  async function remove() {
    if (!confirm("Remove your key?")) return;
    setBusy(true);
    await fetch("/api/settings/ai-key", { method: "DELETE" });
    setBusy(false);
    setMsg("Removed.");
    void load();
  }

  if (!st) return <p className="muted">Loading...</p>;
  return (
    <div className="space-y-3">
      <p className="text-sm">
        {st.source === "own" && <>Using <b>your own</b> Claude key (ends in {st.last4}). Reading photos is billed to your Claude account.</>}
        {st.source === "server" && <>Using the site&apos;s shared Claude key. You can add your own below so the usage is billed to you.</>}
        {st.source === "none" && <>No Claude key is available yet. Add yours below to read photos.</>}
      </p>
      {st.needsSql && (
        <p className="card text-sm">
          One-time setup needed: run <code>supabase/migrations/002_access_and_keys.sql</code> in the Supabase SQL Editor,
          then reload.
        </p>
      )}
      {st.canEdit ? (
        <>
          <input
            className="input"
            type="password"
            autoComplete="off"
            placeholder="sk-ant-..."
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
          <button className="btn-primary" disabled={busy || !key} onClick={save}>
            {st.source === "own" ? "Replace my key" : "Save my key"}
          </button>
          {st.source === "own" && (
            <button className="btn-outline" disabled={busy} onClick={remove}>
              Remove my key
            </button>
          )}
          <p className="muted">
            Get a key at console.anthropic.com. It is checked, then stored encrypted. It is never shown again and only
            the server can use it.
          </p>
        </>
      ) : (
        <p className="muted">Only the owner of this house can change the key.</p>
      )}
      {msg && <p className="text-sm">{msg}</p>}
    </div>
  );
}
