"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import TopNav from "@/components/TopNav";

export default function Home() {
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [showCode, setShowCode] = useState(false);
  useEffect(() => { fetch("/api/p/open").then((r) => r.json()).then((d) => setOpen(!!d.open)).catch(() => {}); }, []);
  function go(e) {
    e.preventDefault();
    const c = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (c.length < 6) return setErr("Please enter the access code you were given.");
    router.push(`/p/${c}`);
  }
  return (
    <div className="page">
      <TopNav title="Learning session" right={<div className="navblock">Pilot<br />study</div>} />
      <main className="hero">
        <section className="hero-left">
          <p className="eyebrow">Research study, AI tutor</p>
          <h1>Welcome to your<br />learning session</h1>
          <hr className="rule" />
          <p>You will have a short, timed conversation with an AI tutor. {open ? "Press Start when you are ready." : "Enter the access code a researcher gave you to begin."}</p>
          {open && !showCode && (
            <div style={{ marginTop: 8 }}>
              <button onClick={() => router.push("/join")}>Start the study</button>
              <p className="small muted" style={{ marginTop: 14 }}><a href="#" onClick={(e) => { e.preventDefault(); setShowCode(true); }}>I have an access code</a></p>
            </div>
          )}
          {(!open || showCode) && <form className="hero-form" onSubmit={go}>
            <label htmlFor="code">Access code</label>
            <div className="code-row">
              <input id="code" autoComplete="off" autoFocus placeholder="XXXXX-XXXXX" value={code} onChange={(e) => { setCode(e.target.value); setErr(""); }} />
              <button type="submit" className="arrow">Continue</button>
            </div>
            {err && <p className="error small" style={{ marginTop: 10 }}>{err}</p>}
          </form>}
        </section>
        <section className="hero-right">
          <div className="side"><strong>Learn by talking</strong>Ask questions, explain ideas in your own words, and work through the topic with your tutor.</div>
          <div className="badge"><b>1:1</b><span>a private session just for you</span></div>
        </section>
      </main>
    </div>
  );
}
