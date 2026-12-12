import Anthropic from "@anthropic-ai/sdk";
import { SYSTEM_PROMPT } from "./prompt";
import { TOOLS, toHandoff } from "./tools";
import { sendHandoff, type ChatLine } from "./handoff";

const MAX_TURNS = 30; // messages per conversation
const MAX_CHARS = 2000; // per visitor message
const MAX_TOOL_ROUNDS = 3;

function cors(origin: string | null, env: Env, self: string): Record<string, string> {
  const allowed = [self, ...env.ALLOWED_ORIGINS.split(",").map((s) => s.trim())];
  if (!origin || !allowed.includes(origin)) return {};
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "86400",
    vary: "origin",
  };
}

function json(data: unknown, status: number, headers: Record<string, string>) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", ...headers } });
}

function parseHistory(raw: unknown): ChatLine[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_TURNS) return null;
  const lines: ChatLine[] = [];
  for (const m of raw) {
    const role = (m as ChatLine)?.role;
    const content = (m as ChatLine)?.content;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") return null;
    const text = content.trim().slice(0, role === "user" ? MAX_CHARS : 6000);
    if (!text) return null;
    lines.push({ role, content: text });
  }
  if (lines[0].role !== "user" || lines[lines.length - 1].role !== "user") return null;
  return lines;
}

const FALLBACK_REPLY =
  "Sorry, I can't answer right now. Please try again in a moment, or contact the Ecofact MPP team directly.";

async function chat(req: Request, env: Env, headers: Record<string, string>): Promise<Response> {
  const ip = req.headers.get("cf-connecting-ip") ?? "unknown";
  const { success } = await env.LIMITER.limit({ key: ip });
  if (!success) return json({ reply: "You're sending messages quickly. Please wait a minute and try again." }, 429, headers);

  let body: { messages?: unknown; page?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: "bad_request" }, 400, headers);
  }
  const history = parseHistory(body.messages);
  if (!history) return json({ error: "bad_request" }, 400, headers);
  const page = typeof body.page === "string" ? body.page.slice(0, 300) : "";

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, baseURL: env.ANTHROPIC_BASE_URL || undefined, maxRetries: 1 });
  const messages: Anthropic.Beta.BetaMessageParam[] = history.map((l) => ({ role: l.role, content: l.content }));
  const tickets: { kind: string; reference: string; sent: boolean }[] = [];

  try {
    for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
      const response = await client.beta.messages.create({
        model: env.MODEL,
        max_tokens: 4096,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low" },
        system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral", ttl: "1h" } }],
        tools: TOOLS,
        messages,
      });

      if (response.stop_reason === "refusal") {
        return json({ reply: "I can't help with that here. Is there anything about MPP I can help with?" }, 200, headers);
      }

      const text = response.content
        .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
        .map((b) => b.text)
        .join("")
        .trim();
      const toolCalls = response.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");

      if (response.stop_reason !== "tool_use" || toolCalls.length === 0 || round === MAX_TOOL_ROUNDS) {
        return json({ reply: text || FALLBACK_REPLY, tickets }, 200, headers);
      }

      messages.push({ role: "assistant", content: response.content });
      const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
      for (const call of toolCalls) {
        const h = toHandoff(call.name, call.input);
        if ("error" in h) {
          results.push({ type: "tool_result", tool_use_id: call.id, content: h.error, is_error: true });
          continue;
        }
        if (tickets.length >= 2) {
          results.push({ type: "tool_result", tool_use_id: call.id, content: "Already sent in this turn.", is_error: true });
          continue;
        }
        const sent = await sendHandoff(env, h, history, page);
        tickets.push({ kind: h.kind, reference: h.reference, sent });
        results.push({
          type: "tool_result",
          tool_use_id: call.id,
          content: sent
            ? `Sent to the MPP team. Reference ${h.reference}.`
            : `Could not be delivered. Reference ${h.reference}. Ask the visitor to contact the team directly using the contact details in the knowledge.`,
          is_error: !sent,
        });
      }
      messages.push({ role: "user", content: results });
    }
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) {
      return json({ reply: "I'm busy right now. Please try again in a minute." }, 200, headers);
    }
    if (err instanceof Anthropic.APIError) {
      console.error("Anthropic API error", err.status, err.message);
    } else {
      console.error("Chat error", err);
    }
    return json({ reply: FALLBACK_REPLY, tickets }, 200, headers);
  }
  return json({ reply: FALLBACK_REPLY, tickets }, 200, headers);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/api/chat") {
      const headers = cors(req.headers.get("origin"), env, url.origin);
      if (!headers["access-control-allow-origin"]) return new Response("Forbidden", { status: 403 });
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
      if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers });
      return chat(req, env, headers);
    }
    if (url.pathname === "/api/health") return json({ ok: true }, 200, {});
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
