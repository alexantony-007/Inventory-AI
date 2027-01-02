"use client";
import { useEffect, useState } from "react";
import { signedUrls } from "@/lib/storage";
import { EVENTS, TYPE_ORDER, type Person } from "@/lib/wardrobe";

type Result = {
  outfits: { title: string; why: string; itemIds: string[] }[];
  note: string;
  items: { id: string; name: string; type: string; photo: string | null }[];
};

export default function OutfitMaker({ people }: { people: Person[] }) {
  const [who, setWho] = useState(people[0]?.id ?? "");
  const [event, setEvent] = useState("");
  const [res, setRes] = useState<Result | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (res) signedUrls(res.items.map((i) => i.photo).filter(Boolean) as string[]).then(setUrls);
  }, [res]);

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    setRes(null);
    const r = await fetch("/api/wardrobe/outfits", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ personId: who, event }),
    });
    const d = await r.json();
    setBusy(false);
    if (!r.ok) return setErr(d.error ?? "Something went wrong");
    setRes(d);
  }
  const byId = (id: string) => res!.items.find((i) => i.id === id);

  if (!people.length) return <p className="muted">Add a person to the wardrobe first.</p>;
  return (
    <div className="space-y-4">
      {people.length > 1 && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4">
          {people.map((p) => (
            <button
              key={p.id}
              onClick={() => setWho(p.id)}
              className={`shrink-0 min-h-11 rounded-full border px-4 text-sm font-medium ${
                who === p.id ? "border-tape bg-tape text-[#1C2530]" : "border-line bg-surface"
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>
      )}
      <form className="space-y-3" onSubmit={ask}>
        <input
          className="input"
          value={event}
          onChange={(e) => setEvent(e.target.value)}
          placeholder="Dinner with friends, warm evening"
          required
        />
        <div className="flex flex-wrap gap-2">
          {EVENTS.map((x) => (
            <button type="button" key={x} className="min-h-11 rounded-full border border-line bg-surface px-3 text-sm" onClick={() => setEvent(x)}>
              {x}
            </button>
          ))}
        </div>
        <button className="btn-save" disabled={busy || !who}>
          {busy ? "Choosing outfits..." : "Suggest outfits"}
        </button>
      </form>
      {err && <p className="text-sm font-medium text-red-700 dark:text-red-400">{err}</p>}
      {res?.note && <p className="muted">{res.note}</p>}
      {res?.outfits.map((o, n) => (
        <article key={n} className="card space-y-3">
          <h2>{o.title}</h2>
          <div className="grid grid-cols-3 gap-2">
            {o.itemIds
              .map(byId)
              .filter(Boolean)
              .sort((a, b) => TYPE_ORDER.indexOf(a!.type) - TYPE_ORDER.indexOf(b!.type))
              .map((i) => (
                <a key={i!.id} href={`/items/${i!.id}`} className="space-y-1">
                  <span className="flex aspect-square items-center justify-center rounded-lg bg-[#2F3038]">
                    {i!.photo && urls[i!.photo] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={urls[i!.photo]} alt={i!.name} className="max-h-full max-w-full object-contain" />
                    )}
                  </span>
                  <span className="muted block truncate !text-xs">{i!.name}</span>
                </a>
              ))}
          </div>
          <p className="text-sm">{o.why}</p>
        </article>
      ))}
    </div>
  );
}
