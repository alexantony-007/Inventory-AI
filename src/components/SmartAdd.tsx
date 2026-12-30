"use client";
import { useState } from "react";
import { fileToDataUrl, shrinkImage } from "@/lib/storage";
import ItemForm from "./ItemForm";
import AssemblyBuilder from "./AssemblyBuilder";
import MultiItemScanner from "./MultiItemScanner";
import PhotoPicker from "./PhotoPicker";
import PicThumb, { type Pic } from "./PicThumb";

type Opt = { id: string; label: string };
type Stage = "pick" | "checking" | "choose" | "single" | "separate" | "assembled";

const newId = () => Math.random().toString(36).slice(2);

export default function SmartAdd(props: {
  householdId: string;
  isBusiness: boolean;
  defaultCurrency: string;
  categories: Opt[];
  boxes: Opt[];
  spaceId: string | null;
}) {
  const [stage, setStage] = useState<Stage>("pick");
  const [pics, setPics] = useState<Pic[]>([]);
  const [summary, setSummary] = useState("");
  const [likely, setLikely] = useState<"separate" | "assembled" | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");

  async function check() {
    if (!pics.length) return;
    setStage("checking");
    setError("");
    const list = pics.map((p) => p.file);
    setFiles(list);
    try {
      const urls: string[] = [];
      for (const f of list.slice(0, 8)) urls.push(await fileToDataUrl(await shrinkImage(f, { max: 1000, quality: 0.7 })));
      const res = await fetch("/api/triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ images: urls }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "Could not look at the photos");
      if ((Number(d.distinct_items) || 1) <= 1) {
        setStage("single");
      } else {
        setSummary(d.summary ?? `I can see about ${d.distinct_items} different items.`);
        setLikely(d.likely === "assembled" || d.likely === "separate" ? d.likely : null);
        setStage("choose");
      }
    } catch (e: any) {
      // If the quick look fails, let the person decide
      setError(e.message);
      setSummary("");
      setLikely(null);
      setStage("choose");
    }
  }

  const common = {
    householdId: props.householdId,
    isBusiness: props.isBusiness,
    defaultCurrency: props.defaultCurrency,
    categories: props.categories,
    boxes: props.boxes,
    spaceId: props.spaceId,
  };

  if (stage === "single")
    return (
      <div className="space-y-4">
        <Bar label="One item" onChange={() => setStage("choose")} />
        <ItemForm {...common} initialFiles={files} autoRead />
      </div>
    );
  if (stage === "separate")
    return (
      <div className="space-y-4">
        <Bar label="Separate items" onChange={() => setStage("choose")} />
        <MultiItemScanner {...common} initialFiles={files} autoRead />
      </div>
    );
  if (stage === "assembled")
    return (
      <div className="space-y-4">
        <Bar label="Parts of one assembled item" onChange={() => setStage("choose")} />
        <AssemblyBuilder {...common} initialFiles={files} autoRead />
      </div>
    );

  if (stage === "choose")
    return (
      <div className="space-y-4">
        <section className="card space-y-3">
          <h2>What are these photos of?</h2>
          {summary && <p className="text-sm">{summary}</p>}
          {error && <p className="muted">I could not tell automatically ({error}). Please choose.</p>}
          <Choice
            title="Separate items"
            text="Each one is saved on its own. For example books on a shelf, tools, or five Wi-Fi access points lined up."
            recommended={likely === "separate"}
            onClick={() => setStage("separate")}
          />
          <Choice
            title="Parts of one assembled item"
            text="Together they make one thing. For example the parts and bills of a custom PC."
            recommended={likely === "assembled"}
            onClick={() => setStage("assembled")}
          />
          <Choice
            title="Just one item"
            text="It is one thing, shown from different sides or with its sticker and bill."
            onClick={() => setStage("single")}
          />
        </section>
        <button type="button" className="text-sm underline" onClick={() => setStage("pick")}>
          Change the photos
        </button>
      </div>
    );

  return (
    <div className="space-y-4">
      <section className="card space-y-3">
        <h2>Add photos</h2>
        <p className="muted">
          Photograph an item, its sticker with the serial number, and the bill. Or photograph many items together, or all
          the parts of something you built. I will work out which it is and read the details for you.
        </p>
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
        <button type="button" onClick={check} disabled={!pics.length || stage === "checking"} className="btn-primary">
          {stage === "checking" ? "Looking at the photos..." : "Continue"}
        </button>
      </section>
      <button
        type="button"
        className="text-sm underline"
        onClick={() => {
          setFiles([]);
          setStage("single");
        }}
      >
        Enter the details by hand instead
      </button>
    </div>
  );
}

function Bar({ label, onChange }: { label: string; onChange: () => void }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-line bg-surface px-3 py-2 text-sm">
      <span>
        Adding: <b>{label}</b>
      </span>
      <button type="button" className="min-h-11 px-2 font-medium underline" onClick={onChange}>
        Change
      </button>
    </div>
  );
}

function Choice(p: { title: string; text: string; recommended?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={p.onClick}
      className={`w-full rounded-xl border bg-surface p-3 text-left transition-transform active:scale-[0.99] ${
        p.recommended ? "border-2 border-tape" : "border-line"
      }`}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="font-medium">{p.title}</span>
        {p.recommended && <span className="label-tag !text-xs">Looks like this</span>}
      </span>
      <span className="muted mt-1 block">{p.text}</span>
    </button>
  );
}
