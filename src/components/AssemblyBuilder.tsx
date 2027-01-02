"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { uploadPhoto, shrinkImage, fileToDataUrl, compressToTarget, TARGET, BUILD_COPY } from "@/lib/storage";
import { CURRENCIES } from "@/lib/constants";
import PhotoPicker from "./PhotoPicker";
import PicThumb, { type Pic } from "./PicThumb";

type Opt = { id: string; label: string };
type Comp = {
  id: string;
  type: string;
  name: string;
  brand: string;
  model: string;
  serial: string;
  serialUncertain: boolean;
  specs: Record<string, any>;
  photoIdx: number[];
  billIdx: number | null;
  price: string;
  currency: string;
  date: string;
  warrantyEnd: string;
  shop: string;
  check: string;
};

const newId = () => Math.random().toString(36).slice(2);
const chunk = <T,>(a: T[], n: number) =>
  Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const addMonths = (d: string, m: number) => {
  const dt = new Date(d);
  dt.setMonth(dt.getMonth() + m);
  return dt.toISOString().slice(0, 10);
};

export default function AssemblyBuilder(props: {
  householdId: string;
  isBusiness: boolean;
  defaultCurrency: string;
  categories: Opt[];
  boxes: Opt[];
  spaceId: string | null;
  initialFiles?: File[];
  autoRead?: boolean;
}) {
  const [pics, setPics] = useState<Pic[]>([]);
  const [readFiles, setReadFiles] = useState<File[]>([]);
  const [kindByIdx, setKindByIdx] = useState<Record<number, string>>({});
  const [wholeIdx, setWholeIdx] = useState<number[]>([]);
  const [unmatched, setUnmatched] = useState<number[]>([]);
  const [notes, setNotes] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState("");
  const [comps, setComps] = useState<Comp[]>([]);
  const [buildName, setBuildName] = useState("");
  const [categoryId, setCategoryId] = useState(
    props.categories.find((c) => c.label === "Computer Equipment" || c.label === "Computers")?.id ?? ""
  );
  const [boxId, setBoxId] = useState("");
  const [newBox, setNewBox] = useState("");
  const [assetTag, setAssetTag] = useState("");
  const [supplier, setSupplier] = useState("");

  const upd = (id: string, patch: Partial<Comp>) =>
    setComps((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c)));

  function startOver() {
    setPics([]);
    setReadFiles([]);
    setComps([]);
    setKindByIdx({});
    setWholeIdx([]);
    setUnmatched([]);
    setNotes("");
    setDone(false);
  }

  useEffect(() => {
    if (props.initialFiles?.length) {
      const list = props.initialFiles.map((file): Pic => ({ id: newId(), file, kind: "", useCutout: false, cleaning: false }));
      setPics(list);
      if (props.autoRead) void readBuild(list);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function readBuild(list?: Pic[]) {
    const current = list ?? pics;
    if (!current.length) return;
    setBusy("Getting the photos ready...");
    try {
      const files = current.map((p) => p.file);
      const urls: string[] = [];
      for (const f of files) urls.push(await fileToDataUrl(await shrinkImage(f, BUILD_COPY)));

      const extractions: any[] = [];
      const kinds: Record<number, string> = {};
      for (const batch of chunk(
        urls.map((u, i) => ({ u, i })),
        8
      )) {
        const first = batch[0].i;
        const last = batch[batch.length - 1].i;
        setBusy(`Reading photos ${first + 1} to ${last + 1} of ${urls.length}...`);
        const res = await fetch("/api/read-build", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ images: batch.map((b) => b.u), start: first }),
        });
        const d = await res.json();
        if (!res.ok) throw new Error(d.error ?? "Could not read the photos");
        extractions.push(d);
        for (const ph of d.photos ?? []) if (typeof ph.index === "number") kinds[ph.index] = ph.kind;
      }

      setBusy("Working out which part is which...");
      const mr = await fetch("/api/merge-build", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ extractions }),
      });
      const m = await mr.json();
      if (!mr.ok) throw new Error(m.error ?? "Could not combine the parts");

      const valid = (i: any) => Number.isInteger(i) && i >= 0 && i < files.length;
      setReadFiles(files);
      setKindByIdx(kinds);
      setWholeIdx((m.whole_photo_indexes ?? []).filter(valid));
      setUnmatched((m.unmatched_bill_indexes ?? []).filter(valid));
      setNotes(m.notes ?? "");
      if (m.build_name) setBuildName(m.build_name);
      setComps(
        (m.components ?? []).map((c: any): Comp => {
          const date = c.purchase_date ?? "";
          return {
            id: newId(),
            type: c.type ?? "",
            name: c.name ?? "",
            brand: c.brand ?? "",
            model: c.model ?? "",
            serial: c.serial_number ?? "",
            serialUncertain: !!c.serial_uncertain,
            specs: c.specs ?? {},
            photoIdx: (c.photo_indexes ?? []).filter(valid),
            billIdx: valid(c.bill_photo_index) ? c.bill_photo_index : null,
            price: c.price == null ? "" : String(c.price),
            currency: c.currency ?? props.defaultCurrency,
            date,
            warrantyEnd: date && c.warranty_months ? addMonths(date, c.warranty_months) : "",
            shop: c.shop ?? "",
            check: c.check_reason ?? "",
          };
        })
      );
      setDone(true);
    } catch (e: any) {
      alert(e.message);
    }
    setBusy("");
  }

  async function save() {
    if (!buildName.trim()) return alert("Give the build a name");
    const parts = comps.filter((c) => c.name.trim());
    if (!parts.length) return alert("Add at least one part");
    setBusy("Saving...");
    try {
      const supabase = supabaseBrowser();
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth.user!.id;
      const hid = props.householdId;

      // Every photo is shrunk on this phone and uploaded once, even if several parts use it
      const uploaded = new Map<number, string>();
      const up = async (idx: number, as: "item" | "sticker" | "bill") => {
        if (uploaded.has(idx)) return uploaded.get(idx)!;
        const f = readFiles[idx];
        const small =
          as === "bill"
            ? await compressToTarget(f, { maxBytes: TARGET.bill, maxSide: 1600, minSide: 900, grayscale: true })
            : await compressToTarget(f, {
                maxBytes: as === "sticker" ? TARGET.sticker : TARGET.item,
                maxSide: 1200,
              });
        const path = await uploadPhoto(hid, small);
        uploaded.set(idx, path);
        return path;
      };

      let bId: string | null = boxId || null;
      if (!bId && newBox.trim()) {
        const { data: b, error: be } = await supabase
          .from("boxes")
          .insert({ household_id: hid, space_id: props.spaceId, label: newBox.trim(), created_by: userId })
          .select()
          .single();
        if (be) throw be;
        bId = b?.id ?? null;
      }

      const wholePaths: string[] = [];
      for (const i of wholeIdx.slice(0, 2)) wholePaths.push(await up(i, "item"));

      const { data: parent, error: pe } = await supabase
        .from("items")
        .insert({
          household_id: hid,
          space_id: props.spaceId,
          is_assembly: true,
          name: buildName.trim(),
          category_id: categoryId || null,
          box_id: bId,
          currency: props.defaultCurrency,
          asset_tag: assetTag || null,
          supplier_name: supplier || null,
          photo_paths: wholePaths,
          created_by: userId,
        })
        .select()
        .single();
      if (pe || !parent) throw pe ?? new Error("Could not save the build");

      const rows: any[] = [];
      for (const c of parts) {
        const paths: string[] = [];
        for (const i of c.photoIdx) {
          const k = kindByIdx[i];
          if (k === "bill") continue;
          paths.push(await up(i, k === "sticker" ? "sticker" : "item"));
        }
        rows.push({
          household_id: hid,
          space_id: props.spaceId,
          parent_id: parent.id,
          is_assembly: false,
          name: c.name.trim(),
          brand: c.brand || null,
          model: c.model || null,
          serial_number: c.serial || null,
          category_id: categoryId || null,
          specs: { ...(c.type ? { Type: c.type } : {}), ...c.specs },
          purchase_date: c.date || null,
          purchase_price: c.price === "" ? null : Number(c.price),
          currency: c.currency,
          shop: c.shop || null,
          warranty_end: c.warrantyEnd || null,
          supplier_name: supplier || null,
          photo_paths: paths,
          created_by: userId,
        });
      }
      const { data: kids, error: ke } = await supabase.from("items").insert(rows).select("id");
      if (ke) throw ke;

      // Each part keeps the bill that paid for it, for warranty claims
      const billRows: any[] = [];
      for (let k = 0; k < parts.length; k++) {
        const c = parts[k];
        if (c.billIdx != null && kids?.[k]) {
          billRows.push({
            household_id: hid,
            item_id: kids[k].id,
            photo_path: await up(c.billIdx, "bill"),
            bill_date: c.date || null,
            amount: c.price === "" ? null : Number(c.price),
            currency: c.currency,
            warranty_terms: c.warrantyEnd ? `Until ${c.warrantyEnd}` : null,
          });
        }
      }
      if (billRows.length) await supabase.from("bills").insert(billRows);

      location.href = `/items/${parent.id}`;
    } catch (e: any) {
      setBusy("");
      alert(e.message ?? "Could not save");
    }
  }

  const total = comps.reduce((s, c) => s + (Number(c.price) || 0), 0);

  return (
    <div className="space-y-5">
      <section className="card space-y-3">
        <h2>1. Photos of the parts, serial labels and bills</h2>
        <p className="muted">
          Add as many photos as you like: part boxes, serial number labels, bills, or screenshots of Amazon orders and
          product pages. I will work out which part is which.
        </p>
        <input
          className="input"
          placeholder="Name of the assembled item, for example Custom PC"
          value={buildName}
          onChange={(e) => setBuildName(e.target.value)}
        />
        {!done && (
          <>
            <PhotoPicker onFiles={(files) => setPics((prev) => [...prev, ...files.map((file): Pic => ({ id: newId(), file, kind: "", useCutout: false, cleaning: false }))])} />
            {pics.length > 0 && (
              <>
                <p className="muted">
                  {pics.length} photo{pics.length === 1 ? "" : "s"} added.{" "}
                  <button type="button" className="underline" onClick={() => setPics([])}>
                    Clear
                  </button>
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {pics.map((p) => (
                    <PicThumb
                      key={p.id}
                      pic={p}
                      showKind={false}
                      onKind={() => {}}
                      onRemove={() => setPics((prev) => prev.filter((x) => x.id !== p.id))}
                      onToggleCut={() => {}}
                    />
                  ))}
                </div>
              </>
            )}
            <button type="button" onClick={() => readBuild()} disabled={!pics.length || !!busy} className={pics.length ? "btn-save" : "btn-primary"}>
              Read photos and build the list
            </button>
          </>
        )}
        {done && (
          <p className="muted">
            {readFiles.length} photos were read.{" "}
            <button type="button" className="underline" onClick={startOver}>
              Start over
            </button>
          </p>
        )}
      </section>

      {busy && <p className="muted">{busy}</p>}

      {done && (
        <section className="space-y-3">
          <h2>2. Parts found: {comps.length}</h2>
          {comps.length === 0 && (
            <p className="muted">
              I could not find any parts in these photos. Try clearer photos, or add the parts by hand below.
            </p>
          )}
          {notes && <p className="muted">{notes}</p>}
          {unmatched.length > 0 && (
            <p className="card text-sm">
              {unmatched.length} bill photo{unmatched.length === 1 ? "" : "s"} could not be matched to a part. Fill in
              the prices below by hand if you need them.
            </p>
          )}
          {comps.map((c) => (
            <div key={c.id} className="card space-y-2">
              <div className="flex items-center justify-between">
                <span className="label-tag">{c.type || "Part"}</span>
                <button
                  type="button"
                  className="min-h-11 px-2 text-sm font-medium text-red-700 dark:text-red-400"
                  onClick={() => setComps((cs) => cs.filter((x) => x.id !== c.id))}
                >
                  Remove
                </button>
              </div>
              <input
                className="input"
                placeholder="Name"
                value={c.name}
                onChange={(e) => upd(c.id, { name: e.target.value })}
              />
              <input
                className={"input" + (c.serialUncertain || !c.serial ? " !border-2 !border-tape" : "")}
                placeholder="Serial number"
                value={c.serial}
                onChange={(e) => upd(c.id, { serial: e.target.value, serialUncertain: false })}
              />
              {c.serialUncertain && (
                <p className="text-sm font-medium">Part of this serial number was hard to read. Please check it.</p>
              )}
              <div className="flex gap-2">
                <input
                  className="input"
                  type="number"
                  step="0.01"
                  placeholder="Price"
                  value={c.price}
                  onChange={(e) => upd(c.id, { price: e.target.value })}
                />
                <select
                  className="input"
                  value={c.currency}
                  onChange={(e) => upd(c.id, { currency: e.target.value })}
                >
                  {CURRENCIES.map((cur) => (
                    <option key={cur}>{cur}</option>
                  ))}
                </select>
              </div>
              <label className="muted block">Purchase date</label>
              <input
                className="input"
                type="date"
                value={c.date}
                onChange={(e) => upd(c.id, { date: e.target.value })}
              />
              <label className="muted block">Warranty ends</label>
              <input
                className="input"
                type="date"
                value={c.warrantyEnd}
                onChange={(e) => upd(c.id, { warrantyEnd: e.target.value })}
              />
              <input
                className="input"
                placeholder="Shop"
                value={c.shop}
                onChange={(e) => upd(c.id, { shop: e.target.value })}
              />
              {Object.keys(c.specs).length > 0 && (
                <p className="muted">
                  {Object.entries(c.specs)
                    .slice(0, 4)
                    .map(([k, v]) => `${k}: ${String(v)}`)
                    .join(" · ")}
                </p>
              )}
              {c.check && <p className="text-sm font-medium">Please check: {c.check}</p>}
              {c.billIdx != null && <p className="muted">A bill photo is linked to this part.</p>}
            </div>
          ))}
          <button
            type="button"
            className="btn-small"
            onClick={() =>
              setComps((cs) => [
                ...cs,
                {
                  id: newId(),
                  type: "",
                  name: "",
                  brand: "",
                  model: "",
                  serial: "",
                  serialUncertain: false,
                  specs: {},
                  photoIdx: [],
                  billIdx: null,
                  price: "",
                  currency: props.defaultCurrency,
                  date: "",
                  warrantyEnd: "",
                  shop: "",
                  check: "",
                },
              ])
            }
          >
            Add a part by hand
          </button>
          {total > 0 && (
            <p className="muted">
              Parts total: {total.toFixed(2)} {props.defaultCurrency}
            </p>
          )}
        </section>
      )}

      {done && (
        <section className="card space-y-2">
          <h2>3. Where it is</h2>
          <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Category</option>
            {props.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <select className="input" value={boxId} onChange={(e) => setBoxId(e.target.value)}>
            <option value="">Box or place (optional)</option>
            {props.boxes.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
          <input
            className="input"
            placeholder="Or a new box or place"
            value={newBox}
            onChange={(e) => setNewBox(e.target.value)}
          />
          {props.isBusiness && (
            <>
              <input
                className="input"
                placeholder="Asset tag"
                value={assetTag}
                onChange={(e) => setAssetTag(e.target.value)}
              />
              <input
                className="input"
                placeholder="Supplier name"
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
              />
            </>
          )}
        </section>
      )}

      {done && (
        <button type="button" onClick={save} disabled={!!busy} className="btn-save">
          Save build with {comps.filter((c) => c.name.trim()).length} parts
        </button>
      )}
    </div>
  );
}
