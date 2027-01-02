"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Person } from "@/lib/wardrobe";

type Account = { user_id: string; display_name: string };

export default function PeopleManager({
  householdId,
  people,
  accounts,
}: {
  householdId: string;
  people: Person[];
  accounts: Account[];
}) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"adult" | "child">("child");
  const [err, setErr] = useState("");
  const supabase = supabaseBrowser();

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from("people").insert({ household_id: householdId, name: name.trim(), kind });
    if (error) return setErr(error.message);
    location.reload();
  }
  async function link(id: string, userId: string) {
    const { error } = await supabase.from("people").update({ user_id: userId || null }).eq("id", id);
    if (error) return setErr(error.message);
    location.reload();
  }
  async function remove(p: Person) {
    if (!confirm(`Remove ${p.name}? Their clothes stay in the wardrobe but will have no owner until you move them.`)) return;
    const { error } = await supabase.from("people").delete().eq("id", p.id);
    if (error) return setErr(error.message);
    location.reload();
  }

  return (
    <div className="space-y-5">
      {err && <p className="text-sm font-medium text-red-700 dark:text-red-400">{err}</p>}
      <ul className="space-y-3">
        {people.map((p) => (
          <li key={p.id} className="card space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-medium">
                {p.name} <span className="muted">({p.kind === "child" ? "child" : "adult"})</span>
              </span>
              <button className="min-h-11 px-2 text-sm font-medium text-red-700 dark:text-red-400" onClick={() => remove(p)}>
                Remove
              </button>
            </div>
            <label className="muted block">Sign-in that can see these clothes</label>
            <select className="input" value={p.user_id ?? ""} onChange={(e) => link(p.id, e.target.value)}>
              <option value="">None. Only the owner sees them</option>
              {accounts.map((a) => (
                <option key={a.user_id} value={a.user_id}>
                  {a.display_name}
                </option>
              ))}
            </select>
          </li>
        ))}
        {!people.length && <li className="muted">No people yet.</li>}
      </ul>
      <form onSubmit={add} className="card space-y-2">
        <h2>Add a person</h2>
        <input className="input" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} required />
        <div className="grid grid-cols-2 gap-2">
          {(["child", "adult"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={`min-h-11 rounded-xl border text-sm font-medium ${kind === k ? "border-tape bg-tape text-[#1C2530]" : "border-line bg-surface"}`}
            >
              {k === "child" ? "Child" : "Adult"}
            </button>
          ))}
        </div>
        <button className="btn-primary">Add person</button>
      </form>
      <p className="muted">
        Owners always see every item. Other accounts only see, change and delete the clothes of the person linked to their
        own sign-in. Create accounts under Settings.
      </p>
    </div>
  );
}
