import ItemForm from "@/components/ItemForm";
import SmartAdd from "@/components/SmartAdd";
import { requireHousehold } from "@/lib/household";

export default async function NewItem({ searchParams }: { searchParams: Promise<{ manual?: string }> }) {
  const { manual } = await searchParams;
  const { supabase, household, householdId, role, user } = await requireHousehold();

  const [{ data: cats }, { data: boxes }, { data: spaces }] = await Promise.all([
    supabase.from("categories").select("id, name").eq("household_id", householdId).order("name"),
    supabase.from("boxes").select("id, label").eq("household_id", householdId).order("label"),
    supabase.from("spaces").select("id").eq("household_id", householdId).limit(1),
  ]);

  // The wardrobe is optional: it needs the people table. If that is missing the Add flow still works.
  const pr = await supabase.from("people").select("id, name, kind, user_id").eq("household_id", householdId).order("created_at");
  const allPeople = ((pr.data ?? []) as any[]).map((p) => ({ id: p.id, name: p.name, kind: p.kind, user_id: p.user_id }));
  const wardrobe = {
    ready: !pr.error,
    people: role === "owner" ? allPeople : allPeople.filter((p) => p.user_id === user.id),
    canAddPeople: role === "owner",
  };

  const common = {
    householdId,
    isBusiness: household.is_business,
    defaultCurrency: household.default_currency,
    categories: (cats ?? []).map((c: any) => ({ id: c.id, label: c.name })),
    boxes: (boxes ?? []).map((b: any) => ({ id: b.id, label: b.label })),
    spaceId: spaces?.[0]?.id ?? null,
  };

  return (
    <main className="page">
      <h1>Add</h1>
      {manual ? <ItemForm {...common} isAssembly /> : <SmartAdd {...common} wardrobe={wardrobe} />}
    </main>
  );
}
