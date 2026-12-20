"use client";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function DeleteButton({ id, back }: { id: string; back: string }) {
  async function del() {
    if (!confirm("Delete this item and everything attached to it?")) return;
    const { error } = await supabaseBrowser().from("items").delete().eq("id", id);
    if (error) return alert(error.message);
    location.href = back;
  }
  return (
    <button onClick={del} className="btn-danger">
      Delete
    </button>
  );
}
