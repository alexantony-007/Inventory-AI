"use client";
import { useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { uploadPhoto } from "@/lib/storage";
import { cutoutFile, exportCutout, flattenForAi } from "@/lib/cutout";
import { DEFAULT_CLOSETS, type Person } from "@/lib/wardrobe";
import PhotoPicker from "./PhotoPicker";
import CutoutEditor from "./CutoutEditor";

type Opt = { id: string; label: string };
type Entry = {
  key: number;
  file: File;
  preview: string;
  status: "queued" | "cutting" | "analyzing" | "ready" | "error";
  error?: string;
  blob?: Blob;
  url?: string;
  cleaned?: boolean;
  src?: Blob;
  alpha?: Uint8ClampedArray;
  w?: number;
  h?: number;
  name: string;
  type: string;
  colors: string[];
  pattern: string;
  formality: number;
  closetName: string;
  owner: string;
};

const STATUS = {
  queued: "Waiting",
  cutting: "Removing the background...",
  analyzing: "Sorting into a closet...",
  ready: "Ready",
  error: "Failed",
} as const;

let seq = 0;

export default function WardrobeAdd(props: {
  householdId: string;
  spaceId: string | null;
  people: Person[];
  canAddPeople: boolean;
  closets: Opt[];
  categories: Opt[];
  initialFiles?: File[];
  autoStart?: boolean;
}) {
  const [people, setPeople] = useState<Person[]>(props.people);
  const [owner, setOwner] = useState(props.people.length === 1 ? props.people[0].id : "");
  const [items, setItems] = useState<Entry[]>([]);
  const [phase, setPhase] = useState<"pick" | "working" | "review">("pick");
  const [hanger, setHanger] = useState(true);
  const [err, setErr] = useState("");
  const [aiNote, setAiNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [np, setNp] = useState({ name: "", kind: "child" as "adult" | "child" });
  const itemsRef = useRef<Entry[]>([]);
  itemsRef.current = items;

  const closetChoices = Array.from(new Set([...props.closets.map((c) => c.label), ...DEFAULT_CLOSETS]));

  const patch = (key: number, p: Partial<Entry>) => setItems((a) => a.map((x) => (x.key === key ? { ...x, ...p } : x)));

  const toEntries = (files: File[], who: string): Entry[] =>
    files.map((file) => ({
      key: ++seq,
      file,
      preview: URL.createObjectURL(file),
      status: "queued",
      name: "",
      type: "other",
      colors: [],
      pattern: "solid",
      formality: 3,
      closetName: "",
      owner: who,
    }));

  useEffect(() => {
    if (props.initialFiles?.length) {
      const list = toEntries(props.initialFiles, owner);
      setItems(list);
      if (props.autoStart) void run(list);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function addPerson(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    const { data, error } = await supabaseBrowser()
      .from("people")
      .insert({ household_id: props.householdId, name: np.name.trim(), kind: np.kind })
      .select()
      .single();
    if (error) return setErr(error.message);
    setPeople((p) => [...p, data as Person]);
    setOwner(data.id);
    setAdding(false);
    setNp({ name: "", kind: "child" });
  }

  async function run(list?: Entry[]) {
    const queue = (list ?? itemsRef.current).filter((x) => x.status === "queued");
    if (!queue.length) return;
    setPhase("working");
    setErr("");
    for (const it of queue) {
      try {
        patch(it.key, { status: "cutting", owner: it.owner || owner });
        const c = await cutoutFile(it.file, hanger);
        patch(it.key, {
          status: "analyzing",
          blob: c.blob,
          url: URL.createObjectURL(c.blob),
          cleaned: c.cleaned,
          src: c.src,
          alpha: c.alpha,
          w: c.w,
          h: c.h,
        });
        let a: any = null;
        try {
          const res = await fetch("/api/wardrobe/analyze", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ image: await flattenForAi(c.blob), closets: closetChoices }),
          });
          const d = await res.json();
          if (res.ok) a = d;
          else setAiNote(d.error ?? "Claude could not describe the clothes. You can type the names yourself.");
        } catch {
          setAiNote("Claude could not describe the clothes. You can type the names yourself.");
        }
        patch(it.key, {
          status: "ready",
          name: a?.name || "Clothing item",
          type: a?.type || "other",
          colors: a?.colors || [],
          pattern: a?.pattern || "solid",
          formality: a?.formality || 3,
          closetName: a?.closet || "",
        });
      } catch (x: any) {
        patch(it.key, { status: "error", error: x.message ?? "Could not process this photo" });
      }
    }
    setPhase("review");
  }

  async function applyEdit(newAlpha: Uint8ClampedArray) {
    const it = items.find((x) => x.key === editing);
    if (!it?.src || !it.w || !it.h) return;
    setEditBusy(true);
    try {
      const blob = await exportCutout(it.src, newAlpha, it.w, it.h);
      patch(it.key, { blob, url: URL.createObjectURL(blob), alpha: newAlpha, cleaned: true });
      setEditing(null);
    } catch (x: any) {
      setErr(x.message);
    }
    setEditBusy(false);
  }

  async function saveAll() {
    setErr("");
    const ready = items.filter((x) => x.status === "ready" && x.blob);
    if (ready.some((x) => !x.owner)) return setErr("Choose who each item is for.");
    setSaving(true);
    try {
      const supabase = supabaseBrowser();
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth.user!.id;
      const hid = props.householdId;

      // A closet is a box. New closets are created as boxes.
      const boxByName = new Map(props.closets.map((c) => [c.label.toLowerCase(), c.id]));
      const closetId = async (name: string) => {
        const n = name.trim();
        if (!n) return null;
        const k = n.toLowerCase();
        if (boxByName.has(k)) return boxByName.get(k)!;
        const { data, error } = await supabase
          .from("boxes")
          .insert({ household_id: hid, space_id: props.spaceId, label: n, created_by: userId })
          .select()
          .single();
        if (error) throw error;
        boxByName.set(k, data.id);
        return data.id as string;
      };

      let categoryId = props.categories.find((c) => c.label.toLowerCase() === "clothing")?.id ?? null;
      if (!categoryId) {
        const { data: c } = await supabase
          .from("categories")
          .insert({ household_id: hid, name: "Clothing", in_erpnext: false })
          .select()
          .single();
        categoryId = c?.id ?? null;
      }

      const rows: any[] = [];
      for (const x of ready) {
        const file = new File([x.blob!], "item", { type: x.blob!.type });
        const path = await uploadPhoto(hid, file);
        rows.push({
          household_id: hid,
          space_id: props.spaceId,
          is_assembly: false,
          name: x.name.trim() || "Clothing item",
          category_id: categoryId,
          box_id: await closetId(x.closetName),
          specs: { wardrobe: { type: x.type, colors: x.colors, pattern: x.pattern, formality: x.formality, owner_id: x.owner } },
          photo_paths: [path],
          created_by: userId,
        });
      }
      for (let i = 0; i < rows.length; i += 50) {
        const { error } = await supabase.from("items").insert(rows.slice(i, i + 50));
        if (error) throw error;
      }
      location.href = "/wardrobe";
    } catch (x: any) {
      setSaving(false);
      setErr(x.message ?? "Could not save");
    }
  }

  const readyCount = items.filter((x) => x.status === "ready").length;
  const editingItem = items.find((x) => x.key === editing);

  if (phase === "working")
    return (
      <div className="space-y-4">
        <h2>Cleaning up your photos</h2>
        <p className="muted">The first photo takes longest while the cleanup model loads. Keep this page open.</p>
        <ul className="space-y-2">
          {items.map((x) => (
            <li key={x.key} className="card flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={x.preview} alt="" className="h-12 w-12 rounded-lg object-cover" />
              <span className="text-sm">{STATUS[x.status]}</span>
            </li>
          ))}
        </ul>
      </div>
    );

  if (phase === "review")
    return (
      <div className="space-y-4">
        <h2>Check before saving</h2>
        <p className="muted">
          Check each cut-out. Tap Edit to fix anything the automatic cleanup got wrong, then confirm the name, closet and
          owner.
        </p>
        {aiNote && <p className="card text-sm">{aiNote}</p>}
        {err && <p className="text-sm font-medium text-red-700 dark:text-red-400">{err}</p>}
        <ul className="space-y-3">
          {items.map((x) =>
            x.status === "error" ? (
              <li key={x.key} className="card space-y-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={x.preview} alt="" className="h-16 w-16 rounded-lg object-cover" />
                <p className="text-sm text-red-700 dark:text-red-400">{x.error}</p>
                <button className="btn-small" onClick={() => setItems((a) => a.filter((y) => y.key !== x.key))}>
                  Discard
                </button>
              </li>
            ) : (
              <li key={x.key} className="card space-y-3">
                <div className="relative flex h-56 items-center justify-center rounded-xl bg-[#2F3038]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={x.url} alt={x.name} className="max-h-full max-w-full object-contain" />
                  <button
                    className="absolute right-2 top-2 min-h-11 rounded-full bg-white px-4 text-sm font-medium text-[#1C2530]"
                    onClick={() => setEditing(x.key)}
                    aria-label={`Edit ${x.name}`}
                  >
                    Edit
                  </button>
                </div>
                {!x.cleaned && (
                  <p className="muted">The background could not be removed automatically. Tap Edit to erase it by hand.</p>
                )}
                <input
                  className="input"
                  placeholder="Name"
                  value={x.name}
                  onChange={(e) => patch(x.key, { name: e.target.value })}
                />
                <select className="input" value={x.closetName} onChange={(e) => patch(x.key, { closetName: e.target.value })}>
                  {!x.closetName && <option value="">Choose a closet</option>}
                  {Array.from(new Set([...closetChoices, ...(x.closetName ? [x.closetName] : [])])).map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
                {people.length > 1 && (
                  <select className="input" value={x.owner} onChange={(e) => patch(x.key, { owner: e.target.value })}>
                    <option value="" disabled>
                      Who is it for?
                    </option>
                    {people.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                )}
                <button className="text-sm font-medium underline" onClick={() => setItems((a) => a.filter((y) => y.key !== x.key))}>
                  Discard
                </button>
              </li>
            )
          )}
        </ul>
        <button className="btn-save sticky bottom-24" disabled={!readyCount || saving} onClick={saveAll}>
          {saving ? "Saving..." : `Save ${readyCount} to the wardrobe`}
        </button>
        {editingItem && editingItem.src && editingItem.alpha && editingItem.w && editingItem.h && (
          <CutoutEditor
            src={editingItem.src}
            alpha={editingItem.alpha}
            w={editingItem.w}
            h={editingItem.h}
            busy={editBusy}
            onCancel={() => setEditing(null)}
            onDone={applyEdit}
          />
        )}
      </div>
    );

  return (
    <div className="space-y-4">
      <section className="card space-y-3">
        <h2>Who is this for?</h2>
        {people.length === 0 && (
          <p className="muted">Add the first person to start. You can add the rest later under People.</p>
        )}
        <div className="flex flex-wrap gap-2">
          {people.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setOwner(m.id)}
              className={`min-h-11 rounded-full border px-4 text-sm font-medium ${
                owner === m.id ? "border-tape bg-tape text-[#1C2530]" : "border-line bg-surface"
              }`}
            >
              {m.name}
            </button>
          ))}
          {props.canAddPeople && (
            <button
              type="button"
              onClick={() => setAdding(!adding)}
              className="min-h-11 rounded-full border border-dashed border-ink/40 px-4 text-sm font-medium"
            >
              Add a person
            </button>
          )}
        </div>
        {adding && (
          <form className="space-y-2" onSubmit={addPerson}>
            <input className="input" placeholder="Name" value={np.name} onChange={(e) => setNp({ ...np, name: e.target.value })} required />
            <div className="grid grid-cols-2 gap-2">
              {(["child", "adult"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setNp({ ...np, kind: k })}
                  className={`min-h-11 rounded-xl border text-sm font-medium ${np.kind === k ? "border-tape bg-tape text-[#1C2530]" : "border-line bg-surface"}`}
                >
                  {k === "child" ? "Child" : "Adult"}
                </button>
              ))}
            </div>
            <button className="btn-primary">Add person</button>
          </form>
        )}
        <p className="muted">You can change who an item is for before saving.</p>
      </section>

      <section className="card space-y-3">
        <h2>Photos of the clothes</h2>
        <p className="muted">Lay each piece flat, or hang it on a hanger against a plain wall. Add as many photos as you like.</p>
        <label className="flex min-h-12 items-center gap-3">
          <input type="checkbox" checked={hanger} onChange={(e) => setHanger(e.target.checked)} />
          <span className="text-sm">Remove hangers from photos</span>
        </label>
        <PhotoPicker onFiles={(files) => setItems((a) => [...a, ...toEntries(files, owner)])} />
        {items.length > 0 && (
          <>
            <div className="grid grid-cols-4 gap-2">
              {items.map((x) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={x.key} src={x.preview} alt="" className="aspect-square w-full rounded-lg object-cover" />
              ))}
            </div>
            <button className="btn-save" onClick={() => run()}>
              Clean up {items.length} {items.length === 1 ? "photo" : "photos"}
            </button>
            <button className="text-sm underline" onClick={() => setItems([])}>
              Clear
            </button>
          </>
        )}
        {err && <p className="text-sm font-medium text-red-700 dark:text-red-400">{err}</p>}
      </section>
    </div>
  );
}
