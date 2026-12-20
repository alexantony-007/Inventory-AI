import Link from "next/link";
import Nav from "@/components/Nav";
import { requireHousehold } from "@/lib/household";

export default async function Items({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const { supabase, householdId } = await requireHousehold();

  const { data } = await supabase
    .from("items")
    .select("id, name, brand, model, boxes(label)")
    .eq("household_id", householdId)
    .is("parent_id", null)
    .order("name");

  const needle = (q ?? "").toLowerCase();
  const list = ((data ?? []) as any[]).filter(
    (i) =>
      !needle ||
      [i.name, i.brand, i.model, i.boxes?.label].filter(Boolean).join(" ").toLowerCase().includes(needle)
  );

  return (
    <main className="page">
      <h1>Items</h1>
      <form className="flex gap-2">
        <input name="q" defaultValue={q} placeholder="Search by name, model or box" className="input" />
        <button className="btn-primary !w-auto">Search</button>
      </form>
      <ul className="divide-y divide-line">
        {list.map((i) => (
          <li key={i.id}>
            <Link href={`/items/${i.id}`} className="block py-3">
              <div className="font-medium">{i.name}</div>
              <div className="muted">
                {[i.brand, i.model].filter(Boolean).join(" ")}
                {i.boxes?.label ? ` · In box: ${i.boxes.label}` : " · No box yet"}
              </div>
            </Link>
          </li>
        ))}
        {!list.length && <li className="py-3 muted">No items found.</li>}
      </ul>
      <Nav />
    </main>
  );
}
