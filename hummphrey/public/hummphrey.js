/*!
 * HuMMphrey – MPP chat widget for ecofact.com
 * Embed:
 *   <script src="https://YOUR-WORKER/hummphrey.js" defer
 *           data-color="#3d7881" data-privacy-url="https://www.ecofact.com/privacy-policy/"></script>
 * Optional attributes: data-api (chat endpoint origin; defaults to this script's origin),
 *   data-open="true" (start opened), data-position="left".
 */
(() => {
  if (window.__hummphrey) return;
  window.__hummphrey = true;

  const script = document.currentScript;
  const cfg = {
    api: (script && script.dataset.api) || (script ? new URL(script.src).origin : ""),
    color: (script && script.dataset.color) || "#3d7881",
    privacy: (script && script.dataset.privacyUrl) || "",
    open: script && script.dataset.open === "true",
    left: script && script.dataset.position === "left",
  };
  const de = (document.documentElement.lang || navigator.language || "").toLowerCase().startsWith("de");
  const T = de
    ? {
        launcher: "Fragen zu MPP?",
        title: "HuMMphrey",
        sub: "MPP-Assistent von ECOFACT",
        hello: "Hallo, ich bin HuMMphrey. Ich beantworte Fragen zu Monitoring Peer Policies, nehme Zugangsanfragen für neue Nutzer entgegen und leite alles Weitere an das MPP-Team weiter.",
        chips: ["Was ist MPP?", "Zugang für eine Kollegin / einen Kollegen", "Wann ist das nächste Webinar?", "Kontakt zum MPP-Team"],
        placeholder: "Ihre Frage…",
        send: "Senden",
        close: "Schliessen",
        reset: "Neues Gespräch",
        note: "KI-Assistent: Antworten können Fehler enthalten. Bitte keine vertraulichen Informationen eingeben. Ihre Nachrichten werden zur Beantwortung von Anthropic verarbeitet; Anfragen an das Team enthalten Ihren Namen und Ihre E-Mail.",
        privacy: "Datenschutz",
        typing: "HuMMphrey schreibt…",
        error: "Verbindung fehlgeschlagen. Bitte versuchen Sie es erneut.",
        ref: "Referenz",
        sent: "An das MPP-Team gesendet",
      }
    : {
        launcher: "Questions about MPP?",
        title: "HuMMphrey",
        sub: "ECOFACT's MPP assistant",
        hello: "Hello, I'm HuMMphrey. I can answer questions about Monitoring Peer Policies, take access requests for new users, and pass anything else to the MPP team.",
        chips: ["What is MPP?", "Set up access for a colleague", "When is the next webinar?", "Contact the MPP team"],
        placeholder: "Ask a question…",
        send: "Send",
        close: "Close",
        reset: "New conversation",
        note: "AI assistant: answers can contain mistakes. Please don't enter confidential information. Your messages are processed by Anthropic to answer you; requests passed to the team include your name and email.",
        privacy: "Privacy",
        typing: "HuMMphrey is typing…",
        error: "Couldn't connect. Please try again.",
        ref: "Reference",
        sent: "Sent to the MPP team",
      };

  const KEY = "hummphrey.chat.v1";
  let history = [];
  try { history = JSON.parse(sessionStorage.getItem(KEY) || "[]"); } catch {}
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(history.slice(-30))); } catch {} };

  const host = document.createElement("div");
  host.id = "hummphrey";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
