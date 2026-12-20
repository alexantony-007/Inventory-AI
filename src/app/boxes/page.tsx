import Link from "next/link";
import { revalidatePath } from "next/cache";
import Nav from "@/components/Nav";
import { requireHousehold } from "@/lib/household";

export default async function Boxes() {
  const { supabase, householdId } = await requireHousehold();

  const { data } = await supabase
    .from("boxes")
    .select("id, label, qr_code, items(count)")
    .eq("household_id", householdId)
    .order("label");
  const boxes: any[] = data ?? [];

  async function createBox(form: FormData) {
    "use server";
    const ctx = await requireHousehold();
    const label = String(form.get("label") ?? "").trim();
    if (!label) return;
    await ctx.supabase.from("boxes").insert({
      household_id: ctx.householdId,
      label,
      created_by: ctx.user.id,
    });
    revalidatePath("/boxes");
  }

  return (
    <main className="page">
      <h1>Boxes</h1>
      <form action={createBox} className="flex gap-2">
        <input name="label" placeholder="New box name or number" className="input" required />
        <button className="btn-primary !w-auto">Add box</button>
      </form>
      <Link href="/boxes/labels" className="btn-outline">
        Print QR labels
      </Link>
      <ul className="divide-y divide-line">
        {boxes.map((b) => (
          <li key={b.id}>
            <Link href={`/boxes/${b.id}`} className="flex items-center justify-between py-3">
              <span className="font-medium">{b.label}</span>
              <span className="muted">{b.items?.[0]?.count ?? 0} items</span>
            </Link>
          </li>
        ))}
        {!boxes.length && <li className="py-3 muted">No boxes yet. Add one above.</li>}
      </ul>
      <Nav />
    </main>
  );
}
