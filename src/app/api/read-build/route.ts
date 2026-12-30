import { aiRoute } from "@/lib/aikey";
import { readBuildPhotos } from "@/lib/claude";

export const maxDuration = 60;

export async function POST(req: Request) {
  return aiRoute(req, async (b) => {
    if (!b.images?.length) throw new Error("No photos");
    return readBuildPhotos(b.images.slice(0, 8), Number(b.start) || 0);
  });
}
