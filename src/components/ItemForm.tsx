"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import {
  uploadPhoto,
  shrinkImage,
  fileToDataUrl,
  AI_COPY,
  TOOL_AI_COPY,
  STORED_PHOTO,
  STORED_BILL,
} from "@/lib/storage";
import { CURRENCIES } from "@/lib/constants";

type Opt = { id: string; label: string };
type Tool = { id: string; name: string; type: string; size: string; brand: string; uncertain: boolean };

const newId = () => Math.random().toString(36).slice(2);

export default function ItemForm(props: {
  householdId: string;
  isBusiness: boolean;
  defaultCurrency: string;
  categories: Opt[];
  boxes: Opt[];
  spaceId: string | null;
  parentId?: string | null;
  isAssembly?: boolean;
  isToolbox?: boolean;
  redirectTo?: string;
}) {
  const [photos, setPhotos] = useState<File[]>([]);
  const [billFile, setBillFile] = useState<File | null>(null);
  const [boxPhoto, setBoxPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState("");
  const [tools, setTools] = useState<Tool[]>([]);
  const [f, setF] = useState<any>({
    name: "",
    brand: "",
    model: "",
    serial_number: "",
    category_id: props.isToolbox
      ? props.categories.find((c) => c.label === "Tools and Toolkits")?.id ?? ""
      : "",
    box_id: "",
    purchase_date: "",
    purchase_price: "",
    currency: props.defaultCurrency,
    shop: "",
    warranty_end: "",
    asset_tag: "",
    supplier_name: "",
    notes: "",
    specs: {},
  });
  const [bill, setBill] = useState<any>(null);
  const [newBox, setNewBox] = useState("");

  const set = (k: string, v: any) => setF((p: any) => ({ ...p, [k]: v }));

  let stepNo = 0;
  const step = () => ++stepNo;

  async function readPhotos() {
    if (!photos.length) return;
    setBusy("Reading photos...");
    try {
      if (props.isToolbox) {
        // Read the photos in batches of 4 so each request stays small
        const found: Tool[] = [];
        let boxName: string | null = null;
        for (let i = 0; i < photos.length; i += 4) {
          setBusy(`Reading tools, photos ${i + 1} to ${Math.min(i + 4, photos.length)} of ${photos.length}...`);
          const batch = photos.slice(i, i + 4);
          const images = await Promise.all(
            batch.map(async (p) => fileToDataUrl(await shrinkImage(p, TOOL_AI_COPY)))
          );
          const res = await fetch("/api/read-tools", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ images }),
          });
          const d = await res.json();
          if (!res.ok) throw new Error(d.error ?? "Could not read the tools");
          boxName = boxName ?? d.toolbox_name ?? null;
          for (const t of d.tools ?? []) {
            found.push({
              id: newId(),
              name: t.name ?? "",
              type: t.type ?? "",
              size: t.size ?? "",
              brand: t.brand ?? "",
              uncertain: !!t.uncertain || !t.size,
            });
          }
        }
        setTools((prev) => [...prev, ...found]);
        if (boxName) setF((p: any) => (p.name ? p : { ...p, name: boxName }));
      } else {
        const images = await Promise.all(photos.map(async (p) => fileToDataUrl(await shrinkImage(p, AI_COPY))));
        const res = await fetch("/api/read-product", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            images: images.slice(0, 4),
            categories: props.categories.map((c) => c.label),
            isBusiness: props.isBusiness,
          }),
        });
        const d = await res.json();
        if (!res.ok) throw new Error(d.error ?? "Could not read the photos");
        const cat = props.categories.find((c) => c.label === d.category);
        setF((p: any) => ({
          ...p,
          name: d.name ?? p.name,
          brand: d.brand ?? p.brand,
          model: d.model ?? p.model,
          serial_number: d.serial_number ?? p.serial_number,
          category_id: cat?.id ?? p.category_id,
          specs: d.specs ?? p.specs,
          notes: d.notes ?? p.notes,
        }));
      }
    } catch (e: any) {
      alert(e.message);
    }
    setBusy("");
  }

  async function readBillPhoto() {
    if (!billFile) return;
    setBusy("Reading bill...");
    try {
      const image = await fileToDataUrl(await shrinkImage(billFile, { max: 2000, quality: 0.85 }));
      const res = await fetch("/api/read-bill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "Could not read the bill");
      setBill(d);
      let warrantyEnd = f.warranty_end;
      if (d.bill_date && d.warranty_months) {
        const dt = new Date(d.bill_date);
        dt.setMonth(dt.getMonth() + d.warranty_months);
        warrantyEnd = dt.toISOString().slice(0, 10);
      }
      setF((p: any) => ({
        ...p,
        purchase_date: d.bill_date ?? p.purchase_date,
        purchase_price: d.amount ?? p.purchase_price,
        currency: d.currency ?? p.currency,
        shop: d.shop ?? p.shop,
        warranty_end: warrantyEnd,
      }));
    } catch (e: any) {
      alert(e.message);
    }
    setBusy("");
  }

  async function save() {
    if (!f.name) return alert(props.isToolbox ? "Give the toolbox a name" : "Give the item a name");
    setBusy("Saving...");
    try {
      const supabase = supabaseBrowser();
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth.user!.id;

      const photoPaths: string[] = [];
      for (const p of photos) photoPaths.push(await uploadPhoto(props.householdId, await shrinkImage(p, STORED_PHOTO)));

      let boxId = f.box_id || null;
      if (!boxId && newBox.trim()) {
        let boxPath: string | null = null;
        if (boxPhoto) boxPath = await uploadPhoto(props.householdId, await shrinkImage(boxPhoto, STORED_PHOTO));
        const { data: b, error: be } = await supabase
          .from("boxes")
          .insert({
            household_id: props.householdId,
            space_id: props.spaceId,
            label: newBox.trim(),
            photo_path: boxPath,
            created_by: userId,
          })
          .select()
          .single();
        if (be) throw be;
        boxId = b?.id ?? null;
      }

      const { data: item, error } = await supabase
        .from("items")
        .insert({
          household_id: props.householdId,
          space_id: props.spaceId,
          parent_id: props.parentId ?? null,
          is_assembly: !!props.isAssembly || !!props.isToolbox,
          name: f.name,
          brand: f.brand || null,
          model: f.model || null,
          serial_number: f.serial_number || null,
          category_id: f.category_id || null,
          box_id: boxId,
          specs: f.specs ?? {},
          notes: f.notes || null,
          purchase_date: f.purchase_date || null,
          purchase_price: f.purchase_price === "" ? null : Number(f.purchase_price),
          currency: f.currency,
          shop: f.shop || null,
          warranty_end: f.warranty_end || null,
          asset_tag: f.asset_tag || null,
          supplier_name: f.supplier_name || null,
          photo_paths: photoPaths,
          created_by: userId,
        })
        .select()
        .single();
      if (error || !item) throw error ?? new Error("Could not save");

      // Each tool becomes its own item under the toolbox.
      // Tools share the toolbox's purchase date, shop, warranty and category.
      const toolRows = tools
        .filter((t) => t.name.trim())
        .map((t) => ({
          household_id: props.householdId,
          space_id: props.spaceId,
          parent_id: item.id,
          is_assembly: false,
          name: t.name.trim(),
          brand: t.brand || f.brand || null,
          category_id: f.category_id || null,
          specs: {
            ...(t.type ? { Type: t.type } : {}),
            ...(t.size ? { Size: t.size } : {}),
          },
          purchase_date: f.purchase_date || null,
          currency: f.currency,
          shop: f.shop || null,
          warranty_end: f.warranty_end || null,
          supplier_name: f.supplier_name || null,
          created_by: userId,
        }));
      if (props.isToolbox && toolRows.length) {
        const { error: te } = await supabase.from("items").insert(toolRows);
        if (te) throw te;
      }

      if (billFile) {
        const billPath = await uploadPhoto(props.householdId, await shrinkImage(billFile, STORED_BILL));
        await supabase.from("bills").insert({
          household_id: props.householdId,
          item_id: item.id,
          photo_path: billPath,
          bill_date: f.purchase_date || null,
          amount: f.purchase_price === "" ? null : Number(f.purchase_price),
          currency: f.currency,
          warranty_terms: bill?.warranty_terms ?? null,
          raw_extract: bill,
        });
      }
      location.href = props.redirectTo ?? `/items/${item.id}`;
    } catch (e: any) {
      setBusy("");
      alert(e.message ?? "Could not save");
    }
  }

  const updateTool = (id: string, name: string) =>
    setTools((ts) => ts.map((t) => (t.id === id ? { ...t, name, uncertain: false } : t)));
  const removeTool = (id: string) => setTools((ts) => ts.filter((t) => t.id !== id));

  return (
    <div className="space-y-5">
      <section className="card space-y-3">
        <h2>
          {step()}. {props.isToolbox ? "Photos of the tools laid out" : "Photos of the item and its model sticker"}
        </h2>
        {props.isToolbox && (
          <p className="muted">
            Lay the tools flat in good light with the stamped sizes facing up. Five to eight tools per photo works
            best. Add as many photos as you need, one after another.
          </p>
        )}
        <input
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? []);
            setPhotos((prev) => [...prev, ...picked]);
            e.target.value = "";
          }}
        />
        {photos.length > 0 && (
          <p className="muted">
            {photos.length} photo{photos.length === 1 ? "" : "s"} added.{" "}
            <button type="button" className="underline" onClick={() => setPhotos([])}>
              Clear
            </button>
          </p>
        )}
        <button
          type="button"
          onClick={readPhotos}
          disabled={!photos.length || !!busy}
          className="btn-primary"
        >
          {props.isToolbox ? "Read tools" : "Read photos"}
        </button>
      </section>

      {props.isToolbox && (
        <section className="card space-y-3">
          <h2>
            {step()}. Tools found: {tools.length}
          </h2>
          {tools.length === 0 && (
            <p className="muted">Read your photos to list the tools, or add them by hand.</p>
          )}
          <ul className="space-y-3">
            {tools.map((t) => (
              <li key={t.id} className="space-y-1">
                <input
                  className="input"
                  value={t.name}
                  onChange={(e) => updateTool(t.id, e.target.value)}
                  aria-label="Tool name"
                />
                <div className="flex items-center justify-between">
                  {t.uncertain ? (
                    <span className="label-tag">Check the size</span>
                  ) : (
                    <span />
                  )}
                  <button type="button" onClick={() => removeTool(t.id)} className="text-sm font-medium text-red-700 dark:text-red-400">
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
              setTools((ts) => [...ts, { id: newId(), name: "", type: "", size: "", brand: "", uncertain: false }])
            }
          >
            Add a tool by hand
          </button>
        </section>
      )}

      <section className="card space-y-3">
        <h2>
          {step()}. {props.isToolbox ? "Photo of the toolbox bill (optional)" : "Photo of the bill (optional)"}
        </h2>
        <input
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => setBillFile(e.target.files?.[0] ?? null)}
        />
        <button
          type="button"
          onClick={readBillPhoto}
          disabled={!billFile || !!busy}
          className="btn-primary"
        >
          Read bill
        </button>
      </section>

      {busy && <p className="muted">{busy}</p>}

      <section className="space-y-2">
        <h2>
          {step()}. {props.isToolbox ? "Toolbox details" : "Check the details"}
        </h2>
        <input
          className="input"
          placeholder={props.isToolbox ? "Toolbox name, e.g. Red toolbox, bay 2" : "Name"}
          value={f.name}
          onChange={(e) => set("name", e.target.value)}
        />
        <input className="input" placeholder="Brand" value={f.brand} onChange={(e) => set("brand", e.target.value)} />
        {!props.isToolbox && (
          <>
            <input className="input" placeholder="Model" value={f.model} onChange={(e) => set("model", e.target.value)} />
            <input
              className="input"
              placeholder="Serial number"
              value={f.serial_number}
              onChange={(e) => set("serial_number", e.target.value)}
            />
          </>
        )}
        <select className="input" value={f.category_id} onChange={(e) => set("category_id", e.target.value)}>
          <option value="">Category</option>
          {props.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <label className="muted block">Purchase date</label>
        <input
          className="input"
          type="date"
          value={f.purchase_date}
          onChange={(e) => set("purchase_date", e.target.value)}
        />
        <div className="flex gap-2">
          <input
            className="input"
            type="number"
            step="0.01"
            placeholder={props.isToolbox ? "Price of the whole toolbox" : "Price"}
            value={f.purchase_price}
            onChange={(e) => set("purchase_price", e.target.value)}
          />
          <select className="input" value={f.currency} onChange={(e) => set("currency", e.target.value)}>
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <input className="input" placeholder="Shop" value={f.shop} onChange={(e) => set("shop", e.target.value)} />
        <label className="muted block">Warranty ends</label>
        <input
          className="input"
          type="date"
          value={f.warranty_end}
          onChange={(e) => set("warranty_end", e.target.value)}
        />
        {props.isBusiness && (
          <>
            <input
              className="input"
              placeholder="Asset tag"
              value={f.asset_tag}
              onChange={(e) => set("asset_tag", e.target.value)}
            />
            <input
              className="input"
              placeholder="Supplier name"
              value={f.supplier_name}
              onChange={(e) => set("supplier_name", e.target.value)}
            />
          </>
        )}
        {Object.keys(f.specs ?? {}).length > 0 && (
          <div className="card space-y-1 text-sm">
            <div className="font-medium">Specs found</div>
            {Object.entries(f.specs).map(([k, v]) => (
              <div key={k}>
                {k}: {String(v)}
              </div>
            ))}
          </div>
        )}
      </section>

      {!props.parentId && (
        <section className="card space-y-2">
          <h2>{step()}. Which box or place is it stored in?</h2>
          <select className="input" value={f.box_id} onChange={(e) => set("box_id", e.target.value)}>
            <option value="">Pick an existing box</option>
            {props.boxes.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
          <p className="muted">Or create a new box and photograph it:</p>
          <input
            className="input"
            placeholder="New box name or number"
            value={newBox}
            onChange={(e) => setNewBox(e.target.value)}
          />
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => setBoxPhoto(e.target.files?.[0] ?? null)}
          />
        </section>
      )}

      <button type="button" onClick={save} disabled={!!busy} className="btn-save">
        {props.isToolbox ? `Save toolbox with ${tools.filter((t) => t.name.trim()).length} tools` : "Save item"}
      </button>
    </div>
  );
}
