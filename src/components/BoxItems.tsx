"use client";
import Link from "next/link";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import Chevron from "./Chevron";

type Item = { id: string; name: string; brand: string | null; model: string | null };
type BoxOpt = { id: string; label: string };

// For the owner: rename the box, pick several items and move them to another box, or delete the box.
export default function BoxItems({ box, items, otherBoxes }: { box: BoxOpt; items: Item[]; otherBoxes: BoxOpt[] }) {
  const [label, setLabel] = useState(box.label);
  const [editing, setEditing] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);

  const toggle = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  async function rename() {
    const t = label.trim();
    if (!t) return;
    setBusy(true);
    const { error } = await supabaseBrowser().from("boxes").update({ label: t }).eq("id", box.id);
    if (error) {
      setBusy(false);
      return alert(error.message);
    }
    location.reload();
  }

  async function move() {
    if (!sel.size || !target) return;
    setBusy(true);
    const { error } = await supabaseBrowser()
      .from("items")
      .update({ box_id: target === "none" ? null : target })
      .in("id", [...sel]);
    if (error) {
      setBusy(false);
      return alert(error.message);
    }
    location.reload();
  }

  // Delete the items that are ticked
  async function removeSelected() {
    if (!sel.size) return;
    if (!confirm(`Delete ${sel.size} selected item${sel.size === 1 ? "" : "s"}? This cannot be undone.`)) return;
    setBusy(true);
    const { error } = await supabaseBrowser().from("items").delete().in("id", [...sel]);
    if (error) {
      setBusy(false);
      return alert(error.message);
    }
    location.reload();
  }

  // A box can only be deleted when it is empty. Items must be moved or deleted first.
  async function remove() {
    setBusy(true);
    const supabase = supabaseBrowser();
    const { count } = await supabase.from("items").select("id", { count: "exact", head: true }).eq("box_id", box.id);
    if ((count ?? 0) > 0) {
      setBusy(false);
      return alert(`This box still has ${count} item${count === 1 ? "" : "s"}. Move or delete them first, then delete the box.`);
    }
    if (!confirm(`Delete the box "${box.label}"?`)) {
      setBusy(false);
      return;
    }
    const { error } = await supabase.from("boxes").delete().eq("id", box.id);
    if (error) {
      setBusy(false);
      return alert(error.message);
    }
    location.href = "/boxes";
  }

  return (
    <div className="space-y-5">
      <div>
        <span className="label-tag">Box</span>
        {editing ? (
          <div className="mt-2 space-y-2">
            <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} aria-label="Box name" />
            <div className="grid grid-cols-2 gap-2">
              <button className="btn-save" disabled={busy || !label.trim()} onClick={rename}>
                Save name
              </button>
              <button
                className="btn-outline"
                disabled={busy}
                onClick={() => {
                  setLabel(box.label);
                  setEditing(false);
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-2 flex items-start justify-between gap-3">
            <h1>{box.label}</h1>
            <button className="btn-small shrink-0" onClick={() => setEditing(true)}>
              Rename
            </button>
          </div>
        )}
      </div>

      {items.length > 0 && (
        <div className="flex items-center justify-between">
          <span className="muted">
            {items.length} item{items.length === 1 ? "" : "s"}
            {sel.size > 0 && ` · ${sel.size} selected`}
          </span>
          <button
            type="button"
            className="min-h-11 px-2 text-sm font-medium underline"
            onClick={() => setSel(sel.size === items.length ? new Set() : new Set(items.map((i) => i.id)))}
          >
            {sel.size === items.length ? "Clear" : "Select all"}
          </button>
        </div>
      )}

      <ul>
        {items.map((i) => (
          <li key={i.id} className="flex items-center gap-1">
            <label className="flex min-h-14 w-11 shrink-0 items-center justify-center">
              <input type="checkbox" checked={sel.has(i.id)} onChange={() => toggle(i.id)} aria-label={`Select ${i.name}`} />
            </label>
            <Link href={`/items/${i.id}`} className="list-row flex-1">
              <span>
                <span className="block font-medium">{i.name}</span>
                <span className="muted">{[i.brand, i.model].filter(Boolean).join(" ")}</span>
              </span>
              <Chevron />
            </Link>
          </li>
        ))}
        {!items.length && <li className="py-3 muted">Nothing in this box yet.</li>}
      </ul>

      {sel.size > 0 && (
        <section className="card sticky bottom-24 space-y-2 shadow-lg">
          <h2>Move {sel.size} selected</h2>
          <select className="input" value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">Choose where to move them</option>
            <option value="none">No box</option>
            {otherBoxes.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
          <button className="btn-primary" disabled={busy || !target} onClick={move}>
            Move
          </button>
          <button className="btn-danger w-full" disabled={busy} onClick={removeSelected}>
            Delete {sel.size} selected
          </button>
        </section>
      )}

      {items.length > 0 && (
        <p className="muted">To delete this box, first tick all its items and move them to another box or delete them.</p>
      )}
      <button className="btn-danger w-full" disabled={busy || items.length > 0} onClick={remove}>
        Delete this box
      </button>
    </div>
  );
}
