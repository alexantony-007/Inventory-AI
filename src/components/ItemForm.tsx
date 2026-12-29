"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import {
  uploadPhoto,
  shrinkImage,
  fileToDataUrl,
  READ_COPY,
  TOOL_AI_COPY,
  compressToTarget,
  TARGET,
} from "@/lib/storage";
import { CURRENCIES } from "@/lib/constants";
import { removeBackground } from "@/lib/bgremove";
import PicThumb, { type Pic, type Kind } from "./PicThumb";

type Opt = { id: string; label: string };
type Tool = { id: string; name: string; type: string; size: string; brand: string; uncertain: boolean };

const newId = () => Math.random().toString(36).slice(2);
// Bills and order pages are kept as the bill. A product page is only read for information.
const isBillKind = (k: Kind) => k === "bill" || k === "order" || k === "screenshot";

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
  const [photos, setPhotos] = useState<Pic[]>([]);
  const [billFile, setBillFile] = useState<File | null>(null);
  const [boxPhoto, setBoxPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState("");
  const [read, setRead] = useState(false);
  const [pending, setPending] = useState<{ guess: string | null } | null>(null);
  const [askType, setAskType] = useState(false);
  const [typed, setTyped] = useState("");
  const [serialCheck, setSerialCheck] = useState(false);
  const [webSources, setWebSources] = useState<string[]>([]);
  const [webNote, setWebNote] = useState("");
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

  // After reading a sticker, highlight what the sticker could not give us.
  const flag = (isMissing: boolean) => (read && isMissing ? " !border-2 !border-tape" : "");
  const missing: string[] = [];
  if (read && !props.isToolbox) {
    if (!f.name) missing.push("Name");
    if (!f.brand) missing.push("Brand");
    if (!f.model) missing.push("Model");
    if (!f.serial_number) missing.push("Serial number");
    if (!f.category_id) missing.push("Category");
    if (!f.purchase_date) missing.push("Purchase date");
    if (f.purchase_price === "") missing.push("Price");
    if (!f.warranty_end) missing.push("Warranty end date");
    if (!props.parentId && !f.box_id && !newBox.trim()) missing.push("Box");
  }
  const billInfoMissing = missing.some((m) => ["Purchase date", "Price", "Warranty end date"].includes(m));

  let stepNo = 0;
  const step = () => ++stepNo;

  async function readPhotos() {
    if (!photos.length) return;
    setBusy("Reading photos...");
    setWebNote("");
    try {
      if (props.isToolbox) {
        // Read the photos in batches of 4 so each request stays small
        const found: Tool[] = [];
        let boxName: string | null = null;
        for (let i = 0; i < photos.length; i += 4) {
          setBusy(`Reading tools, photos ${i + 1} to ${Math.min(i + 4, photos.length)} of ${photos.length}...`);
          const batch = photos.slice(i, i + 4).map((p) => p.file);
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
        // Up to 6 photos are read together. Claude says which is the item, the sticker or the bill.
        const sent = photos.slice(0, 6);
        const images = await Promise.all(sent.map(async (p) => fileToDataUrl(await shrinkImage(p.file, READ_COPY))));
        const res = await fetch("/api/read-photos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            images,
            categories: props.categories.map((c) => c.label),
            isBusiness: props.isBusiness,
          }),
        });
        const d = await res.json();
        if (!res.ok) throw new Error(d.error ?? "Could not read the photos");

        const kinds = new Map<string, Kind>();
        sent.forEach((p, i) => {
          const k = d.photo_kinds?.[i];
          kinds.set(p.id, ["object", "sticker", "bill", "order", "product", "screenshot"].includes(k) ? (k as Kind) : "other");
        });
        const billPic = sent.find((p) => isBillKind(kinds.get(p.id)!));
        setPhotos((prev) =>
          prev
            .filter((p) => !(billPic && p.id === billPic.id))
            .map((p) => (kinds.has(p.id) ? { ...p, kind: kinds.get(p.id)! } : p))
        );
        if (billPic) setBillFile(billPic.file);

        let guess: string | null = d.name ?? d.guess_name ?? null;
        let confident = !!d.name && d.confidence === "high";
        let specs: Record<string, any> = d.specs ?? {};
        let notes: string | null = d.notes ?? null;

        // Look up more details online
        if (d.brand && d.model) {
          setBusy("Looking up more details online...");
          try {
            const r2 = await fetch("/api/lookup-specs", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ brand: d.brand, model: d.model, productType: d.product_type ?? "" }),
            });
            const w = await r2.json();
            if (r2.ok && w.found) {
              specs = { ...(w.specs ?? {}), ...specs }; // printed values win over web values
              if (w.matched_name) {
                guess = w.matched_name;
                confident = true; // the page matched this exact model
              }
              if (w.source_url) setWebSources([w.source_url]);
              const extra: string[] = [];
              if (w.source_url) extra.push(`More specs found online (please check them): ${w.source_url}`);
              if (w.warranty_note) extra.push(`Standard warranty from the maker (check your own bill): ${w.warranty_note}`);
              if (extra.length) notes = `${notes ? notes + "\n" : ""}${extra.join("\n")}`;
            } else if (!r2.ok) {
              setWebNote(w.error ?? "Online lookup was not available.");
            } else {
              setWebNote("I could not find this exact model online.");
            }
          } catch {
            setWebNote("Online lookup was not available.");
          }
        }

        const cat = props.categories.find((c) => c.label === d.category);
        setF((p: any) => ({
          ...p,
          brand: d.brand ?? p.brand,
          model: d.model ?? p.model,
          serial_number: d.serial_number ?? p.serial_number,
          category_id: cat?.id ?? p.category_id,
          specs: { ...p.specs, ...specs },
          notes: notes ?? p.notes,
        }));
        setSerialCheck(!!d.serial_number && !!d.serial_uncertain);

        // Only fill the name when sure. Otherwise ask the person.
        if (guess && confident) {
          setF((p: any) => ({ ...p, name: guess }));
          setPending(null);
        } else {
          setPending({ guess });
        }
        setAskType(false);
        setRead(true);

        // Clean the background of the item photos (on this phone), and read the bill if there was one
        const objectPics = sent.filter((p) => kinds.get(p.id) === "object");
        void (async () => {
          for (const p of objectPics) await cleanPhoto(p.id, p.file);
        })();
        sent
          .filter((p) => !isBillKind(kinds.get(p.id)!) && kinds.get(p.id) !== "product")
          .forEach((p) => void prepare(p.id, p.file, kinds.get(p.id)!));
        if (billPic) await readBillFile(billPic.file);
      }
    } catch (e: any) {
      alert(e.message);
    }
    setBusy("");
  }

  async function readBillPhoto() {
    if (billFile) await readBillFile(billFile);
  }

  function cycleKind(p: Pic) {
    const order: Kind[] = ["object", "sticker", "bill", "order", "product", "other"];
    const next = order[(order.indexOf(p.kind) + 1) % order.length];
    setPhotos((prev) => prev.map((x) => (x.id === p.id ? { ...x, kind: next, stored: undefined } : x)));
    if (!isBillKind(next) && next !== "product") void prepare(p.id, p.file, next);
    if (next === "object" && !p.cutout && !p.cleaning) void cleanPhoto(p.id, p.file);
  }

  // Shrinks a photo to its size limit on this phone, before anything is uploaded.
  async function prepare(id: string, file: File, kind: Kind) {
    try {
      const target = kind === "sticker" ? TARGET.sticker : props.isToolbox ? TARGET.tools : TARGET.item;
      const stored = await compressToTarget(file, { maxBytes: target, maxSide: props.isToolbox ? 1400 : 1200 });
      setPhotos((prev) => prev.map((x) => (x.id === id && x.kind === kind ? { ...x, stored } : x)));
    } catch {
      // It will be shrunk again when saving
    }
  }

  // Removes the background on this phone. Nothing is uploaded. If it does not work, the original photo is kept.
  async function cleanPhoto(id: string, file: File) {
    setPhotos((prev) => prev.map((x) => (x.id === id ? { ...x, cleaning: true } : x)));
    try {
      const cut = await removeBackground(file);
      setPhotos((prev) =>
        prev.map((x) => (x.id === id ? { ...x, cutout: cut, useCutout: true, cleaning: false } : x))
      );
    } catch {
      setPhotos((prev) => prev.map((x) => (x.id === id ? { ...x, cleaning: false } : x)));
    }
  }

  async function readBillFile(file: File) {
    setBusy("Reading bill...");
    try {
      const image = await fileToDataUrl(await shrinkImage(file, { max: 2000, quality: 0.85 }));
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
        notes:
          d.order_number && !String(p.notes ?? "").includes(d.order_number)
            ? `${p.notes ? p.notes + "\n" : ""}Order number: ${d.order_number}`
            : p.notes,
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
      const billSource = billFile ?? photos.find((p) => isBillKind(p.kind))?.file ?? null;

      const photoPaths: string[] = [];
      // The item photo goes first, then the sticker. Bills are stored separately.
      const rank: Record<Kind, number> = { object: 0, sticker: 1, "": 2, other: 3, bill: 4, order: 4, product: 4, screenshot: 4 };
      const ordered = photos
        .filter((p) => !isBillKind(p.kind) && p.kind !== "product")
        .sort((a, b) => rank[a.kind] - rank[b.kind]);
      for (const p of ordered) {
        const target = p.kind === "sticker" ? TARGET.sticker : props.isToolbox ? TARGET.tools : TARGET.item;
        const ready =
          p.useCutout && p.cutout
            ? p.cutout.size <= target
              ? p.cutout
              : await compressToTarget(p.cutout, { maxBytes: target })
            : (p.stored ?? (await compressToTarget(p.file, { maxBytes: target, maxSide: props.isToolbox ? 1400 : 1200 })));
        photoPaths.push(await uploadPhoto(props.householdId, ready));
      }

      let boxId = f.box_id || null;
      if (!boxId && newBox.trim()) {
        let boxPath: string | null = null;
        if (boxPhoto) boxPath = await uploadPhoto(props.householdId, await compressToTarget(boxPhoto, { maxBytes: TARGET.item }));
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

      if (billSource) {
        const billPath = await uploadPhoto(
          props.householdId,
          await compressToTarget(billSource, { maxBytes: TARGET.bill, maxSide: 1600, minSide: 900, grayscale: true })
        );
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
          {step()}. {props.isToolbox ? "Photos of the tools laid out" : "Photos of the item, its sticker and the bill or a screenshot"}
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
            const picked = Array.from(e.target.files ?? []).map(
              (file): Pic => ({ id: newId(), file, kind: "", useCutout: false, cleaning: false })
            );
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
        {photos.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            {photos.map((p) => (
              <PicThumb
                key={p.id}
                pic={p}
                showKind={!props.isToolbox}
                onKind={() => cycleKind(p)}
                onRemove={() => setPhotos((prev) => prev.filter((x) => x.id !== p.id))}
                onToggleCut={() =>
                  setPhotos((prev) => prev.map((x) => (x.id === p.id ? { ...x, useCutout: !x.useCutout } : x)))
                }
              />
            ))}
          </div>
        )}
        {!props.isToolbox && (
          <p className="muted">
            Add the item, its sticker, the bill or a screenshot of an order or product page, in any order. I will work out which is which. Tap a label to change it.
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
          {step()}. {props.isToolbox ? "Photo of the toolbox bill (optional)" : "Bill (optional, if it was not in the photos above)"}
        </h2>
        <input
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => setBillFile(e.target.files?.[0] ?? null)}
        />
        {billFile && <p className="muted">A bill photo is attached.</p>}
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

      {pending && !busy && (
        <section className="card space-y-3 !border-2 !border-tape">
          {pending.guess && !askType ? (
            <>
              <h2>Is this right?</h2>
              <p>
                I think this is: <b>{pending.guess}</b>
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className="btn-save"
                  onClick={() => {
                    set("name", pending.guess);
                    setPending(null);
                  }}
                >
                  Yes
                </button>
                <button type="button" className="btn-outline" onClick={() => setAskType(true)}>
                  No
                </button>
              </div>
            </>
          ) : (
            <>
              <h2>What is this item?</h2>
              <p className="text-sm">
                {pending.guess ? "Okay, please tell me what it is." : "I could not tell from the photos."}
              </p>
              <input
                className="input"
                placeholder="For example: Samsung 27 inch monitor"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
              />
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  if (!typed.trim()) return;
                  set("name", typed.trim());
                  setPending(null);
                  setAskType(false);
                }}
              >
                Use this name
              </button>
            </>
          )}
        </section>
      )}

      {read && !busy && (webSources.length > 0 || webNote) && (
        <section className="card space-y-1 text-sm">
          {webSources.length > 0 ? (
            <>
              <div className="font-medium">More specs were found online</div>
              <p className="muted">They are added under Specs below. Please check them. Sources:</p>
              <ul className="space-y-1">
                {webSources.map((u) => (
                  <li key={u} className="break-all">
                    <a href={u} target="_blank" rel="noreferrer" className="underline">
                      {u}
                    </a>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="muted">{webNote}</p>
          )}
        </section>
      )}

      {missing.length > 0 && !busy && (
        <section className="card space-y-1 !border-2 !border-tape">
          <h2>Still needed</h2>
          <p className="text-sm">
            I filled in what is printed on the sticker. These are not on a sticker, so please add them below:{" "}
            <b>{missing.join(", ")}</b>.
          </p>
          {billInfoMissing && !billFile && (
            <p className="muted">Tip: a photo of the bill fills in the purchase date, price, shop and warranty for you.</p>
          )}
        </section>
      )}

      <section className="space-y-2">
        <h2>
          {step()}. {props.isToolbox ? "Toolbox details" : "Check the details"}
        </h2>
        <input
          className={"input" + flag(!f.name)}
          placeholder={props.isToolbox ? "Toolbox name, e.g. Red toolbox, bay 2" : "Name"}
          value={f.name}
          onChange={(e) => set("name", e.target.value)}
        />
        <input className={"input" + flag(!f.brand)} placeholder="Brand" value={f.brand} onChange={(e) => set("brand", e.target.value)} />
        {!props.isToolbox && (
          <>
            <input className={"input" + flag(!f.model)} placeholder="Model" value={f.model} onChange={(e) => set("model", e.target.value)} />
            <input
              className={"input" + flag(!f.serial_number || serialCheck)}
              placeholder="Serial number"
              value={f.serial_number}
              onChange={(e) => {
                set("serial_number", e.target.value);
                setSerialCheck(false);
              }}
            />
            {serialCheck && (
              <p className="text-sm font-medium">
                Part of this serial number was hard to read. Please check it against the sticker.
              </p>
            )}
          </>
        )}
        <select className={"input" + flag(!f.category_id)} value={f.category_id} onChange={(e) => set("category_id", e.target.value)}>
          <option value="">Category</option>
          {props.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <label className="muted block">Purchase date</label>
        <input
          className={"input" + flag(!f.purchase_date)}
          type="date"
          value={f.purchase_date}
          onChange={(e) => set("purchase_date", e.target.value)}
        />
        <div className="flex gap-2">
          <input
            className={"input" + flag(f.purchase_price === "")}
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
          className={"input" + flag(!f.warranty_end)}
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
          <select className={"input" + flag(!props.parentId && !f.box_id && !newBox.trim())} value={f.box_id} onChange={(e) => set("box_id", e.target.value)}>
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

      <button
        type="button"
        onClick={save}
        disabled={!!busy || photos.some((p) => p.cleaning)}
        className="btn-save"
      >
        {props.isToolbox ? `Save toolbox with ${tools.filter((t) => t.name.trim()).length} tools` : "Save item"}
      </button>
    </div>
  );
}
