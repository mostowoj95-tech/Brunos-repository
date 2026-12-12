import type { Handoff } from "./tools";

export interface ChatLine {
  role: "user" | "assistant";
  content: string;
}

/**
 * Posts the hand-off to a Power Automate flow ("When a HTTP request is received").
 * The flow posts the card to the MPP Teams channel and emails the MPP inbox.
 */
export async function sendHandoff(env: Env, h: Handoff, transcript: ChatLine[], page: string): Promise<boolean> {
  if (!env.HANDOFF_WEBHOOK_URL) return false;
  const title = h.kind === "access_request" ? "New MPP access request" : `MPP enquiry: ${h.fields.summary}`;
  const facts = Object.entries(h.fields)
    .filter(([, v]) => v)
    .map(([k, v]) => ({ title: k, value: v }));
  const transcriptText = transcript.map((l) => `${l.role === "user" ? "Visitor" : "HuMMphrey"}: ${l.content}`).join("\n\n");

  const body = {
    // Flat fields for the email step of the flow
    kind: h.kind,
    reference: h.reference,
    title,
    ...h.fields,
    page,
    transcript: transcriptText,
    received: new Date().toISOString(),
    // Ready-made Adaptive Card for the Teams step of the flow
    card: {
      type: "AdaptiveCard",
      $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
      version: "1.4",
      body: [
        { type: "TextBlock", text: title, weight: "Bolder", size: "Medium", wrap: true },
        { type: "TextBlock", text: `Ref ${h.reference} · via HuMMphrey on the MPP page`, isSubtle: true, spacing: "None", wrap: true },
        { type: "FactSet", facts },
        { type: "TextBlock", text: "Chat transcript", weight: "Bolder", spacing: "Medium" },
        { type: "TextBlock", text: transcriptText.slice(0, 6000), wrap: true, size: "Small" },
      ],
      actions: [{ type: "Action.OpenUrl", title: `Email ${h.fields.name}`, url: `mailto:${encodeURIComponent(h.fields.email)}?subject=${encodeURIComponent("Your MPP request " + h.reference)}` }],
    },
  };

  try {
    const r = await fetch(env.HANDOFF_WEBHOOK_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return r.ok;
  } catch {
    return false;
  }
}
