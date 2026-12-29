import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { lookupOnline } from "@/lib/claude";

export const maxDuration = 60;

export async function POST(req: Request) {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (process.env.WEB_LOOKUP === "off")
    return NextResponse.json({ error: "Online lookup is switched off" }, { status: 400 });
  if (!process.env.ANTHROPIC_API_KEY)
    return NextResponse.json({ error: "ANTHROPIC_API_KEY is not set on the server" }, { status: 500 });

  const { brand, model, productType } = await req.json();
  if (!brand || !model) return NextResponse.json({ found: false });
  try {
    return NextResponse.json(
      await lookupOnline(String(brand).slice(0, 60), String(model).slice(0, 60), String(productType ?? "").slice(0, 60))
    );
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "Online lookup failed" }, { status: 500 });
  }
}
