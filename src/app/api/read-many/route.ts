import { aiRoute } from "@/lib/aikey";
import { readMany } from "@/lib/claude";

export const maxDuration = 60;

export async function POST(req: Request) {
  return aiRoute(req, async (b) => {
    if (!b.images?.length) throw new Error("No photos");
    return readMany(b.images.slice(0, 3), Number(b.start) || 0, b.categories ?? []);
  });
}
