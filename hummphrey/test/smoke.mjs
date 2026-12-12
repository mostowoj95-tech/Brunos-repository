// Runs the worker with `wrangler dev` against the mock server and checks the main paths.
import { spawn } from "node:child_process";
import { writeFileSync, rmSync } from "node:fs";
import assert from "node:assert/strict";
import { start, hooks, requests } from "./mock-server.mjs";

const MOCK = 8788, WORKER = 8799, ORIGIN = "https://www.ecofact.com";
writeFileSync(".dev.vars", `ANTHROPIC_API_KEY=test\nANTHROPIC_BASE_URL=http://127.0.0.1:${MOCK}\nHANDOFF_WEBHOOK_URL=http://127.0.0.1:${MOCK}/hook\n`);
const mock = await start(MOCK);
const wr = spawn("npx", ["wrangler", "dev", "--port", String(WORKER), "--ip", "127.0.0.1"], { detached: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, WRANGLER_SEND_METRICS: "false" } });
let log = ""; wr.stdout.on("data", (d) => (log += d)); wr.stderr.on("data", (d) => (log += d));
const base = `http://127.0.0.1:${WORKER}`;
const post = (body, origin = ORIGIN) => fetch(base + "/api/chat", { method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify(body) });

try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(base + "/api/health")).ok) break; } catch {}
    if (i % 10 === 0) console.log("waiting for wrangler…", i);
    if (i > 60) throw new Error("wrangler did not start:\n" + log);
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.log("wrangler ready");
  // 1. plain question
  let r = await post({ messages: [{ role: "user", content: "What is MPP?" }] });
  let j = await r.json();
  assert.equal(r.status, 200); assert.equal(j.reply, "MPP tracks 20 banks.");
  assert.equal(r.headers.get("access-control-allow-origin"), ORIGIN);
  const sent = requests[0];
  assert.equal(sent.body.model, "claude-opus-5-5");
  assert.equal(sent.body.fallbacks, "default");
  assert.match(sent.headers["anthropic-beta"], /server-side-fallback-2026-07-01/);
  assert.match(sent.body.system[0].text, /HuMMphrey/);
  console.log("ok  plain question");

  // 2. access request -> tool -> webhook
  r = await post({ messages: [{ role: "user", content: "I need access for Ada" }], page: "https://www.ecofact.com/monitoring-peer-policies/" });
  j = await r.json();
  assert.equal(j.tickets.length, 1); assert.equal(j.tickets[0].sent, true);
  assert.match(j.reply, /Reference MPP-/);
  assert.equal(hooks.length, 1); assert.equal(hooks[0].kind, "access_request"); assert.equal(hooks[0].email, "ada@testbank.example");
  assert.equal(hooks[0].card.type, "AdaptiveCard");
  assert.match(hooks[0].checklist, /OnePageCRM/);
  assert.match(JSON.stringify(hooks[0].card), /Set-up checklist/);
  console.log("ok  access request reaches the hand-off webhook");

  // 3. wrong origin refused
  r = await post({ messages: [{ role: "user", content: "hi" }] }, "https://evil.example");
  assert.equal(r.status, 403); console.log("ok  other websites are refused");

  // 4. malformed input refused
  r = await post({ messages: [{ role: "assistant", content: "hi" }] });
  assert.equal(r.status, 400); console.log("ok  malformed history rejected");

  // 5. widget served
  r = await fetch(base + "/hummphrey.js");
  assert.equal(r.status, 200); assert.match(await r.text(), /HuMMphrey/); console.log("ok  widget script served");
  console.log("\nAll smoke tests passed.");
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  try { process.kill(-wr.pid, "SIGTERM"); } catch {}
  rmSync(".dev.vars", { force: true });
  mock.closeAllConnections?.(); mock.close();
  setTimeout(() => process.exit(), 500);
}
