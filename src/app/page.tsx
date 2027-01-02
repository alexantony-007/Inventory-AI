import Link from "next/link";
import Chevron from "@/components/Chevron";
import Landing from "@/components/Landing";
import { requireHousehold } from "@/lib/household";
import { supabaseServer } from "@/lib/supabase/server";
import { approvalConfig } from "@/lib/access-rules";

export default async function Dashboard() {
  // Visitors who are not signed in see the public page, unless the owner switched it off
  const visitor = await (await supabaseServer()).auth.getUser();
  if (!visitor.data.user) {
    return (
      <Landing
        approvalRequired={approvalConfig().required}
        githubUrl={process.env.NEXT_PUBLIC_GITHUB_URL || "https://github.com/alexantony-007/Inventory-AI"}
      />
    );
  }
  const { supabase, user, role, householdId } = await requireHousehold();

  let recent = supabase
    .from("items")
    .select("id, name, brand, model, boxes(label)")
    .eq("household_id", householdId)
    .is("parent_id", null)
    .is("specs->wardrobe", null)
    .order("created_at", { ascending: false })
    .limit(15);
  if (role !== "owner") recent = recent.eq("created_by", user.id);

  const today = new Date().toISOString().slice(0, 10);
  const soon = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);

  const [{ data: items }, { data: expiring }, { count: itemCount }, { count: boxCount }] = await Promise.all([
    recent,
    supabase
      .from("items")
      .select("id, name, warranty_end")
      .eq("household_id", householdId)
      .is("specs->wardrobe", null)
      .gte("warranty_end", today)
      .lte("warranty_end", soon)
      .order("warranty_end"),
    supabase.from("items").select("id", { count: "exact", head: true }).eq("household_id", householdId).is("specs->wardrobe", null),
    supabase.from("boxes").select("id", { count: "exact", head: true }).eq("household_id", householdId),
  ]);

  const Tile = ({ href, n, label }: { href: string; n: number; label: string }) => (
    <Link href={href} className="card block text-center transition-colors active:bg-ink/5">
      <div className="text-2xl font-semibold">{n}</div>
      <div className="muted">{label}</div>
    </Link>
  );

  return (
    <main className="page">
      <div className="grid grid-cols-3 gap-3">
        <Tile href="/items" n={itemCount ?? 0} label="Items" />
        <Tile href="/boxes" n={boxCount ?? 0} label="Boxes" />
        <Tile href="#expiring" n={expiring?.length ?? 0} label="Expiring" />
      </div>

      <form action="/items" className="flex gap-2">
        <input name="q" placeholder="Search items or boxes" className="input" enterKeyHint="search" />
        <button className="btn-primary !w-auto">Search</button>
      </form>

      <div className="grid grid-cols-2 gap-3">
        <Link href="/items/new" className="btn-primary">
          Add something
        </Link>
        <Link href="/wardrobe" className="btn-outline">
          Wardrobe
        </Link>
      </div>

      <section id="expiring" className="space-y-1">
        <h2>Warranties ending in 60 days</h2>
        {expiring?.length ? (
          <ul>
            {expiring.map((i: any) => (
              <li key={i.id}>
                <Link href={`/items/${i.id}`} className="list-row">
                  <span>
                    <span className="block font-medium">{i.name}</span>
                    <span className="muted">ends {i.warranty_end}</span>
                  </span>
                  <Chevron />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Nothing expiring soon.</p>
        )}
      </section>

      <section className="space-y-1">
        <h2>{role === "owner" ? "Recently added" : "Items you added"}</h2>
        {items?.length ? (
          <ul>
            {items.map((i: any) => (
              <li key={i.id}>
                <Link href={`/items/${i.id}`} className="list-row">
                  <span>
                    <span className="block font-medium">{i.name}</span>
                    <span className="muted">
                      {[i.brand, i.model].filter(Boolean).join(" ")}
                      {i.boxes?.label ? ` · Box: ${i.boxes.label}` : ""}
                    </span>
                  </span>
                  <Chevron />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Nothing here yet. Tap Add something to start.</p>
        )}
      </section>
    </main>
  );
}
