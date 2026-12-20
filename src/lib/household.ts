import { redirect } from "next/navigation";
import { supabaseServer } from "./supabase/server";

export async function requireHousehold() {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const { data: member } = await supabase
    .from("members")
    .select("role, household_id, display_name, households(*)")
    .eq("user_id", auth.user.id)
    .limit(1)
    .maybeSingle();

  if (!member) redirect("/setup");

  return {
    supabase,
    user: auth.user,
    role: member.role as "owner" | "member",
    household: member.households as any,
    householdId: member.household_id as string,
  };
}
