import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { activeMembership } from "@/lib/household";
import { encrypt } from "@/lib/crypto";
import { testKey } from "@/lib/aikey";

const tableHint = "Run supabase/migrations/002_access_and_keys.sql in the Supabase SQL Editor once, then try again.";

export async function GET() {
  const m = await activeMembership();
  if (!m) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const requireOwn = (process.env.REQUIRE_OWN_KEY ?? "").toLowerCase() === "true";
  const serverKey = !!process.env.ANTHROPIC_API_KEY;
  const { data, error } = await supabaseAdmin()
    .from("household_secrets")
    .select("key_last4")
    .eq("household_id", m.householdId)
    .maybeSingle();
  return NextResponse.json({
    source: data ? "own" : serverKey && !requireOwn ? "server" : "none",
    last4: data?.key_last4 ?? null,
    canEdit: m.role === "owner",
    requireOwn,
    needsSql: !!error,
  });
}

export async function POST(req: Request) {
  const m = await activeMembership();
  if (!m) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (m.role !== "owner") return NextResponse.json({ error: "Only the owner can change the key" }, { status: 403 });

  const { key } = await req.json();
  const k = String(key ?? "").trim();
  if (!k.startsWith("sk-ant-") || k.length < 20)
    return NextResponse.json({ error: "That does not look like a Claude API key. It starts with sk-ant-" }, { status: 400 });

  const t = await testKey(k);
  if (!t.ok) return NextResponse.json({ error: t.error }, { status: 400 });

  const { error } = await supabaseAdmin()
    .from("household_secrets")
    .upsert(
      { household_id: m.householdId, anthropic_key_enc: encrypt(k), key_last4: k.slice(-4), updated_at: new Date().toISOString() },
      { onConflict: "household_id" }
    );
  if (error) return NextResponse.json({ error: `${error.message}. ${tableHint}` }, { status: 500 });
  return NextResponse.json({ ok: true, last4: k.slice(-4) });
}

export async function DELETE() {
  const m = await activeMembership();
  if (!m) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (m.role !== "owner") return NextResponse.json({ error: "Only the owner can change the key" }, { status: 403 });
  await supabaseAdmin().from("household_secrets").delete().eq("household_id", m.householdId);
  return NextResponse.json({ ok: true });
}
