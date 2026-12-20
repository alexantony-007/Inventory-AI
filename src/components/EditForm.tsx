"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { CURRENCIES } from "@/lib/constants";

export default function EditForm({ item, cats, boxes }: { item: any; cats: any[]; boxes: any[] }) {
  const [f, setF] = useState<any>({
    name: item.name ?? "",
    brand: item.brand ?? "",
    model: item.model ?? "",
    serial_number: item.serial_number ?? "",
    category_id: item.category_id ?? "",
    box_id: item.box_id ?? "",
    purchase_date: item.purchase_date ?? "",
    purchase_price: item.purchase_price ?? "",
    currency: item.currency ?? "AED",
    shop: item.shop ?? "",
    warranty_end: item.warranty_end ?? "",
    asset_tag: item.asset_tag ?? "",
    supplier_name: item.supplier_name ?? "",
    notes: item.notes ?? "",
  });
  const set = (k: string, v: any) => setF((p: any) => ({ ...p, [k]: v }));

  async function save() {
    const { error } = await supabaseBrowser()
      .from("items")
      .update({
        name: f.name,
        brand: f.brand || null,
        model: f.model || null,
        serial_number: f.serial_number || null,
        category_id: f.category_id || null,
        box_id: f.box_id || null,
        purchase_date: f.purchase_date || null,
        purchase_price: f.purchase_price === "" ? null : Number(f.purchase_price),
        currency: f.currency,
        shop: f.shop || null,
        warranty_end: f.warranty_end || null,
        asset_tag: f.asset_tag || null,
        supplier_name: f.supplier_name || null,
        notes: f.notes || null,
      })
      .eq("id", item.id);
    if (error) return alert(error.message);
    location.href = `/items/${item.parent_id ?? item.id}`;
  }

  return (
    <div className="space-y-2">
      <input className="input" placeholder="Name" value={f.name} onChange={(e) => set("name", e.target.value)} />
      <input className="input" placeholder="Brand" value={f.brand} onChange={(e) => set("brand", e.target.value)} />
      <input className="input" placeholder="Model" value={f.model} onChange={(e) => set("model", e.target.value)} />
      <input
        className="input"
        placeholder="Serial number"
        value={f.serial_number}
        onChange={(e) => set("serial_number", e.target.value)}
      />
      <select className="input" value={f.category_id} onChange={(e) => set("category_id", e.target.value)}>
        <option value="">Category</option>
        {cats.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      {!item.parent_id && (
        <select className="input" value={f.box_id} onChange={(e) => set("box_id", e.target.value)}>
          <option value="">No box</option>
          {boxes.map((b) => (
            <option key={b.id} value={b.id}>
              {b.label}
            </option>
          ))}
        </select>
      )}
      <label className="muted block">Purchase date</label>
      <input className="input" type="date" value={f.purchase_date} onChange={(e) => set("purchase_date", e.target.value)} />
      <div className="flex gap-2">
        <input
          className="input"
          type="number"
          step="0.01"
          placeholder="Price"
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
      <input className="input" type="date" value={f.warranty_end} onChange={(e) => set("warranty_end", e.target.value)} />
      <input className="input" placeholder="Asset tag" value={f.asset_tag} onChange={(e) => set("asset_tag", e.target.value)} />
      <input
        className="input"
        placeholder="Supplier name"
        value={f.supplier_name}
        onChange={(e) => set("supplier_name", e.target.value)}
      />
      <textarea className="input" placeholder="Notes" value={f.notes} onChange={(e) => set("notes", e.target.value)} />
      <button onClick={save} className="btn-save">
        Save changes
      </button>
    </div>
  );
}
