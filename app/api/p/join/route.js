import { activeConfig } from "@/lib/config";
import { one, q } from "@/lib/db";
import { json, logEvent, newAccessCode, tokenHash, nowIso } from "@/lib/util";

export const dynamic = "force-dynamic";

const OPEN_LABEL = "open link";

// Open study link: creates a participant automatically (next P number) and returns their private code.
export async function POST() {
  try {
    const cfg = await activeConfig();
    if (!Number(cfg.open_enrollment)) return json({ error: "This study link is not open. Please ask a researcher for your personal link." }, 403);
    const cap = Number(cfg.max_open_participants) || 0;
    if (cap > 0) {
      const n = await one(`SELECT COUNT(*) AS n FROM participants WHERE batch_label=? AND is_test=0`, [OPEN_LABEL]);
      if (Number(n.n) >= cap) return json({ error: "This study is full. Thank you for your interest." }, 403);
    }
    // People who come through the open link start straight away; researcher approval applies only to personal codes.
    const ready = true;
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = newAccessCode();
      const now = nowIso();
      try {
        // One statement picks the next free P number, so simultaneous joins cannot get the same ID.
        await q(
          `INSERT INTO participants (participant_id, token_hash, access_code, access_status, preliminary_stage_verified_at, verification_method, is_test, batch_label, created_at)
           SELECT 'P' || printf('%03d', COALESCE(MAX(CAST(SUBSTR(participant_id, 2) AS INTEGER)), 0) + 1), ?, ?, ?, ?, ?, 0, ?, ?
           FROM participants WHERE participant_id GLOB 'P[0-9]*'`,
          [tokenHash(code), code, ready ? "ready" : "pending", ready ? now : null, ready ? "open_link" : null, OPEN_LABEL, now]
        );
      } catch (e) {
        if (/UNIQUE|constraint/i.test(String(e?.message))) continue; // two joins at the same moment: try again
        throw e;
      }
      const p = await one(`SELECT participant_id FROM participants WHERE token_hash=?`, [tokenHash(code)]);
      await logEvent({ participant_id: p.participant_id, type: "joined_open_link" });
      return json({ code: code.replace(/-/g, ""), participant_id: p.participant_id });
    }
    return json({ error: "Please try again." }, 503);
  } catch (e) {
    console.error(e);
    return json({ error: "Server error. Please try again or tell a researcher." }, 500);
  }
}
