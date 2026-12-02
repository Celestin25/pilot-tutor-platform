import { activeConfig } from "@/lib/config";
import { json } from "@/lib/util";

export const dynamic = "force-dynamic";

// Public: is the open study link switched on?
export async function GET() {
  try {
    const cfg = await activeConfig();
    return json({ open: !!Number(cfg.open_enrollment) });
  } catch {
    return json({ open: false });
  }
}
