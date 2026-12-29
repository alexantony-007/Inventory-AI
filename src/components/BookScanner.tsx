"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { uploadPhoto, fileToDataUrl, shrinkImage, compressToTarget, TARGET, TOOL_AI_COPY } from "@/lib/storage";
import PicThumb, { type Pic } from "./PicThumb";

type Opt = { id: string; label: string };
type Book = { id: string; title: string; author: string; isbn: string; uncertain: boolean; photoIdx: number };

const newId = () => Math.random().toString(36).slice(2);
const titleKey = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export default function BookScanner(props: {
  householdId: string;
  categories: Opt[];
  boxes: Opt[];
  spaceId: string | null;
}) {
  const [pics, setPics] = useState<Pic[]>([]);
  const [readFiles, setReadFiles] = useState<File[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [unreadable, setUnreadable] = useState(0);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState("");
  const [keepPhotos, setKeepPhotos] = useState(true);
  const [boxId, setBoxId] = useState("");
  const [newBox, setNewBox] = useState("");

  const upd = (id: string, patch: Partial<Book>) =>
    setBooks((bs) => bs.map((b) => (b.id === id ? { ...b, ...patch } : b)));

  async function readAll() {
    if (!pics.length) return;
    setBusy("Getting the photos ready...");
    try {
      const files = pics.map((p) => p.file);
      const urls: string[] = [];
      for (const f of files) urls.push(await fileToDataUrl(await shrinkImage(f, TOOL_AI_COPY)));

      const found: Book[] = [];
      const seen = new Map<string, number>(); // title -> position in "found"
      let skipped = 0;
      for (let i = 0; i < urls.length; i += 3) {
        setBusy(`Reading photos ${i + 1} to ${Math.min(i + 3, urls.length)} of ${urls.length}...`);
        const res = await fetch("/api/read-books", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ images: urls.slice(i, i + 3), start: i }),
        });
        const d = await res.json();
        if (!res.ok) throw new Error(d.error ?? "Could not read the books");
        skipped += Number(d.unreadable_count) || 0;
        for (const b of d.books ?? []) {
          if (!b.title) continue;
          const book: Book = {
            id: newId(),
            title: String(b.title),
            author: b.author ?? "",
            isbn: b.isbn ?? "",
            uncertain: !!b.uncertain,
            photoIdx: Number.isInteger(b.photo_index) && b.photo_index >= 0 && b.photo_index < files.length ? b.photo_index : i,
          };
          // The same book can show up in two overlapping photos from different batches.
          // Keep one, and prefer the reading that was clearer. Two copies in the same batch are both kept.
          const k = titleKey(book.title);
          const at = seen.get(k);
          if (at !== undefined && Math.floor(found[at].photoIdx / 3) !== Math.floor(book.photoIdx / 3)) {
            if (found[at].uncertain && !book.uncertain) found[at] = { ...book, id: found[at].id };
            continue;
          }
          if (at === undefined) seen.set(k, found.length);
          found.push(book);
        }
      }
      setReadFiles(files);
      setBooks(found);
      setUnreadable(skipped);
      setDone(true);
    } catch (e: any) {
      alert(e.message);
    }
    setBusy("");
  }

  async function save() {
    const list = books.filter((b) => b.title.trim());
    if (!list.length) return alert("There are no books to save");
    setBusy("Saving...");
    try {
      const supabase = supabaseBrowser();
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth.user!.id;
      const hid = props.householdId;

      // A "Books" category is created the first time
      let categoryId = props.categories.find((c) => c.label.toLowerCase() === "books")?.id ?? null;
      if (!categoryId) {
        const { data: c } = await supabase
          .from("categories")
          .insert({ household_id: hid, name: "Books", in_erpnext: false })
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

      // Each photo is shrunk and uploaded once, even if many books were in it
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
      for (const b of list) {
        rows.push({
          household_id: hid,
          space_id: props.spaceId,
          is_assembly: false,
          name: b.title.trim(),
          brand: b.author.trim() || null,
          category_id: categoryId,
          box_id: bId,
          specs: b.isbn ? { ISBN: b.isbn } : {},
          photo_paths: await photoFor(b.photoIdx),
          created_by: userId,
        });
      }
      for (let i = 0; i < rows.length; i += 100) {
        setBusy(`Saving books ${i + 1} to ${Math.min(i + 100, rows.length)} of ${rows.length}...`);
        const { error } = await supabase.from("items").insert(rows.slice(i, i + 100));
        if (error) throw error;
      }
      location.href = bId ? `/boxes/${bId}` : "/items";
    } catch (e: any) {
      setBusy("");
      alert(e.message ?? "Could not save");
    }
  }

  return (
    <div className="space-y-5">
      <section className="card space-y-3">
        <h2>1. Photos of your books</h2>
        <p className="muted">
          Photograph shelves or stacks with the spines facing you, in good light. About 15 to 25 books per photo reads
          best. Every book is saved as its own item.
        </p>
        {!done && (
          <>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => {
                const picked = Array.from(e.target.files ?? []).map(
                  (file): Pic => ({ id: newId(), file, kind: "", useCutout: false, cleaning: false })
                );
                setPics((prev) => [...prev, ...picked]);
                e.target.value = "";
              }}
            />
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
            <button type="button" onClick={readAll} disabled={!pics.length || !!busy} className="btn-primary">
              Read the books
            </button>
          </>
        )}
        {done && (
          <p className="muted">
            {readFiles.length} photos were read.{" "}
            <button
              type="button"
              className="underline"
              onClick={() => {
                setPics([]);
                setBooks([]);
                setReadFiles([]);
                setDone(false);
              }}
            >
              Start over
            </button>
          </p>
        )}
      </section>

      {busy && <p className="muted">{busy}</p>}

      {done && (
        <section className="space-y-3">
          <h2>2. Books found: {books.length}</h2>
          {unreadable > 0 && (
            <p className="card text-sm">
              {unreadable} more book{unreadable === 1 ? "" : "s"} could not be read. Try a closer photo of that part of
              the shelf, or add them by hand.
            </p>
          )}
          {books.length === 0 && <p className="muted">I could not find any books. Try a closer, brighter photo.</p>}
          <ul className="space-y-2">
            {books.map((b) => (
              <li key={b.id} className="card space-y-2">
                <input
                  className="input"
                  placeholder="Title"
                  value={b.title}
                  onChange={(e) => upd(b.id, { title: e.target.value, uncertain: false })}
                />
                <input
                  className="input"
                  placeholder="Author"
                  value={b.author}
                  onChange={(e) => upd(b.id, { author: e.target.value })}
                />
                <div className="flex items-center justify-between">
                  {b.uncertain ? <span className="label-tag">Please check</span> : <span />}
                  <button
                    type="button"
                    className="min-h-11 px-2 text-sm font-medium text-red-700 dark:text-red-400"
                    onClick={() => setBooks((bs) => bs.filter((x) => x.id !== b.id))}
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
              setBooks((bs) => [...bs, { id: newId(), title: "", author: "", isbn: "", uncertain: false, photoIdx: 0 }])
            }
          >
            Add a book by hand
          </button>
        </section>
      )}

      {done && (
        <section className="card space-y-2">
          <h2>3. Where they are</h2>
          <select className="input" value={boxId} onChange={(e) => setBoxId(e.target.value)}>
            <option value="">Shelf or box (optional)</option>
            {props.boxes.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
          <input
            className="input"
            placeholder="Or a new shelf or box, e.g. Living room shelf 2"
            value={newBox}
            onChange={(e) => setNewBox(e.target.value)}
          />
          <label className="flex min-h-12 items-center gap-3">
            <input type="checkbox" checked={keepPhotos} onChange={(e) => setKeepPhotos(e.target.checked)} />
            <span className="text-sm">Keep the shelf photos with each book (one small photo is stored per shelf)</span>
          </label>
        </section>
      )}

      {done && books.length > 0 && (
        <button type="button" onClick={save} disabled={!!busy} className="btn-save">
          Save {books.filter((b) => b.title.trim()).length} books
        </button>
      )}
    </div>
  );
}
