import WardrobeAdd from "@/components/WardrobeAdd";
import WardrobeSetupNote from "@/components/WardrobeSetupNote";
import { requireHousehold } from "@/lib/household";
import type { Person } from "@/lib/wardrobe";

export default async function AddClothes() {
  const { supabase, role, user, household, householdId } = await requireHousehold();
  const pr = await supabase.from("people").select("id, name, kind, user_id").eq("household_id", householdId).order("created_at");
  if (pr.error)
    return (
      <main className="page">
        <h1>Add clothes</h1>
        <WardrobeSetupNote />
      </main>
    );
  const all = (pr.data ?? []) as Person[];
  const isOwner = role === "owner";
  const people = isOwner ? all : all.filter((p) => p.user_id === user.id);

  const [{ data: boxes }, { data: cats }, { data: spaces }] = await Promise.all([
    supabase.from("boxes").select("id, label").eq("household_id", householdId).order("label"),
    supabase.from("categories").select("id, name").eq("household_id", householdId),
    supabase.from("spaces").select("id").eq("household_id", householdId).limit(1),
  ]);

  return (
    <main className="page">
      <h1>Add clothes</h1>
      {!isOwner && people.length === 0 ? (
        <p className="card text-sm">
          You are not linked to a wardrobe profile yet. Ask the owner to link your sign-in to your name.
        </p>
      ) : (
        <WardrobeAdd
          householdId={householdId}
          spaceId={spaces?.[0]?.id ?? null}
          people={people}
          canAddPeople={isOwner}
          closets={(boxes ?? []).map((b: any) => ({ id: b.id, label: b.label }))}
          categories={(cats ?? []).map((c: any) => ({ id: c.id, label: c.name }))}
        />
      )}
      <p className="hidden">{household.name}</p>
    </main>
  );
}
