// Home relay for Frame Window's level downloads.
//
// RobTop's servers refuse requests from hosting companies, VPNs and
// Cloudflare (they're filtered by network), but accept home connections. This
// tiny server runs on a computer at home and fetches levels for the site;
// the site reaches it over a private Tailscale network, so it is never on the
// public internet.
//
//   node scripts/gd/home-relay.mjs
//
// Settings (environment variables, all optional):
//   RELAY_PORT  port to listen on (default 8787)
//   RELAY_KEY   shared secret; the site sends it as GD_PROXY_KEY. If unset,
//               the first line of ~/.gd-relay-key is used. With no key at all,
//               every request is accepted.
//
// It only ever downloads one level by numeric ID: GET /?id=<number>.
// No dependencies; needs Node 18 or newer.

import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const ENDPOINT = "https://www.boomlings.com/database/downloadGJLevel22.php";
const SECRET = "Wmfd2893gb7";
const PORT = Number(process.env.RELAY_PORT || 8787);

function loadKey() {
  if (process.env.RELAY_KEY) return process.env.RELAY_KEY.trim();
  try {
    return readFileSync(join(homedir(), ".gd-relay-key"), "utf8").split(/\r?\n/)[0].trim();
  } catch {
    return "";
  }
}
const KEY = loadKey();

const log = (...a) => console.log(new Date().toISOString(), ...a);

createServer(async (req, res) => {
  const send = (status, body) => {
    res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(body);
  };
  try {
    const url = new URL(req.url ?? "/", "http://relay");
    if (req.method !== "GET" || url.pathname !== "/") return send(404, "not found");
    if (KEY && req.headers["x-relay-key"] !== KEY) return send(403, "forbidden");
    const id = url.searchParams.get("id") ?? "";
    if (!/^\d{1,10}$/.test(id)) return send(400, "bad id");

    const upstream = await fetch(ENDPOINT, {
      method: "POST",
      // RobTop rejects browser-like user agents; an empty one is accepted.
      headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "" },
      body: new URLSearchParams({ levelID: id, secret: SECRET }).toString(),
      signal: AbortSignal.timeout(15_000),
    });
    const text = await upstream.text();
    log(`level ${id}: ${upstream.status}, ${text.length} bytes`);
    send(upstream.status, text);
  } catch (e) {
    log("error:", e.message);
    send(502, `relay error: ${e.message}`);
  }
}).listen(PORT, () => {
  log(`Frame Window relay listening on port ${PORT}${KEY ? " (key required)" : " (no key set: open to anyone who can reach it)"}`);
});
