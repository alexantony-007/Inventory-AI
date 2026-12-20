import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";

async function ownerContext() {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data: me } = await supabase
    .from("members")
    .select("household_id, role")
    .eq("user_id", auth.user.id)
    .eq("role", "owner")
    .maybeSingle();
  return me ? { userId: auth.user.id, householdId: me.household_id as string } : null;
}

export async function POST(req: Request) {
  const ctx = await ownerContext();
  if (!ctx) return NextResponse.json({ error: "Only the owner can add accounts" }, { status: 403 });

  const { email, password, displayName } = await req.json();
  if (!email || !password || password.length < 6)
    return NextResponse.json({ error: "Email and a password of 6+ characters needed" }, { status: 400 });

  const admin = supabaseAdmin();
  const { data: created, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !created.user)
    return NextResponse.json({ error: error?.message ?? "Could not create" }, { status: 400 });

  await admin.from("members").insert({
    household_id: ctx.householdId,
    user_id: created.user.id,
    role: "member",
    display_name: displayName || email,
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const ctx = await ownerContext();
  if (!ctx) return NextResponse.json({ error: "Only the owner can remove accounts" }, { status: 403 });

  const { userId } = await req.json();
  if (userId === ctx.userId)
    return NextResponse.json({ error: "The owner cannot be removed" }, { status: 400 });

  const admin = supabaseAdmin();
  const { data: target } = await admin
    .from("members")
    .select("role")
    .eq("household_id", ctx.householdId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!target || target.role === "owner")
    return NextResponse.json({ error: "Not found" }, { status: 404 });

  await admin.auth.admin.deleteUser(userId);
  return NextResponse.json({ ok: true });
}
