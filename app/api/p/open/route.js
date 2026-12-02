import { json } from "@/lib/util";

export const dynamic = "force-dynamic";

// Public: is the open study link switched on?
export async function GET() {
  return json({ open: true }); // the open study link is always on
}
