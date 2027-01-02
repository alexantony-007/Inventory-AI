import { aiRoute } from "@/lib/aikey";
import { lookupOnline } from "@/lib/claude";
import { checkPdf } from "@/lib/pdfcheck";

export const maxDuration = 60;

export async function POST(req: Request) {
  return aiRoute(req, async (b) => {
    if (process.env.WEB_LOOKUP === "off") throw new Error("Online lookup is switched off");
    if (!b.brand || !b.model) return { found: false };
    const r: any = await lookupOnline(String(b.brand).slice(0, 60), String(b.model).slice(0, 60), String(b.productType ?? "").slice(0, 60));
    if (r?.manual_url) r.manual_url = await checkPdf(String(r.manual_url));
    return r;
  });
}
