// Cloudflare Worker that relays Frame Window's level downloads to RobTop's
// servers, which refuse requests from most cloud hosts (Vercel included) but
// accept them from Cloudflare's network.
//
// Deploy: Cloudflare dashboard → Workers & Pages → Create → "Hello World"
// worker, replace its code with this file, Deploy. Then set GD_PROXY_URL to
// the worker's URL (https://<name>.<account>.workers.dev) in the Vercel
// project's environment variables and redeploy.
//
// Optional: set a secret RELAY_KEY on the worker and the same value as
// GD_PROXY_KEY on Vercel, so only the site can use the relay.
//
// It only ever downloads one level by numeric ID; it cannot be pointed at
// anything else.

const ENDPOINT = "https://www.boomlings.com/database/downloadGJLevel22.php";
const SECRET = "Wmfd2893gb7";

export default {
  async fetch(request, env) {
    if (env.RELAY_KEY && request.headers.get("x-relay-key") !== env.RELAY_KEY) {
      return new Response("forbidden", { status: 403 });
    }
    const id = new URL(request.url).searchParams.get("id") ?? "";
    if (!/^\d{1,10}$/.test(id)) return new Response("bad id", { status: 400 });

    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "" },
      body: new URLSearchParams({ levelID: id, secret: SECRET }).toString(),
    });
    return new Response(await res.text(), {
      status: res.status,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  },
};
