// LLM call for a fixed model. No automatic fallback model: a fallback would change the experimental condition.

export class LlmError extends Error {
  constructor(message, kind, status) {
    super(message);
    this.kind = kind; // rate_limit | connection | timeout | provider | config
    this.status = status;
  }
}

/** history: [{role:'user'|'assistant', text}] in order (opening message excluded; it lives in the system prompt). */
export async function generate(args) {
  try {
    return await generateOnce(args);
  } catch (e) {
    if (e instanceof LlmError && e.kind === "empty" && !args.signal?.aborted) return await generateOnce(args);
    throw e;
  }
}

async function generateOnce({ provider, model_id, system, history, max_tokens, temperature, signal }) {
  // Merge consecutive same-role turns (e.g. a user retry after a failed reply) so every request is well-formed.
  const msgs = [];
  for (const m of history) {
    const last = msgs[msgs.length - 1];
    if (last && last.role === m.role) last.content += "\n\n" + m.text;
    else msgs.push({ role: m.role, content: m.text });
  }
  while (msgs.length && msgs[0].role !== "user") msgs.shift();

  if (provider === "mock" || process.env.LLM_MOCK === "1") {
    const delay = Number(process.env.LLM_MOCK_DELAY_MS || 600);
    await new Promise((res, rej) => {
      const t = setTimeout(res, delay);
      signal?.addEventListener("abort", () => { clearTimeout(t); rej(new LlmError("aborted", "timeout")); });
    });
    const lastUser = msgs[msgs.length - 1]?.content || "";
    const fr = system.includes('starting with "FR:"') ? `\nFR: (traduction simulée) Vous avez écrit : « ${lastUser.slice(0, 60)} »` : "";
    return `(mock tutor) You wrote: "${lastUser.slice(0, 80)}". Can you tell me more?${fr}`;
  }

  try {
    if (provider === "gemini") {
      // Google Gemini through its OpenAI-compatible endpoint; only GEMINI_API_KEY is needed.
      const key = cleanKey(process.env.GEMINI_API_KEY);
      if (!key) throw new LlmError("GEMINI_API_KEY not set", "config");
      return await openAiChat("https://generativelanguage.googleapis.com/v1beta/openai", key, { model_id, system, msgs, max_tokens, temperature, signal });
    }

    if (provider === "openai_compatible") {
      const base = process.env.LLM_BASE_URL;
      const key = cleanKey(process.env.LLM_API_KEY);
      if (!base || !key) throw new LlmError("LLM_BASE_URL / LLM_API_KEY not set", "config");
      return await openAiChat(base, key, { model_id, system, msgs, max_tokens, temperature, signal });
    }

    const key = cleanKey(process.env.ANTHROPIC_API_KEY);
    if (!key) throw new LlmError("ANTHROPIC_API_KEY not set", "config");
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal,
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      // Current Claude models reject `temperature`; response settings stay fixed per model.
      body: JSON.stringify({ model: model_id, max_tokens, system, messages: msgs }),
    });
    if (!r.ok) throw httpErr(r.status, await r.text());
    const j = await r.json();
    const text = (j.content || []).filter((b) => b.type === "text").map((b) => b.text).join("").trim();
    if (!text) {
      // Keep the details so the cause of an empty reply can be seen in the event log.
      throw new LlmError(`Empty reply (stop_reason=${j.stop_reason}, blocks=${(j.content || []).map((b) => b.type).join("+") || "none"}, output_tokens=${j.usage?.output_tokens ?? "?"})`, "empty");
    }
    return text;
  } catch (e) {
    if (e instanceof LlmError) throw e;
    if (e?.name === "AbortError" || e?.name === "TimeoutError") throw new LlmError("Request aborted or timed out", "timeout");
    throw new LlmError(String(e?.message || e).slice(0, 300), "connection");
  }
}

function cleanKey(v) {
  return (v || "").trim().replace(/^["']|["']$/g, "");
}

async function openAiChat(base, key, { model_id, system, msgs, max_tokens, temperature, signal }) {
  const r = await fetch(base.replace(/\/$/, "") + "/chat/completions", {
    method: "POST",
    signal,
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: model_id, max_tokens, temperature, messages: [{ role: "system", content: system }, ...msgs] }),
  });
  if (!r.ok) throw httpErr(r.status, await r.text());
  const j = await r.json();
  const text = (j.choices?.[0]?.message?.content || "").trim();
  if (!text) throw new LlmError(`Empty reply (finish_reason=${j.choices?.[0]?.finish_reason ?? "?"}, output_tokens=${j.usage?.completion_tokens ?? "?"})`, "empty");
  return text;
}

function httpErr(status, body) {
  const kind = status === 429 || status === 529 ? "rate_limit" : "provider";
  // keep error details non-secret and short
  return new LlmError(`HTTP ${status}: ${String(body).slice(0, 300)}`, kind, status);
}
