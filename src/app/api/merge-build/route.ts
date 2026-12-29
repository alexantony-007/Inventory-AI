import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { mergeBuild } from "@/lib/claude";

export const maxDuration = 60;

export async function POST(req: Request) {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY)
    return NextResponse.json({ error: "ANTHROPIC_API_KEY is not set on the server" }, { status: 500 });

  const { extractions } = await req.json();
  if (!Array.isArray(extractions) || !extractions.length)
    return NextResponse.json({ error: "Nothing to combine" }, { status: 400 });
  try {
    return NextResponse.json(await mergeBuild(extractions));
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "Could not combine the parts" }, { status: 500 });
  }
}
