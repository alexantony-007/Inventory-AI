"use client";
import { useState } from "react";

export default function MembersPanel({ members, myId }: { members: any[]; myId: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/members", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, displayName: name }),
    });
    if (!res.ok) return alert((await res.json()).error);
    location.reload();
  }

  async function remove(userId: string) {
    if (!confirm("Remove this account? Items they added stay in the inventory.")) return;
    const res = await fetch("/api/members", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    if (!res.ok) return alert((await res.json()).error);
    location.reload();
  }

  return (
    <div className="space-y-4">
      <ul className="divide-y divide-line">
        {members.map((m) => (
          <li key={m.user_id} className="flex items-center justify-between py-2">
            <span>
              {m.display_name} <span className="muted">({m.role})</span>
            </span>
            {m.role !== "owner" && m.user_id !== myId && (
              <button onClick={() => remove(m.user_id)} className="text-sm font-medium text-red-700 dark:text-red-400">
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="space-y-2">
        <div className="font-medium">Add a sub-account</div>
        <input className="input" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
        <input
          className="input"
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <input
          className="input"
          type="password"
          placeholder="Password (6+ characters)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={6}
        />
        <button className="btn-primary">Create account</button>
      </form>
    </div>
  );
}
