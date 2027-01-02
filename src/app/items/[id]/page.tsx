import Link from "next/link";
import { notFound } from "next/navigation";
import ItemDetails from "@/components/ItemDetails";
import DeleteButton from "@/components/DeleteButton";
import { requireHousehold } from "@/lib/household";

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, role } = await requireHousehold();

  const { data } = await supabase
    .from("items")
    .select("*, boxes(id, label), categories(name), bills(*)")
    .eq("id", id)
    .maybeSingle();
  const item: any = data;
  if (!item) notFound();
  if (item.specs?.wardrobe?.owner_id) {
    const { data: person } = await supabase.from("people").select("name").eq("id", item.specs.wardrobe.owner_id).maybeSingle();
    item.owner_name = person?.name ?? null;
  }

  const { data: partsData } = await supabase
    .from("items")
    .select("*, categories(name), bills(*)")
    .eq("parent_id", id)
    .order("created_at");
  const parts: any[] = partsData ?? [];

  const total = parts.reduce((s, p) => s + Number(p.purchase_price ?? 0), 0);
  const isOwner = role === "owner";

  return (
    <main className="page">
      <h1>{item.name}</h1>

      {item.boxes && (
        <Link href={`/boxes/${item.boxes.id}`} className="card block">
          Stored in box <span className="label-tag ml-1">{item.boxes.label}</span>
        </Link>
      )}

      <ItemDetails item={item} />

      {item.is_assembly && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2>Components</h2>
            <Link href={`/items/${id}/add-part`} className="text-sm underline">
              Add component
            </Link>
          </div>
          {total > 0 && (
            <p className="muted">
              Components total: {total.toFixed(2)} {item.currency}
            </p>
          )}
          {parts.map((p) => (
            <details key={p.id} className="card">
              <summary className="cursor-pointer font-medium">
                {p.name}
                {p.purchase_date ? ` · ${p.purchase_date}` : ""}
              </summary>
              <div className="mt-3 space-y-3">
                <ItemDetails item={p} />
                {isOwner && (
                  <div className="flex gap-2">
                    <Link href={`/items/${p.id}/edit`} className="btn-small">
                      Edit
                    </Link>
                    <DeleteButton id={p.id} back={`/items/${id}`} />
                  </div>
                )}
              </div>
            </details>
          ))}
          {!parts.length && <p className="muted">No components yet.</p>}
        </section>
      )}

      {isOwner ? (
        <div className="flex gap-2">
          <Link href={`/items/${id}/edit`} className="btn-outline">
            Edit
          </Link>
          <DeleteButton id={id} back="/items" />
        </div>
      ) : (
        <p className="muted">Only the owner can edit or delete items.</p>
      )}
    </main>
  );
}
