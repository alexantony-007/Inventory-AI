import OutfitMaker from "@/components/OutfitMaker";
import WardrobeSetupNote from "@/components/WardrobeSetupNote";
import { requireHousehold } from "@/lib/household";
import type { Person } from "@/lib/wardrobe";

export default async function Outfits() {
  const { supabase, role, user, householdId } = await requireHousehold();
  const pr = await supabase.from("people").select("id, name, kind, user_id").eq("household_id", householdId).order("created_at");
  if (pr.error)
    return (
      <main className="page">
        <h1>Outfit ideas</h1>
        <WardrobeSetupNote />
      </main>
    );
  const all = (pr.data ?? []) as Person[];
  const people = role === "owner" ? all : all.filter((p) => p.user_id === user.id);
  return (
    <main className="page">
      <h1>What are you dressing for?</h1>
      <OutfitMaker people={people} />
    </main>
  );
}
