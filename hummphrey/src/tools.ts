import type Anthropic from "@anthropic-ai/sdk";

const contactProps = {
  name: { type: "string", description: "Visitor's full name" },
  organisation: { type: "string", description: "Bank or organisation" },
  email: { type: "string", description: "Work email address" },
  role: { type: "string", description: "Job title or role; empty string if not given" },
};

export const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: "request_access",
    description:
      "Send a new MPP user / access request to the MPP team. Call once, after the visitor has given name, organisation, email and agreed to the request being sent.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        ...contactProps,
        notes: { type: "string", description: "Anything else relevant, e.g. existing client, sectors of interest; empty string if none" },
      },
      required: ["name", "organisation", "email", "role", "notes"],
    },
  },
  {
    name: "contact_team",
    description:
      "Pass an enquiry that needs a person to the MPP team, with the visitor's agreement and contact details.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        ...contactProps,
        category: {
          type: "string",
          enum: ["prospect", "pricing", "demo", "deliverables", "access_problem", "billing", "complaint", "other"],
        },
        summary: { type: "string", description: "One line for the team" },
        message: { type: "string", description: "The visitor's request in their own words, with relevant detail from the chat" },
      },
      required: ["name", "organisation", "email", "role", "category", "summary", "message"],
    },
  },
];

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);

export interface Handoff {
  kind: "access_request" | "enquiry";
  reference: string;
  fields: Record<string, string>;
}

/** Validate a tool call and turn it into a hand-off record, or return an error for the model. */
export function toHandoff(name: string, input: unknown): Handoff | { error: string } {
  const i = (input ?? {}) as Record<string, unknown>;
  const fields: Record<string, string> = {
    name: clip(i.name, 120),
    organisation: clip(i.organisation, 160),
    email: clip(i.email, 200),
    role: clip(i.role, 120),
  };
  if (!fields.name || !fields.organisation) return { error: "Name and organisation are required. Ask the visitor." };
  if (!EMAIL.test(fields.email)) return { error: "That email address doesn't look valid. Ask the visitor to check it." };

  const reference = "MPP-" + crypto.randomUUID().slice(0, 6).toUpperCase();
  if (name === "request_access") {
    fields.notes = clip(i.notes, 1000);
    return { kind: "access_request", reference, fields };
  }
  if (name === "contact_team") {
    fields.category = clip(i.category, 40);
    fields.summary = clip(i.summary, 200);
    fields.message = clip(i.message, 3000);
    if (!fields.message) return { error: "The message is empty. Ask the visitor what they need." };
    return { kind: "enquiry", reference, fields };
  }
  return { error: `Unknown tool ${name}` };
}
