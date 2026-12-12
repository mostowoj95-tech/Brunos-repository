import type { Handoff } from "./tools";

export interface ChatLine {
  role: "user" | "assistant";
  content: string;
}

/**
 * Posts the hand-off to a Power Automate flow ("When a HTTP request is received").
 * The flow posts the card to the MPP Teams channel and emails the MPP inbox.
 */
/** Internal steps from the MPP Handbook; shown only to the team in Teams and the email, never to visitors. */
export const ACCESS_CHECKLIST = [
  "Check the institution has an active MPP subscription and is within its user limit (Entry 10 / Standard 25). Confirm with the institution's MPP contact if the person is new.",
  "Exchange platform: System > Groups: add the user (name, organisation, email), or pick the existing user if they already have a Policy Outlook account.",
  "System > Users: send the MPP Exchange login email (or wait for the automatic send at midnight).",
  "System > Users > Sync users: sync to OnePageCRM (tag EXCHG MPP).",
  "Forward the MS Teams series of monthly calls, with the attendee list hidden.",
  "Reply to the requester with the reference number.",
];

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
    checklist: h.kind === "access_request" ? ACCESS_CHECKLIST.map((s, i) => `${i + 1}. ${s}`).join("\n") : "",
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
        ...(h.kind === "access_request"
          ? [
              { type: "TextBlock", text: "Set-up checklist (MPP Handbook)", weight: "Bolder", spacing: "Medium" },
              { type: "TextBlock", wrap: true, size: "Small", text: ACCESS_CHECKLIST.map((s, i) => `${i + 1}. ${s}`).join("\n") },
            ]
          : []),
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
