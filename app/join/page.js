"use client";
import { useEffect, useState } from "react";
import TopNav from "@/components/TopNav";

const KEY = "pilot_study_code";

// The open study link. Creates a participant on first visit; on the same device it resumes the same participant.
export default function Join() {
  const [err, setErr] = useState("");
  useEffect(() => {
    (async () => {
      let saved = null;
      try { saved = localStorage.getItem(KEY); } catch {}
      if (saved) { window.location.replace(`/p/${saved}`); return; }
      const r = await fetch("/api/p/join", { method: "POST" }).catch(() => null);
      const d = r ? await r.json().catch(() => ({})) : {};
      if (r && r.ok && d.code) {
        try { localStorage.setItem(KEY, d.code); } catch {}
        window.location.replace(`/p/${d.code}`);
      } else setErr(d.error || "Cannot reach the server. Check your connection and refresh the page.");
    })();
  }, []);
  return (
    <div className="page">
      <TopNav title="Learning session" right={<div className="navblock">Pilot<br />study</div>} />
      <main className="split">
        <div className="center"><div className="card">
          {err ? <><p className="eyebrow">Study link</p><h1>Not available</h1><hr className="rule" /><p className="error">{err}</p></>
               : <><p className="eyebrow">Study link</p><h1>Preparing your session</h1><hr className="rule" /><p className="muted">One moment...</p></>}
        </div></div>
        <div className="side-red" />
      </main>
    </div>
  );
}
