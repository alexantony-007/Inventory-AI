"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

function keyToBytes(s: string) {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export default function PushToggle() {
  const [msg, setMsg] = useState("");

  async function enable() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window))
      return setMsg("Push is not supported here. On iPhone, add the site to the Home Screen first.");
    const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!key) return setMsg("Phone alerts are not set up on this site yet.");
    const perm = await Notification.requestPermission();
    if (perm !== "granted") return setMsg("Notifications were not allowed.");
    const reg = await navigator.serviceWorker.register("/sw.js");
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyToBytes(key) as BufferSource,
    });
    const supabase = supabaseBrowser();
    const { data } = await supabase.auth.getUser();
    await supabase.from("push_subscriptions").insert({
      user_id: data.user!.id,
      subscription: sub.toJSON(),
    });
    setMsg("Phone alerts are on for this device.");
  }

  return (
    <div className="space-y-2">
      <button onClick={enable} className="btn-outline">
        Turn on phone alerts
      </button>
      <p className="muted">Email alerts are always on.</p>
      {msg && <p className="text-sm">{msg}</p>}
    </div>
  );
}
