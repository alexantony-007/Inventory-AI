import { notFound, redirect } from "next/navigation";
import Nav from "@/components/Nav";
import EditForm from "@/components/EditForm";
import { requireHousehold } from "@/lib/household";

export default async function Edit({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, role, householdId } = await requireHousehold();
  if (role !== "owner") redirect(`/items/${id}`);

  const { data: item } = await supabase.from("items").select("*").eq("id", id).maybeSingle();
  if (!item) notFound();
  const [{ data: cats }, { data: boxes }] = await Promise.all([
    supabase.from("categories").select("id, name").eq("household_id", householdId).order("name"),
    supabase.from("boxes").select("id, label").eq("household_id", householdId).order("label"),
  ]);

  return (
    <main className="page">
      <h1>Edit {item.name}</h1>
      <EditForm item={item} cats={cats ?? []} boxes={boxes ?? []} />
      <Nav />
    </main>
  );
}
