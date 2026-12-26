import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const actions = {
  "click link": `document.querySelector('footer a[target="_blank"][href*="github.com"]').click(); document.readyState + " " + navigator.userActivation.isActive`,
  "window.open": `String(window.open("https://example.com/aberto"))`,
  "link com noopener": `{ const l = document.createElement("a"); l.href = "https://example.com/noopener"; l.target = "_blank"; l.rel = "noopener noreferrer"; document.body.append(l); l.click(); "ok" }`,
  "link sem noopener": `{ const l = document.createElement("a"); l.href = "https://example.com/opener"; l.target = "_blank"; l.rel = "opener"; document.body.append(l); l.click(); "ok" }`,
  "location": `location.href = "https://wa.me/5511999999999"; "ok"`,
  "download": `{ const l = document.createElement("a"); l.href = URL.createObjectURL(new Blob(["dados"], {type:"application/json"})); l.download = "meus dados.json"; l.click(); "ok" }`,
  "download http": `{ const l = document.createElement("a"); l.href = "/icon.svg"; l.download = "icone.svg"; l.click(); "ok" }`,
};
const probe = async ([name, expression], index) => {
  const port = 9401 + index;
  const out = [];
  const say = (...parts) => out.push(parts.map((p) => typeof p === "string" ? p : JSON.stringify(p)).join(" "));
  const profile = mkdtempSync(path.join(tmpdir(), "encaixe-diag-"));
  const child = spawn(path.resolve("src-tauri/target/release/encaixe.exe"), [], { stdio: "inherit", env: { ...process.env, ENCAIXE_USER_DATA_DIR: profile, ENCAIXE_DEBUG_PORT: String(port) } });
  const list = async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json());
  let before = [];
  for (let n = 0; n < 60 && !before.some((t) => t.url.endsWith("/entrar")); n++) { await wait(500); before = await list().catch(() => []); }
  await wait(4000);
  const page = before.find((t) => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  const messages = [];
  ws.onmessage = ({ data }) => messages.push(String(data).slice(0, 330));
  ws.send(JSON.stringify({ id: 1, method: "Page.enable" }));
  ws.send(JSON.stringify({ id: 2, method: "Runtime.evaluate", params: { expression, userGesture: true, returnByValue: true } }));
  await wait(6000);
  say(`\n=== ${name} ===`);
  say("antes:", before.map((t) => `${t.type} ${t.url}`));
  say("depois:", (await list()).map((t) => `${t.type} ${t.url}`));
  say("cdp:", messages.join("\n     "));
  const trace = path.join(profile, "trace.txt");
  say("app:", existsSync(trace) ? readFileSync(trace, "utf8") : "(nada)");
  say("perfil:", readdirSync(profile), existsSync(path.join(profile, "opened.txt")) && readFileSync(path.join(profile, "opened.txt"), "utf8"));
  const d = path.join(profile, "downloads");
  say("downloads:", existsSync(d) ? readdirSync(d) : "(sem pasta)");
  ws.close(); child.kill();
  console.log(out.join("\n"));
};
const all = Object.entries(actions);
for (let i = 0; i < all.length; i += 2) await Promise.all(all.slice(i, i + 2).map((a, k) => probe(a, i + k)));
process.exit(0);
