import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { supabaseServer } from "./supabase/server";
import { getAccess } from "./access";

export const ACTIVE_COOKIE = "active_household";
export const ACTIVE_COOKIE_OPTIONS = {
  path: "/",
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  maxAge: 60 * 60 * 24 * 365,
};

type Client = Awaited<ReturnType<typeof supabaseServer>>;

export async function getMemberships(supabase: Client, userId: string) {
  const { data } = await supabase
    .from("members")
    .select("role, household_id, display_name, created_at, households(*)")
    .eq("user_id", userId)
    .order("created_at");
  return (data ?? []) as any[];
}

// The household the person is currently looking at. Remembered in a cookie.
async function pickActive(all: any[]) {
  const store = await cookies();
  const id = store.get(ACTIVE_COOKIE)?.value;
  return all.find((m) => m.household_id === id) ?? all[0] ?? null;
}

function summarize(all: any[]) {
  return all.map((m) => ({
    id: m.household_id as string,
    name: (m.households?.name ?? "") as string,
    is_business: !!m.households?.is_business,
    role: m.role as "owner" | "member",
  }));
}

export async function requireHousehold() {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const all = await getMemberships(supabase, auth.user.id);
  const access = await getAccess(auth.user, all.length > 0);
  if (!access.allowed) redirect("/pending");
  const member = await pickActive(all);
  if (!member) redirect("/setup");

  return {
    supabase,
    user: auth.user,
    role: member.role as "owner" | "member",
    household: member.households as any,
    householdId: member.household_id as string,
    households: summarize(all),
    canCreate: all.some((m) => m.role === "owner"),
  };
}

// Used by the page frame. Returns null when signed out or before setup.
export async function getShell() {
  try {
    const supabase = await supabaseServer();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return null;
    const all = await getMemberships(supabase, auth.user.id);
    const active = await pickActive(all);
    if (!active) return null;
    return {
      households: summarize(all),
      activeId: active.household_id as string,
      canCreate: all.some((m) => m.role === "owner"),
    };
  } catch {
    return null;
  }
}

// Used by API routes. Same idea as requireHousehold but returns null instead of redirecting.
export async function activeMembership() {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const all = await getMemberships(supabase, auth.user.id);
  const m = await pickActive(all);
  if (!m) return null;
  return {
    supabase,
    user: auth.user,
    role: m.role as "owner" | "member",
    household: m.households as any,
    householdId: m.household_id as string,
  };
}
