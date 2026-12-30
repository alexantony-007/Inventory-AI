import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { supabaseAdmin, supabaseServer } from "./supabase/server";
import { activeMembership } from "./household";
import { getAccess } from "./access";
import { decrypt } from "./crypto";
import { keyStore } from "./claude";

type Resolved =
  | { ok: true; key: string; source: "own" | "server" }
  | { ok: false; error: string; status: number };

// Which Claude key to use for this person's house:
// 1. the house's own key from Settings, 2. the server's key (unless REQUIRE_OWN_KEY=true).
export async function resolveAiKey(): Promise<Resolved> {
  const m = await activeMembership();
  if (!m) return { ok: false, error: "Not signed in", status: 401 };

  const access = await getAccess(m.user, true);
  if (!access.allowed) return { ok: false, error: "Your access has not been approved yet.", status: 403 };

  try {
    const { data } = await supabaseAdmin()
      .from("household_secrets")
      .select("anthropic_key_enc")
      .eq("household_id", m.householdId)
      .maybeSingle();
    if (data?.anthropic_key_enc) return { ok: true, key: decrypt(data.anthropic_key_enc), source: "own" };
  } catch {
    // The table may not exist yet, or the secret changed. Fall through to the server key.
  }

  if ((process.env.REQUIRE_OWN_KEY ?? "").toLowerCase() === "true")
    return { ok: false, error: "Add your own Claude API key in Settings to use this feature.", status: 402 };
  if (process.env.ANTHROPIC_API_KEY) return { ok: true, key: process.env.ANTHROPIC_API_KEY, source: "server" };
  return { ok: false, error: "No Claude API key is set. Add yours in Settings.", status: 402 };
}

export function friendlyAiError(e: any): string {
  const msg = String(e?.message ?? "");
  if (e?.status === 401 || /invalid x-api-key|authentication/i.test(msg))
    return "Your Claude API key was not accepted. Check it in Settings.";
  if (e?.status === 429) return "Claude is busy or the usage limit was reached. Try again in a minute.";
  if (/credit balance/i.test(msg)) return "The Claude account has no credit left. Add credit, or use a different key in Settings.";
  return msg || "Something went wrong while reading the photos";
}

// Shared by every route that calls Claude: checks the person, picks the key, runs the work.
export async function aiRoute(req: Request, run: (body: any) => Promise<any>) {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const r = await resolveAiKey();
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  return keyStore.run(r.key, async () => {
    try {
      return NextResponse.json(await run(body));
    } catch (e: any) {
      return NextResponse.json({ error: friendlyAiError(e) }, { status: 500 });
    }
  });
}

// Checks a key before it is saved.
export async function testKey(key: string) {
  try {
    await new Anthropic({ apiKey: key }).models.list({ limit: 1 });
    return { ok: true as const };
  } catch (e: any) {
    return { ok: false as const, error: friendlyAiError(e) };
  }
}
