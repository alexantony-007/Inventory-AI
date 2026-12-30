import Link from "next/link";
import { notFound } from "next/navigation";
import BoxItems from "@/components/BoxItems";
import Chevron from "@/components/Chevron";
import PhotoGrid from "@/components/PhotoGrid";
import { requireHousehold } from "@/lib/household";

export default async function BoxPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, role, householdId } = await requireHousehold();

  const { data: box } = await supabase.from("boxes").select("*").eq("id", id).maybeSingle();
  if (!box) notFound();

  const { data } = await supabase
    .from("items")
    .select("id, name, brand, model")
    .eq("box_id", id)
    .order("name");
  const items: any[] = data ?? [];

  // Only the owner can rename, move or delete. Members can look.
  if (role === "owner") {
    const { data: others } = await supabase
      .from("boxes")
      .select("id, label")
      .eq("household_id", householdId)
      .neq("id", id)
      .order("label");
    return (
      <main className="page">
        {box.photo_path && <PhotoGrid paths={[box.photo_path]} />}
        <BoxItems box={{ id: box.id, label: box.label }} items={items} otherBoxes={others ?? []} />
      </main>
    );
  }

  return (
    <main className="page">
      <div>
        <span className="label-tag">Box</span>
        <h1 className="mt-2">{box.label}</h1>
      </div>
      {box.photo_path && <PhotoGrid paths={[box.photo_path]} />}
      <ul>
        {items.map((i) => (
          <li key={i.id}>
            <Link href={`/items/${i.id}`} className="list-row">
              <span>
                <span className="block font-medium">{i.name}</span>
                <span className="muted">{[i.brand, i.model].filter(Boolean).join(" ")}</span>
              </span>
              <Chevron />
            </Link>
          </li>
        ))}
        {!items.length && <li className="py-3 muted">Nothing in this box yet.</li>}
      </ul>
      <p className="muted">Only the owner can rename, move or delete boxes.</p>
    </main>
  );
}
