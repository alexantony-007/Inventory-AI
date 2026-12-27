import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { ACTIVE_COOKIE, ACTIVE_COOKIE_OPTIONS } from "@/lib/household";

// The address inside each box's QR code.
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const supabase = await supabaseServer();
  const { data: box } = await supabase
    .from("boxes")
    .select("id, household_id")
    .eq("qr_code", code)
    .maybeSingle();
  const url = new URL(req.url);
  if (!box) return NextResponse.redirect(new URL("/boxes", url.origin));
  const res = NextResponse.redirect(new URL(`/boxes/${box.id}`, url.origin));
  // Scanning a box from another house switches to that house
  res.cookies.set(ACTIVE_COOKIE, box.household_id, ACTIVE_COOKIE_OPTIONS);
  return res;
}
