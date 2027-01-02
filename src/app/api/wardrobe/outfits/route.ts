import { aiRoute } from "@/lib/aikey";
import { suggestOutfits } from "@/lib/claude";
import { supabaseServer } from "@/lib/supabase/server";
import { activeMembership } from "@/lib/household";

export const maxDuration = 60;

const str = (v: any, n: number) => String(v ?? "").trim().slice(0, n);

export async function POST(req: Request) {
  return aiRoute(req, async (b) => {
    const event = str(b.event, 200);
    if (!event) throw new Error("Tell the stylist what the occasion is.");
    const m = await activeMembership();
    if (!m) throw new Error("Not signed in");

    // The clothes are read with the person's own login, so the privacy rules apply here too.
    const supabase = await supabaseServer();
    const { data: person } = await supabase
      .from("people")
      .select("id, name")
      .eq("id", b.personId)
      .eq("household_id", m.householdId)
      .maybeSingle();
    if (!person) throw new Error("That person was not found.");

    const { data } = await supabase
      .from("items")
      .select("id, name, photo_paths, specs, boxes(label)")
      .eq("household_id", m.householdId)
      .filter("specs->wardrobe->>owner_id", "eq", person.id)
      .order("created_at", { ascending: false })
      .limit(150);
    const items: any[] = (data ?? []).map((i: any) => ({
      id: i.id,
      name: i.name,
      type: i.specs?.wardrobe?.type ?? "other",
      colors: (i.specs?.wardrobe?.colors ?? []).join(", "),
      pattern: i.specs?.wardrobe?.pattern ?? "solid",
      formality: i.specs?.wardrobe?.formality ?? 3,
      closet: i.boxes?.label ?? "",
      photo: i.photo_paths?.[0] ?? null,
    }));
    if (items.length < 2)
      return { outfits: [], note: `${person.name} needs at least two items in the wardrobe before the stylist can help.`, items: [] };

    const j: any = await suggestOutfits(event, person.name, items);
    if (!j) return { outfits: [], note: "The stylist could not build an outfit. Try again.", items: [] };
    const valid = new Set(items.map((i) => i.id));
    const outfits = (Array.isArray(j.outfits) ? j.outfits : [])
      .map((o: any) => ({
        title: str(o.title, 60),
        why: str(o.why, 300),
        itemIds: (Array.isArray(o.itemIds) ? o.itemIds : []).filter((id: string) => valid.has(id)),
      }))
      .filter((o: any) => o.itemIds.length > 0)
      .slice(0, 3);
    const used = new Set(outfits.flatMap((o: any) => o.itemIds));
    return {
      outfits,
      note: str(j.note, 300),
      items: items.filter((i) => used.has(i.id)).map((i) => ({ id: i.id, name: i.name, type: i.type, photo: i.photo })),
    };
  });
}
