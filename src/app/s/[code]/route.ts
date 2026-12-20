import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

// The address inside each box's QR code.
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const supabase = await supabaseServer();
  const { data: box } = await supabase.from("boxes").select("id").eq("qr_code", code).maybeSingle();
  const url = new URL(req.url);
  if (!box) return NextResponse.redirect(new URL("/boxes", url.origin));
  return NextResponse.redirect(new URL(`/boxes/${box.id}`, url.origin));
}
