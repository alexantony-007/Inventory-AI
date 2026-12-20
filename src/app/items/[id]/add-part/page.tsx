import Nav from "@/components/Nav";
import ItemForm from "@/components/ItemForm";
import { requireHousehold } from "@/lib/household";

export default async function AddPart({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, household, householdId } = await requireHousehold();
  const { data: cats } = await supabase
    .from("categories")
    .select("id, name")
    .eq("household_id", householdId)
    .order("name");

  return (
    <main className="page">
      <h1>Add component</h1>
      <ItemForm
        householdId={householdId}
        isBusiness={household.is_business}
        defaultCurrency={household.default_currency}
        categories={(cats ?? []).map((c: any) => ({ id: c.id, label: c.name }))}
        boxes={[]}
        spaceId={null}
        parentId={id}
        redirectTo={`/items/${id}`}
      />
      <Nav />
    </main>
  );
}
