"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { CURRENCIES } from "@/lib/constants";

export default function CurrencyPicker({ householdId, current }: { householdId: string; current: string }) {
  const [v, setV] = useState(current);
  async function change(c: string) {
    setV(c);
    await supabaseBrowser().from("households").update({ default_currency: c }).eq("id", householdId);
  }
  return (
    <select className="input" value={v} onChange={(e) => change(e.target.value)}>
      {CURRENCIES.map((c) => (
        <option key={c}>{c}</option>
      ))}
    </select>
  );
}
