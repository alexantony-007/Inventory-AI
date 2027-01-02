"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import {
  uploadPhoto,
  fileToDataUrl,
  shrinkImage,
  compressToTarget,
  TARGET,
  TOOL_AI_COPY,
} from "@/lib/storage";
import { CURRENCIES } from "@/lib/constants";
import PhotoPicker from "./PhotoPicker";
import PicThumb, { type Pic } from "./PicThumb";

type Opt = { id: string; label: string };
type Item = {
  id: string;
  name: string;
  brand: string;
  model: string;
  serial: string;
  serialUncertain: boolean;
  specs: Record<string, any>;
  uncertain: boolean;
  photoIdx: number;
};

const newId = () => Math.random().toString(36).slice(2);
const titleKey = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const addMonths = (d: string, m: number) => {
  const dt = new Date(d);
  dt.setMonth(dt.getMonth() + m);
  return dt.toISOString().slice(0, 10);
};

export default function MultiItemScanner(props: {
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
  const [items, setItems] = useState<Item[]>([]);
  const [groupName, setGroupName] = useState("");
  const [unreadable, setUnreadable] = useState(0);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState("");
  const [keepPhotos, setKeepPhotos] = useState(true);

  // Details that are the same for every item
  const [categoryChoice, setCategoryChoice] = useState(""); // an id, or "new:Name"
  const [boxId, setBoxId] = useState("");
  const [newBox, setNewBox] = useState("");
  const [date, setDate] = useState("");
  const [shop, setShop] = useState("");
  const [warrantyEnd, setWarrantyEnd] = useState("");
  const [currency, setCurrency] = useState(props.defaultCurrency);
  const [priceEach, setPriceEach] = useState("");
  const [priceNote, setPriceNote] = useState("");
  const [supplier, setSupplier] = useState("");
  const [billFile, setBillFile] = useState<File | null>(null);

  const upd = (id: string, patch: Partial<Item>) =>
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  useEffect(() => {
    if (props.initialFiles?.length) {
      const list = props.initialFiles.map((file): Pic => ({ id: newId(), file, kind: "", useCutout: false, cleaning: false }));
      setPics(list);
      if (props.autoRead) void readAll(list);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function readAll(list?: Pic[]) {
    const current = list ?? pics;
    if (!current.length) return;
    setBusy("Getting the photos ready...");
    try {
      const files = current.map((p) => p.file);
      const urls: string[] = [];
      for (const f of files) urls.push(await fileToDataUrl(await shrinkImage(f, TOOL_AI_COPY)));

      const found: Item[] = [];
      const seen = new Map<string, number>(); // name -> position in "found"
      let skipped = 0;
      let cat = "";
      let group = "";
      for (let i = 0; i < urls.length; i += 3) {
        setBusy(`Reading photos ${i + 1} to ${Math.min(i + 3, urls.length)} of ${urls.length}...`);
        const res = await fetch("/api/read-many", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            images: urls.slice(i, i + 3),
            start: i,
            categories: props.categories.map((c) => c.label),
          }),
        });
        const d = await res.json();
        if (!res.ok) throw new Error(d.error ?? "Could not read the photos");
        skipped += Number(d.unreadable_count) || 0;
        cat = cat || (d.category ?? "");
        group = group || (d.group_name ?? "");
        for (const b of d.items ?? []) {
          if (!b.name) continue;
          const item: Item = {
            id: newId(),
            name: String(b.name),
            brand: b.brand ?? "",
            model: b.model ?? "",
            serial: b.serial_number ?? "",
            serialUncertain: !!b.serial_uncertain,
            specs: b.specs ?? {},
            uncertain: !!b.uncertain,
            photoIdx:
              Number.isInteger(b.photo_index) && b.photo_index >= 0 && b.photo_index < files.length ? b.photo_index : i,
          };
          // The same item can show up in two overlapping photos from different batches. Keep one,
          // and prefer the clearer reading. Identical items in the same batch are all kept.
          const k = item.serial ? `s:${item.serial.toLowerCase()}` : titleKey(item.name);
          const at = seen.get(k);
          if (at !== undefined && Math.floor(found[at].photoIdx / 3) !== Math.floor(item.photoIdx / 3)) {
            if (found[at].uncertain && !item.uncertain) found[at] = { ...item, id: found[at].id };
            continue;
          }
          if (at === undefined) seen.set(k, found.length);
          found.push(item);
        }
      }
      setReadFiles(files);
      setItems(found);
      setUnreadable(skipped);
      setGroupName(group);
      const match = props.categories.find((c) => c.label.toLowerCase() === cat.toLowerCase());
      setCategoryChoice(match ? match.id : cat && cat.toLowerCase() !== "other" ? `new:${cat}` : "");
      setDone(true);
    } catch (e: any) {
      alert(e.message);
    }
    setBusy("");
  }

  async function readBill() {
    if (!billFile) return;
    setBusy("Reading the bill...");
    try {
      const image = await fileToDataUrl(await shrinkImage(billFile, { max: 2000, quality: 0.85 }));
      const res = await fetch("/api/read-bill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "Could not read the bill");
      if (d.bill_date) setDate(d.bill_date);
      if (d.shop) setShop(d.shop);
      if (d.currency) setCurrency(d.currency);
      if (d.bill_date && d.warranty_months) setWarrantyEnd(addMonths(d.bill_date, d.warranty_months));
      if (d.amount && items.length) {
        setPriceEach((d.amount / items.length).toFixed(2));
        setPriceNote(`The bill total is ${d.amount}. That is shared equally between ${items.length} items. Change it if the prices differ.`);
      }
    } catch (e: any) {
      alert(e.message);
    }
    setBusy("");
  }

  async function save() {
    const list = items.filter((x) => x.name.trim());
    if (!list.length) return alert("There are no items to save");
    setBusy("Saving...");
    try {
      const supabase = supabaseBrowser();
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth.user!.id;
      const hid = props.householdId;

      let categoryId: string | null = categoryChoice && !categoryChoice.startsWith("new:") ? categoryChoice : null;
      if (categoryChoice.startsWith("new:")) {
        const { data: c } = await supabase
          .from("categories")
          .insert({ household_id: hid, name: categoryChoice.slice(4), in_erpnext: false })
          .select()
          .single();
        categoryId = c?.id ?? null;
      }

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

      // Each photo is shrunk and uploaded once, even if many items were in it
      const uploaded = new Map<number, string>();
      const photoFor = async (idx: number) => {
        if (!keepPhotos) return [] as string[];
        if (!uploaded.has(idx)) {
          const small = await compressToTarget(readFiles[idx], { maxBytes: TARGET.sticker, maxSide: 1400, minSide: 900 });
          uploaded.set(idx, await uploadPhoto(hid, small));
        }
        return [uploaded.get(idx)!];
      };

      const rows: any[] = [];
      for (const x of list) {
        rows.push({
          household_id: hid,
          space_id: props.spaceId,
          is_assembly: false,
          name: x.name.trim(),
          brand: x.brand.trim() || null,
          model: x.model.trim() || null,
          serial_number: x.serial.trim() || null,
          category_id: categoryId,
          box_id: bId,
          specs: x.specs ?? {},
          purchase_date: date || null,
          purchase_price: priceEach === "" ? null : Number(priceEach),
          currency,
          shop: shop || null,
          warranty_end: warrantyEnd || null,
          supplier_name: supplier || null,
          photo_paths: await photoFor(x.photoIdx),
          created_by: userId,
        });
      }

      const savedIds: string[] = [];
      for (let i = 0; i < rows.length; i += 100) {
        setBusy(`Saving items ${i + 1} to ${Math.min(i + 100, rows.length)} of ${rows.length}...`);
        const { data, error } = await supabase.from("items").insert(rows.slice(i, i + 100)).select("id");
        if (error) throw error;
        savedIds.push(...(data ?? []).map((r: any) => r.id));
      }

      // One bill photo, kept for every item it paid for
      if (billFile && savedIds.length) {
        const small = await compressToTarget(billFile, { maxBytes: TARGET.bill, maxSide: 1600, minSide: 900, grayscale: true });
        const billPath = await uploadPhoto(hid, small);
        const billRows = savedIds.map((id) => ({
          household_id: hid,
          item_id: id,
          photo_path: billPath,
          bill_date: date || null,
          amount: priceEach === "" ? null : Number(priceEach),
          currency,
          warranty_terms: warrantyEnd ? `Until ${warrantyEnd}` : null,
        }));
        for (let i = 0; i < billRows.length; i += 100) await supabase.from("bills").insert(billRows.slice(i, i + 100));
      }
      location.href = bId ? `/boxes/${bId}` : "/items";
    } catch (e: any) {
      setBusy("");
      alert(e.message ?? "Could not save");
    }
  }

  return (
    <div className="space-y-5">
      {!done && (
        <section className="card space-y-3">
          <h2>Photos of your items</h2>
          <p className="muted">
            Line the items up with their labels, titles or serial numbers facing the camera, in good light. About 5 to 25
            items per photo reads best.
          </p>
          <PhotoPicker onFiles={(files) => setPics((prev) => [...prev, ...files.map((file): Pic => ({ id: newId(), file, kind: "", useCutout: false, cleaning: false }))])} />
          {pics.length > 0 && (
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
          )}
          <button type="button" onClick={() => readAll()} disabled={!pics.length || !!busy} className={pics.length ? "btn-save" : "btn-primary"}>
            Read the items
          </button>
        </section>
      )}

      {busy && <p className="muted">{busy}</p>}

      {done && (
        <section className="space-y-3">
          <div>
            <h2>Items found: {items.length}</h2>
            {groupName && <p className="muted">{groupName}</p>}
            <p className="muted">
              {readFiles.length} photo{readFiles.length === 1 ? "" : "s"} read.{" "}
              <button
                type="button"
                className="underline"
                onClick={() => {
                  setItems([]);
                  setReadFiles([]);
                  setDone(false);
                }}
              >
                Start over
              </button>
            </p>
          </div>
          {unreadable > 0 && (
            <p className="card text-sm">
              {unreadable} more item{unreadable === 1 ? "" : "s"} could not be read. Try a closer photo of that part, or
              add them by hand.
            </p>
          )}
          {items.length === 0 && <p className="muted">I could not find any items. Try a closer, brighter photo.</p>}
          <ul className="space-y-2">
            {items.map((x) => (
              <li key={x.id} className="card space-y-2">
                <input
                  className="input"
                  placeholder="Name"
                  value={x.name}
                  onChange={(e) => upd(x.id, { name: e.target.value, uncertain: false })}
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    className="input"
                    placeholder="Brand or author"
                    value={x.brand}
                    onChange={(e) => upd(x.id, { brand: e.target.value })}
                  />
                  <input
                    className="input"
                    placeholder="Model"
                    value={x.model}
                    onChange={(e) => upd(x.id, { model: e.target.value })}
                  />
                </div>
                <input
                  className={"input" + (x.serialUncertain ? " !border-2 !border-tape" : "")}
                  placeholder="Serial number (if it has one)"
                  value={x.serial}
                  onChange={(e) => upd(x.id, { serial: e.target.value, serialUncertain: false })}
                />
                {x.serialUncertain && (
                  <p className="text-sm font-medium">Part of this serial number was hard to read. Please check it.</p>
                )}
                <div className="flex items-center justify-between">
                  {x.uncertain ? <span className="label-tag">Please check</span> : <span />}
                  <button
                    type="button"
                    className="min-h-11 px-2 text-sm font-medium text-red-700 dark:text-red-400"
                    onClick={() => setItems((xs) => xs.filter((y) => y.id !== x.id))}
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="btn-small"
            onClick={() =>
              setItems((xs) => [
                ...xs,
                { id: newId(), name: "", brand: "", model: "", serial: "", serialUncertain: false, specs: {}, uncertain: false, photoIdx: 0 },
              ])
            }
          >
            Add an item by hand
          </button>
        </section>
      )}

      {done && (
        <section className="card space-y-2">
          <h2>The same for all of them</h2>
          <select className="input" value={categoryChoice} onChange={(e) => setCategoryChoice(e.target.value)}>
            <option value="">Category</option>
            {categoryChoice.startsWith("new:") && (
              <option value={categoryChoice}>Create "{categoryChoice.slice(4)}"</option>
            )}
            {props.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <select className="input" value={boxId} onChange={(e) => setBoxId(e.target.value)}>
            <option value="">Shelf, box or place (optional)</option>
            {props.boxes.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
          <input
            className="input"
            placeholder="Or a new shelf, box or place"
            value={newBox}
            onChange={(e) => setNewBox(e.target.value)}
          />

          <label className="muted block">Bill or order screenshot (optional)</label>
          <PhotoPicker multiple={false} onFiles={(files) => setBillFile(files[0] ?? null)} />
          {billFile && <p className="muted">A bill photo is attached.</p>}
          <button type="button" className="btn-small" onClick={readBill} disabled={!billFile || !!busy}>
            Read the bill
          </button>

          <label className="muted block">Purchase date</label>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <div className="flex gap-2">
            <input
              className="input"
              type="number"
              step="0.01"
              placeholder="Price of each"
              value={priceEach}
              onChange={(e) => {
                setPriceEach(e.target.value);
                setPriceNote("");
              }}
            />
            <select className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          {priceNote && <p className="muted">{priceNote}</p>}
          <input className="input" placeholder="Shop" value={shop} onChange={(e) => setShop(e.target.value)} />
          <label className="muted block">Warranty ends</label>
          <input className="input" type="date" value={warrantyEnd} onChange={(e) => setWarrantyEnd(e.target.value)} />
          {props.isBusiness && (
            <input
              className="input"
              placeholder="Supplier name"
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
            />
          )}
          <label className="flex min-h-12 items-center gap-3">
            <input type="checkbox" checked={keepPhotos} onChange={(e) => setKeepPhotos(e.target.checked)} />
            <span className="text-sm">Keep the photos with each item (one small photo is stored per photo taken)</span>
          </label>
        </section>
      )}

      {done && items.length > 0 && (
        <button type="button" onClick={save} disabled={!!busy} className="btn-save">
          Save {items.filter((x) => x.name.trim()).length} items
        </button>
      )}
    </div>
  );
}
