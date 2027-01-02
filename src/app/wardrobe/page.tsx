import Link from "next/link";
import WardrobeGrid, { type ClothItem } from "@/components/WardrobeGrid";
import WardrobeSetupNote from "@/components/WardrobeSetupNote";
import { requireHousehold } from "@/lib/household";
import type { Person } from "@/lib/wardrobe";

export default async function Wardrobe() {
  const { supabase, role, user, householdId } = await requireHousehold();
  const isOwner = role === "owner";

  const pr = await supabase.from("people").select("id, name, kind, user_id").eq("household_id", householdId).order("created_at");
  if (pr.error)
    return (
      <main className="page">
        <h1>Wardrobe</h1>
        <WardrobeSetupNote />
      </main>
    );
  const people = (pr.data ?? []) as Person[];

  const [{ data }, { data: boxes }] = await Promise.all([
    supabase
      .from("items")
      .select("id, name, photo_paths, box_id, specs")
      .eq("household_id", householdId)
      .not("specs->wardrobe", "is", null)
      .order("created_at", { ascending: false }),
    supabase.from("boxes").select("id, label").eq("household_id", householdId).order("label"),
  ]);

  const items: ClothItem[] = ((data ?? []) as any[]).map((i) => ({
    id: i.id,
    name: i.name,
    photo: i.photo_paths?.[0] ?? null,
    closetId: i.box_id,
    ownerId: i.specs?.wardrobe?.owner_id ?? "",
    colors: i.specs?.wardrobe?.colors ?? [],
    specs: i.specs,
  }));
  const myPeople = isOwner ? people : people.filter((p) => p.user_id === user.id);

  return (
    <main className="page">
      <h1>Wardrobe</h1>
      <div className="grid grid-cols-2 gap-3">
        <Link href="/wardrobe/add" className="btn-primary">
          Add clothes
        </Link>
        <Link href="/wardrobe/outfits" className="btn-outline">
          Outfit ideas
        </Link>
      </div>
      {isOwner && (
        <Link href="/wardrobe/people" className="btn-small">
          People ({people.length})
        </Link>
      )}
      {!isOwner && myPeople.length === 0 ? (
        <p className="card text-sm">
          You are not linked to a wardrobe profile yet. Ask the owner to link your sign-in to your name under Wardrobe,
          People.
        </p>
      ) : isOwner && people.length === 0 ? (
        <p className="card text-sm">
          Start by adding the people in your family under <Link href="/wardrobe/people" className="underline">People</Link>,
          or just tap Add clothes.
        </p>
      ) : (
        <WardrobeGrid items={items} people={isOwner ? people : myPeople} closets={boxes ?? []} canChangeOwner={isOwner} />
      )}
    </main>
  );
}
