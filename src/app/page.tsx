import Link from "next/link";
import Nav from "@/components/Nav";
import { requireHousehold } from "@/lib/household";

export default async function Dashboard() {
  const { supabase, user, role, household, householdId } = await requireHousehold();

  let mineQuery = supabase
    .from("items")
    .select("id, name, brand, model, boxes(label)")
    .eq("household_id", householdId)
    .is("parent_id", null)
    .order("created_at", { ascending: false })
    .limit(20);
  if (role !== "owner") mineQuery = mineQuery.eq("created_by", user.id);
  const { data: items } = await mineQuery;

  const today = new Date().toISOString().slice(0, 10);
  const soon = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);
  const { data: expiring } = await supabase
    .from("items")
    .select("id, name, warranty_end")
    .eq("household_id", householdId)
    .gte("warranty_end", today)
    .lte("warranty_end", soon)
    .order("warranty_end");

  const { count } = await supabase
    .from("items")
    .select("id", { count: "exact", head: true })
    .eq("household_id", householdId);

  return (
    <main className="page">
      <header>
        <h1>{household.name}</h1>
        <p className="muted">{count ?? 0} items in total</p>
      </header>

      <form action="/items" className="flex gap-2">
        <input name="q" placeholder="Search items or boxes" className="input" />
        <button className="btn-primary !w-auto">Search</button>
      </form>

      <section className="space-y-2">
        <h2>Warranties ending in 60 days</h2>
        {expiring?.length ? (
          <ul className="space-y-1">
            {expiring.map((i: any) => (
              <li key={i.id}>
                <Link href={`/items/${i.id}`} className="underline">
                  {i.name}
                </Link>
                <span className="muted"> ends {i.warranty_end}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Nothing expiring soon.</p>
        )}
      </section>

      <section className="space-y-2">
        <h2>{role === "owner" ? "Recently added" : "Items you added"}</h2>
        {items?.length ? (
          <ul className="divide-y divide-line">
            {items.map((i: any) => (
              <li key={i.id}>
                <Link href={`/items/${i.id}`} className="block py-3">
                  <div className="font-medium">{i.name}</div>
                  <div className="muted">
                    {[i.brand, i.model].filter(Boolean).join(" ")}
                    {i.boxes?.label ? ` · Box: ${i.boxes.label}` : ""}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">
            Nothing here yet. <Link href="/items/new" className="underline">Add your first item</Link>.
          </p>
        )}
      </section>
      <Nav />
    </main>
  );
}
