import { aiRoute } from "@/lib/aikey";
import { lookupOnline } from "@/lib/claude";

export const maxDuration = 60;

export async function POST(req: Request) {
  return aiRoute(req, async (b) => {
    if (process.env.WEB_LOOKUP === "off") throw new Error("Online lookup is switched off");
    if (!b.brand || !b.model) return { found: false };
    return lookupOnline(String(b.brand).slice(0, 60), String(b.model).slice(0, 60), String(b.productType ?? "").slice(0, 60));
  });
}
