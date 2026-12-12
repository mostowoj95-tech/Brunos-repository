// Stands in for the Anthropic API and the Power Automate webhook during local tests.
import http from "node:http";
export const hooks = [];
export const requests = [];
export function start(port) {
  const srv = http.createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    const j = body ? JSON.parse(body) : {};
    if (req.url === "/hook") { hooks.push(j); res.writeHead(202).end(); return; }
    if (req.url.startsWith("/v1/messages")) {
      requests.push({ headers: req.headers, body: j });
      const last = j.messages[j.messages.length - 1];
      const base = { id: "msg_x", type: "message", role: "assistant", model: j.model, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } };
      let out;
      if (Array.isArray(last.content) && last.content[0]?.type === "tool_result") {
        out = { ...base, stop_reason: "end_turn", content: [{ type: "text", text: "Done: " + last.content[0].content }] };
      } else if (/access/i.test(String(last.content))) {
        out = { ...base, stop_reason: "tool_use", content: [
          { type: "text", text: "I'll pass that on." },
          { type: "tool_use", id: "toolu_1", name: "request_access", input: { name: "Ada Test", organisation: "Test Bank", email: "ada@testbank.example", role: "Analyst", notes: "" } },
        ] };
      } else {
        out = { ...base, stop_reason: "end_turn", content: [{ type: "text", text: "MPP tracks 20 banks." }] };
      }
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(out));
      return;
    }
    res.writeHead(404).end();
  });
  return new Promise((r) => srv.listen(port, () => r(srv)));
}
