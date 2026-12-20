import Link from "next/link";
import { notFound } from "next/navigation";
import Nav from "@/components/Nav";
import PhotoGrid from "@/components/PhotoGrid";
import { requireHousehold } from "@/lib/household";

export default async function BoxPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireHousehold();

  const { data: box } = await supabase.from("boxes").select("*").eq("id", id).maybeSingle();
  if (!box) notFound();

  const { data } = await supabase
    .from("items")
    .select("id, name, brand, model")
    .eq("box_id", id)
    .order("name");
  const items: any[] = data ?? [];

  return (
    <main className="page">
      <div>
        <span className="label-tag">Box</span>
        <h1 className="mt-2">{box.label}</h1>
      </div>
      {box.photo_path && <PhotoGrid paths={[box.photo_path]} />}
      <ul className="divide-y divide-line">
        {items.map((i) => (
          <li key={i.id}>
            <Link href={`/items/${i.id}`} className="block py-3">
              <div className="font-medium">{i.name}</div>
              <div className="muted">{[i.brand, i.model].filter(Boolean).join(" ")}</div>
            </Link>
          </li>
        ))}
        {!items.length && <li className="py-3 muted">Nothing in this box yet.</li>}
      </ul>
      <Nav />
    </main>
  );
}
