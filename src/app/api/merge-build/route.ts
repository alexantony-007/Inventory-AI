import { aiRoute } from "@/lib/aikey";
import { mergeBuild } from "@/lib/claude";

export const maxDuration = 60;

export async function POST(req: Request) {
  return aiRoute(req, async (b) => {
    if (!Array.isArray(b.extractions) || !b.extractions.length) throw new Error("Nothing to combine");
    return mergeBuild(b.extractions);
  });
}