<style>
:host{all:initial}
*{box-sizing:border-box;font-family:inherit}
[hidden]{display:none!important}
.w{--c:${/^#[0-9a-f]{3,8}$/i.test(cfg.color) ? cfg.color : "#3d7881"};position:fixed;${cfg.left ? "left" : "right"}:20px;bottom:20px;z-index:2147483000;font:300 15px/1.55 Lato,"Helvetica Neue",Arial,sans-serif;color:#000}
.launch{display:flex;align-items:center;gap:10px;border:0;border-radius:2px;background:var(--c);color:#fff;padding:10px 18px 10px 10px;font-weight:400;font-size:15px;letter-spacing:.02em;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.18)}
.launch svg{width:28px;height:28px;flex:none}
.panel{position:absolute;${cfg.left ? "left" : "right"}:0;bottom:0;width:380px;height:min(620px,calc(100vh - 40px));background:#fff;border-radius:2px;border-top:4px solid #53a1ab;box-shadow:0 12px 36px rgba(0,0,0,.22);display:flex;flex-direction:column;overflow:hidden}
.panel[hidden],.launch[hidden]{display:none}
header{background:var(--c);color:#fff;padding:14px 12px 14px 16px;display:flex;align-items:center;gap:10px}
header svg{width:36px;height:36px;flex:none}
header b{display:block;font-size:18px;font-weight:400;letter-spacing:.01em}
header small{opacity:.9;font-size:13px;font-weight:300}
header .sp{flex:1}
.ib{background:transparent;border:0;color:#fff;width:40px;height:40px;border-radius:2px;cursor:pointer;font-size:20px;line-height:1}
.ib:hover{background:rgba(255,255,255,.15)}
.log{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:10px;background:#fff}
.m{max-width:86%;padding:10px 13px;border-radius:2px;white-space:pre-wrap;overflow-wrap:anywhere}
.m.a{background:#f2f2f2;border-left:3px solid #53a1ab;align-self:flex-start}
.m.u{background:var(--c);color:#fff;align-self:flex-end;font-weight:400}
.m.t{align-self:flex-start;background:#eef6f7;border:1px solid #98c6cd;font-size:14px}
.m.e{align-self:center;color:#a33;font-size:14px;background:none}
.typing{color:#777;font-size:14px;padding:0 16px 6px;background:#fff}
.chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 16px 10px;background:#fff}
.chips button{border:1px solid #53a1ab;background:#fff;color:#3d7881;border-radius:2px;font-weight:400;padding:7px 12px;font-size:14px;cursor:pointer}
.chips button:hover{background:#eef6f7}
form{display:flex;gap:8px;padding:10px;border-top:1px solid #e8e8e8;background:#fff}
textarea{flex:1;resize:none;border:1px solid #adadad;border-radius:2px;padding:10px 12px;font-size:16px;font-weight:300;height:44px;max-height:120px;color:#000;background:#fff}
.send{border:0;border-radius:2px;background:var(--c);color:#fff;font-weight:400;padding:0 16px;min-height:44px;cursor:pointer}
.send:disabled{opacity:.5;cursor:default}
.note{font-size:12px;color:#808080;padding:0 12px 10px;background:#fff}
.note a{color:inherit}
:focus-visible{outline:3px solid #53a1ab;outline-offset:2px}
@media (max-width:480px){.w{right:12px;left:auto;bottom:12px}.panel{position:fixed;inset:0;width:auto;height:auto;border-radius:0}}
</style>
<div class="w">
  <button class="launch" part="launcher" aria-haspopup="dialog">${icon()}<span></span></button>
  <section class="panel" role="dialog" aria-label="HuMMphrey" hidden>
    <header>${icon()}<div><b></b><small></small></div><span class="sp"></span>
      <button class="ib reset" title="" aria-label="">↺</button>
      <button class="ib close" title="" aria-label="">✕</button></header>
    <div class="log" aria-live="polite"></div>
    <div class="typing" hidden></div>
    <div class="chips"></div>
    <form><textarea rows="1" aria-label=""></textarea><button class="send"></button></form>
    <div class="note"></div>
  </section>
</div>`;

  function icon() {
    // Speech bubble with two "M"s for Monitoring Peer Policies
    return `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="20" fill="#fff" opacity=".18"/><path d="M9 12h22a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H18l-6 5v-5h-3a3 3 0 0 1-3-3V15a3 3 0 0 1 3-3z" fill="#fff"/><path d="M11 24v-8l3 4 3-4v8M19 24v-8l3 4 3-4v8" fill="none" stroke="#3d7881" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/><circle cx="29" cy="20" r="1.6" fill="#3d7881"/></svg>`;
  }

  const $ = (s) => root.querySelector(s);
  const launch = $(".launch"), panel = $(".panel"), log = $(".log"), ta = $("textarea"), send = $(".send"), chips = $(".chips"), typing = $(".typing");
  launch.querySelector("span").textContent = T.launcher;
  $("header b").textContent = T.title;
  $("header small").textContent = T.sub;
  for (const [sel, label] of [[".reset", T.reset], [".close", T.close]]) { $(sel).title = label; $(sel).setAttribute("aria-label", label); }
  ta.placeholder = T.placeholder; ta.setAttribute("aria-label", T.placeholder);
  send.textContent = T.send;
  typing.textContent = T.typing;
  const note = $(".note");
  note.textContent = T.note + " ";
  if (/^https:\/\//.test(cfg.privacy)) { const a = document.createElement("a"); a.href = cfg.privacy; a.target = "_blank"; a.rel = "noopener"; a.textContent = T.privacy; note.append(a); }

  function bubble(cls, text) {
    const d = document.createElement("div");
    d.className = "m " + cls;
    d.textContent = text;
    log.append(d);
    log.scrollTop = log.scrollHeight;
    return d;
  }
  function renderAll() {
    log.textContent = "";
    bubble("a", T.hello);
    for (const m of history) bubble(m.role === "user" ? "u" : m.ticket ? "t" : "a", m.content);
    chips.hidden = history.length > 0;
  }
  chips.innerHTML = "";
  for (const c of T.chips) {
    const b = document.createElement("button"); b.type = "button"; b.textContent = c;
    b.onclick = () => { ta.value = c; ask(); };
    chips.append(b);
  }
  renderAll();

  function open(v) {
    panel.hidden = !v; launch.hidden = v;
    if (v) setTimeout(() => ta.focus(), 30); else launch.focus();
  }
  launch.onclick = () => open(true);
  $(".close").onclick = () => open(false);
  $(".reset").onclick = () => { history = []; save(); renderAll(); ta.focus(); };
  panel.addEventListener("keydown", (e) => { if (e.key === "Escape") open(false); });
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(); } });
  ta.addEventListener("input", () => { ta.style.height = "44px"; ta.style.height = Math.min(ta.scrollHeight, 120) + "px"; });
  $("form").addEventListener("submit", (e) => { e.preventDefault(); ask(); });

  let busy = false;
  async function ask() {
    const q = ta.value.trim().slice(0, 2000);
    if (!q || busy) return;
    busy = true; send.disabled = true; ta.value = ""; ta.style.height = "44px"; chips.hidden = true;
    history.push({ role: "user", content: q }); save(); bubble("u", q);
    typing.hidden = false;
    // Only plain chat lines go to the server; ticket notes are local.
    const msgs = history.filter((m) => !m.ticket).slice(-30);
    while (msgs.length && msgs[0].role !== "user") msgs.shift();
    try {
      const r = await fetch(cfg.api + "/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: msgs.map(({ role, content }) => ({ role, content })), page: location.href }),
      });
      const data = await r.json().catch(() => ({}));
      if (!data.reply) throw new Error("no reply");
      history.push({ role: "assistant", content: data.reply });
      bubble("a", data.reply);
      for (const t of data.tickets || []) {
        if (!t.sent) continue;
        const line = `✓ ${T.sent} · ${T.ref} ${t.reference}`;
        history.push({ role: "assistant", content: line, ticket: true });
        bubble("t", line);
      }
      save();
    } catch {
      history.pop(); save();
      bubble("e", T.error);
      ta.value = q;
    } finally {
      typing.hidden = true; busy = false; send.disabled = false; ta.focus();
    }
  }

  const mount = () => { document.body.append(host); if (cfg.open) open(true); };
  if (document.body) mount(); else document.addEventListener("DOMContentLoaded", mount);
})();
