import { redirect } from "next/navigation";
import PeopleManager from "@/components/PeopleManager";
import WardrobeSetupNote from "@/components/WardrobeSetupNote";
import { requireHousehold } from "@/lib/household";
import type { Person } from "@/lib/wardrobe";

export default async function People() {
  const { supabase, role, householdId } = await requireHousehold();
  if (role !== "owner") redirect("/wardrobe");
  const pr = await supabase.from("people").select("id, name, kind, user_id").eq("household_id", householdId).order("created_at");
  if (pr.error)
    return (
      <main className="page">
        <h1>People</h1>
        <WardrobeSetupNote />
      </main>
    );
  const { data: members } = await supabase
    .from("members")
    .select("user_id, display_name, role")
    .eq("household_id", householdId)
    .eq("role", "member");
  return (
    <main className="page">
      <h1>People</h1>
      <PeopleManager
        householdId={householdId}
        people={(pr.data ?? []) as Person[]}
        accounts={(members ?? []).map((m: any) => ({ user_id: m.user_id, display_name: m.display_name ?? "Account" }))}
      />
    </main>
  );
}
