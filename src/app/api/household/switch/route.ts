import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { ACTIVE_COOKIE, ACTIVE_COOKIE_OPTIONS } from "@/lib/household";

export async function POST(req: Request) {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { householdId } = await req.json();
  const { data: m } = await supabase
    .from("members")
    .select("id")
    .eq("user_id", auth.user.id)
    .eq("household_id", householdId)
    .maybeSingle();
  if (!m) return NextResponse.json({ error: "Not your house" }, { status: 403 });

  const res = NextResponse.json({ ok: true });
  res.cookies.set(ACTIVE_COOKIE, householdId, ACTIVE_COOKIE_OPTIONS);
  return res;
}
