import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { activeMembership } from "@/lib/household";

// Creates the private "photos" storage folder if it does not exist yet.
export async function POST() {
  const m = await activeMembership();
  if (!m) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { error } = await supabaseAdmin().storage.createBucket("photos", { public: false });
  if (error && !/already exists|duplicate/i.test(error.message))
    return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
