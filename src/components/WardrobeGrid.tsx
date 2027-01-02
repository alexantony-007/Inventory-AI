"use client";
import { useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { signedUrls } from "@/lib/storage";
import type { Person } from "@/lib/wardrobe";

export type ClothItem = {
  id: string;
  name: string;
  photo: string | null;
  closetId: string | null;
  ownerId: string;
  colors: string[];
  specs: any;
};
type Opt = { id: string; label: string };

const chip = (on: boolean, small = false) =>
  `shrink-0 min-h-11 rounded-full border px-4 ${small ? "text-sm" : "text-sm font-medium"} ${
    on ? "border-tape bg-tape text-[#1C2530]" : "border-line bg-surface"
  }`;

export default function WardrobeGrid({
  items,
  people,
  closets,
  canChangeOwner,
}: {
  items: ClothItem[];
  people: Person[];
  closets: Opt[];
  canChangeOwner: boolean;
}) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [closet, setCloset] = useState("all");
  const [who, setWho] = useState("all");
  const [edit, setEdit] = useState<ClothItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const key = items.map((i) => i.photo).join(",");
  useEffect(() => {
    signedUrls(items.map((i) => i.photo).filter(Boolean) as string[]).then(setUrls);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const shown = useMemo(
    () => items.filter((i) => (closet === "all" || i.closetId === closet) && (who === "all" || i.ownerId === who)),
    [items, closet, who]
  );
  const usedClosets = closets.filter((c) => items.some((i) => i.closetId === c.id));
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name;

  async function save() {
    if (!edit) return;
    setBusy(true);
    setErr("");
    const { error } = await supabaseBrowser()
      .from("items")
      .update({
        name: edit.name.trim() || "Clothing item",
        box_id: edit.closetId || null,
        specs: { ...edit.specs, wardrobe: { ...edit.specs.wardrobe, owner_id: edit.ownerId } },
      })
      .eq("id", edit.id);
    setBusy(false);
    if (error) return setErr(error.message);
    location.reload();
  }
  async function remove() {
    if (!edit || !confirm(`Remove “${edit.name}” from the wardrobe?`)) return;
    setBusy(true);
    const { error } = await supabaseBrowser().from("items").delete().eq("id", edit.id);
    setBusy(false);
    if (error) return setErr(error.message);
    location.reload();
  }

  return (
    <div className="space-y-4">
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Closets">
        <button className={chip(closet === "all")} onClick={() => setCloset("all")}>
          All
        </button>
        {usedClosets.map((c) => (
          <button key={c.id} className={chip(closet === c.id)} onClick={() => setCloset(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
      {canChangeOwner && people.length > 1 && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" aria-label="Whose clothes">
          <button className={chip(who === "all", true)} onClick={() => setWho("all")}>
            Everyone
          </button>
          {people.map((p) => (
            <button key={p.id} className={chip(who === p.id, true)} onClick={() => setWho(p.id)}>
              {p.name}
            </button>
          ))}
        </div>
      )}

      {shown.length === 0 ? (
        <p className="muted">{items.length ? "Nothing here yet." : "The wardrobe is empty. Add a few pieces and they will hang here."}</p>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {shown.map((i) => (
            <button
              key={i.id}
              onClick={() => setEdit({ ...i })}
              className="card flex flex-col gap-2 !p-2 text-left transition-transform active:scale-[0.98]"
            >
              <span className="flex aspect-square items-center justify-center rounded-lg bg-[#2F3038]">
                {i.photo && urls[i.photo] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={urls[i.photo]} alt={i.name} loading="lazy" className="max-h-full max-w-full object-contain" />
                ) : null}
              </span>
              <span className="px-1">
                <span className="block truncate text-sm font-medium">{i.name}</span>
                <span className="muted block truncate !text-xs">
                  {canChangeOwner && people.length > 1 ? `${nameOf(i.ownerId) ?? ""} · ` : ""}
                  {i.colors.join(", ")}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}

      {edit && (
        <>
          <div className="fixed inset-0 z-40 bg-black/40" onClick={() => setEdit(null)} aria-hidden="true" />
          <section
            role="dialog"
            aria-label="Edit item"
            className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[90vh] max-w-xl space-y-3 overflow-y-auto rounded-t-3xl bg-paper p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl"
          >
            <div className="flex h-56 items-center justify-center rounded-xl bg-[#2F3038]">
              {edit.photo && urls[edit.photo] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={urls[edit.photo]} alt={edit.name} className="max-h-full max-w-full object-contain" />
              )}
            </div>
            <input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} aria-label="Name" />
            <select className="input" value={edit.closetId ?? ""} onChange={(e) => setEdit({ ...edit, closetId: e.target.value })} aria-label="Closet">
              <option value="">No closet</option>
              {closets.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            {canChangeOwner && (
              <select className="input" value={edit.ownerId} onChange={(e) => setEdit({ ...edit, ownerId: e.target.value })} aria-label="Belongs to">
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
            {err && <p className="text-sm font-medium text-red-700 dark:text-red-400">{err}</p>}
            <div className="grid grid-cols-2 gap-2">
              <button className="btn-save" disabled={busy} onClick={save}>
                Save changes
              </button>
              <button className="btn-outline" disabled={busy} onClick={() => setEdit(null)}>
                Close
              </button>
            </div>
            <a href={`/items/${edit.id}`} className="block text-center text-sm underline">
              Open full details
            </a>
            <button className="btn-danger w-full" disabled={busy} onClick={remove}>
              Remove
            </button>
          </section>
        </>
      )}
    </div>
  );
}
