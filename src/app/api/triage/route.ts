import { aiRoute } from "@/lib/aikey";
import { triage } from "@/lib/claude";

export const maxDuration = 60;

export async function POST(req: Request) {
  return aiRoute(req, async (b) => {
    if (!b.images?.length) throw new Error("No photos");
    return triage(b.images.slice(0, 8));
  });
}
