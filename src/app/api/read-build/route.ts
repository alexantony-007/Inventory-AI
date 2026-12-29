import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { readBuildPhotos } from "@/lib/claude";

export const maxDuration = 60;

export async function POST(req: Request) {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY)
    return NextResponse.json({ error: "ANTHROPIC_API_KEY is not set on the server" }, { status: 500 });

  const { images, start } = await req.json();
  if (!images?.length) return NextResponse.json({ error: "No photos" }, { status: 400 });
  try {
    return NextResponse.json(await readBuildPhotos(images.slice(0, 8), Number(start) || 0));
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "Could not read the photos" }, { status: 500 });
  }
}
