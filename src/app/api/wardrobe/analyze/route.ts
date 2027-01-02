import { aiRoute } from "@/lib/aikey";
import { analyzeClothing } from "@/lib/claude";
import { ITEM_TYPES } from "@/lib/wardrobe";

export const maxDuration = 60;

const str = (v: any, n: number) => String(v ?? "").trim().slice(0, n);

export async function POST(req: Request) {
  return aiRoute(req, async (b) => {
    if (!b.image) throw new Error("No photo");
    const j: any = await analyzeClothing(b.image, (b.closets ?? []).slice(0, 30), ITEM_TYPES);
    // Tidy the answer so the rest of the app can trust it
    return {
      name: str(j?.name, 60) || "Clothing item",
      type: ITEM_TYPES.includes(j?.type) ? j.type : "other",
      colors: (Array.isArray(j?.colors) ? j.colors : []).slice(0, 3).map((c: any) => str(c, 20)).filter(Boolean),
      pattern: str(j?.pattern, 24) || "solid",
      formality: Math.min(5, Math.max(1, parseInt(j?.formality) || 3)),
      closet: str(j?.closet, 40),
    };
  });
}
