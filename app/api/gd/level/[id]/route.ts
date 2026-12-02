import { NextResponse } from "next/server";
import { gunzipSync, inflateSync } from "node:zlib";

export const runtime = "nodejs";

/**
 * Downloads a Geometry Dash level from RobTop's servers and returns its
 * decoded level string. The browser can't do this itself: the endpoint has no
 * CORS headers and rejects requests that carry a browser User-Agent.
 */
const ENDPOINT = "https://www.boomlings.com/database/downloadGJLevel22.php";
const SECRET = "Wmfd2893gb7";

const DIFFICULTY: Record<string, string> = {
  "0": "N/A",
  "10": "Easy",
  "20": "Normal",
  "30": "Hard",
  "40": "Harder",
  "50": "Insane",
};
const DEMON: Record<string, string> = {
  "3": "Easy Demon",
  "4": "Medium Demon",
  "0": "Hard Demon",
  "5": "Insane Demon",
  "6": "Extreme Demon",
};
const LENGTH = ["Tiny", "Short", "Medium", "Long", "XL", "Platformer"];

function decodeLevelString(raw: string): string {
  if (!raw) return "";
  // Very old levels are stored uncompressed.
  if (raw.startsWith("kS") || raw.includes(";1,")) return raw;
  const b64 = raw.replace(/-/g, "+").replace(/_/g, "/");
  const buf = Buffer.from(b64, "base64");
  try {
    return gunzipSync(buf).toString("utf8");
  } catch {
    return inflateSync(buf).toString("utf8");
  }
}

async function direct(id: string): Promise<string> {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "" },
    body: new URLSearchParams({ levelID: id, secret: SECRET }).toString(),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return text;
}

/**
 * RobTop's Cloudflare setup answers 403 to hosting providers, VPNs and
 * Cloudflare Workers alike (it filters by network), but accepts home
 * connections. So a deployment can name a relay running at home —
 * scripts/gd/home-relay.mjs, reached over Tailscale. GD_PROXY_URL is its URL
 * (the level ID is appended as ?id=), GD_PROXY_KEY its shared secret.
 */
async function viaProxy(id: string): Promise<string> {
  const base = process.env.GD_PROXY_URL;
  if (!base) throw new Error("no relay configured");
  const url = new URL(base);
  url.searchParams.set("id", id);
  const headers: Record<string, string> = {};
  if (process.env.GD_PROXY_KEY) headers["x-relay-key"] = process.env.GD_PROXY_KEY;
  const res = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(15_000) });
  const text = await res.text();
  if (!res.ok) throw new Error(`relay HTTP ${res.status}`);
  return text;
}

async function download(id: string): Promise<string> {
  let first: Error;
  try {
    return await direct(id);
  } catch (e) {
    first = e as Error;
  }
  if (!process.env.GD_PROXY_URL) throw first;
  try {
    return await viaProxy(id);
  } catch (e) {
    throw new Error(`${first.message}; ${(e as Error).message}`);
  }
}

function parseResponse(text: string): Record<string, string> {
  const main = text.split("#")[0];
  const parts = main.split(":");
  const out: Record<string, string> = {};
  for (let i = 0; i + 1 < parts.length; i += 2) out[parts[i]] = parts[i + 1];
  return out;
}

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^\d{1,10}$/.test(id)) {
    return NextResponse.json({ error: "Level IDs are numbers." }, { status: 400 });
  }

  let text: string;
  try {
    text = await download(id);
  } catch (e) {
    return NextResponse.json(
      { error: `The Geometry Dash servers didn't answer (${(e as Error).message}).`, blocked: true },
      { status: 502 },
    );
  }

  if (text.trim() === "-1" || !text.includes(":")) {
    return NextResponse.json(
      {
        error:
          "No level with that ID. (The official main levels such as Stereo Madness aren't stored online, so they can't be downloaded.)",
      },
      { status: 404 },
    );
  }

  const f = parseResponse(text);
  let levelString: string;
  try {
    levelString = decodeLevelString(f["4"] ?? "");
  } catch {
    return NextResponse.json({ error: "The level data couldn't be decoded." }, { status: 502 });
  }
  if (!levelString) {
    return NextResponse.json({ error: "The level came back empty." }, { status: 502 });
  }

  let description = "";
  try {
    description = Buffer.from((f["3"] ?? "").replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
  } catch {
    /* descriptions are optional */
  }

  const isDemon = f["17"] === "1";
  const auto = f["25"] === "1";
  const difficulty = auto ? "Auto" : isDemon ? (DEMON[f["43"] ?? ""] ?? "Demon") : (DIFFICULTY[f["9"] ?? "0"] ?? "N/A");

  return NextResponse.json(
    {
      id: Number(id),
      name: f["2"] ?? `Level ${id}`,
      description,
      difficulty,
      stars: Number(f["18"] ?? 0),
      length: LENGTH[Number(f["15"] ?? 0)] ?? "Unknown",
      downloads: Number(f["10"] ?? 0),
      likes: Number(f["14"] ?? 0),
      gameVersion: Number(f["13"] ?? 0),
      levelString,
    },
    // Levels can be updated by their creators, but rarely; an hour of caching
    // keeps repeat analyses from hammering RobTop's servers.
    { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } },
  );
}
