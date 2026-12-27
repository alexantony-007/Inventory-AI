import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Called once a day by Vercel (see vercel.json). It reads one number from the
// database so the free Supabase project is never paused for being idle.
// It returns nothing private, so it does not need a secret.
export async function GET() {
  const { error } = await supabaseAdmin()
    .from("households")
    .select("id", { count: "exact", head: true });
  return NextResponse.json({ ok: !error }, { status: error ? 500 : 200 });
}
