import { NextResponse } from "next/server";
import webpush from "web-push";
import { Resend } from "resend";
import { supabaseAdmin } from "@/lib/supabase/server";

export const maxDuration = 60;

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = supabaseAdmin();

  // Keep-alive: a small read so the free Supabase project is never paused for being idle.
  const { count: households, error: pingError } = await admin
    .from("households")
    .select("id", { count: "exact", head: true });
  if (pingError) {
    return NextResponse.json(
      { ok: false, error: pingError.message, checkedAt: new Date().toISOString() },
      { status: 500 }
    );
  }

  const checkedAt = new Date().toISOString();
  const dates = [30, 7, 1].map((d) => iso(Date.now() + d * 86400000));
  const { data: found, error: itemsError } = await admin
    .from("items")
    .select("id, name, warranty_end, household_id")
    .in("warranty_end", dates);
  if (itemsError) {
    return NextResponse.json(
      { ok: false, error: itemsError.message, checkedAt },
      { status: 500 }
    );
  }
  const items = found ?? [];
  if (!items.length) return NextResponse.json({ ok: true, sent: 0, households: households ?? 0, checkedAt });

  const hasPush = !!(process.env.VAPID_PRIVATE_KEY && process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);
  if (hasPush) {
    webpush.setVapidDetails(
      process.env.NEXT_PUBLIC_SITE_URL || "https://example.com",
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
      process.env.VAPID_PRIVATE_KEY!
    );
  }
  const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

  const byHousehold = new Map<string, typeof items>();
  for (const i of items) {
    const list = byHousehold.get(i.household_id) ?? [];
    list.push(i);
    byHousehold.set(i.household_id, list);
  }

  let sent = 0;
  for (const [householdId, list] of byHousehold) {
    const { data: members } = await admin
      .from("members")
      .select("user_id")
      .eq("household_id", householdId);

    const body = list.map((i) => `${i.name} (warranty ends ${i.warranty_end})`).join("\n");

    for (const m of members ?? []) {
      const { data: u } = await admin.auth.admin.getUserById(m.user_id);
      if (resend && u.user?.email) {
        await resend.emails
          .send({
            from: "Home Inventory <onboarding@resend.dev>",
            to: u.user.email,
            subject: "Warranty ending soon",
            html: `<p>These warranties are ending soon:</p><ul>${list
              .map((i) => `<li>${i.name}, ends ${i.warranty_end}</li>`)
              .join("")}</ul>`,
          })
          .catch(() => {});
      }
      if (hasPush) {
        const { data: subs } = await admin
          .from("push_subscriptions")
          .select("id, subscription")
          .eq("user_id", m.user_id);
        for (const s of subs ?? []) {
          try {
            await webpush.sendNotification(
              s.subscription as any,
              JSON.stringify({ title: "Warranty ending soon", body, url: "/" })
            );
          } catch (e: any) {
            if (e.statusCode === 404 || e.statusCode === 410)
              await admin.from("push_subscriptions").delete().eq("id", s.id);
          }
        }
      }
      sent++;
    }
  }
  return NextResponse.json({ ok: true, sent, households: households ?? 0, checkedAt });
}
