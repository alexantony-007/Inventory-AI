import { aiRoute } from "@/lib/aikey";
import { readBill } from "@/lib/claude";

export const maxDuration = 60;

export async function POST(req: Request) {
  return aiRoute(req, async (b) => {
    if (!b.image) throw new Error("No photo");
    return readBill(b.image);
  });
}
