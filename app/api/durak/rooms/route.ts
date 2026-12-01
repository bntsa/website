import { NextResponse } from "next/server";
import { append, exists, isPersistent } from "@/lib/durak/store";
import { parseConfig, playerId } from "@/lib/durak/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Room codes are read aloud and typed on phones, so the alphabet drops the
 * characters people confuse: no O/0, no I/1, no S/5.
 */
const ALPHABET = "ABCDEFGHJKLMNPQRTUVWXYZ2346789";
const CODE_LENGTH = 5;

function mintCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

/** Create a party and seat its host. Returns the code to share. */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }

  const { pid, name, seed } = (body ?? {}) as Record<string, unknown>;
  const id = playerId(pid);
  const host = typeof name === "string" ? name.trim().slice(0, 18) : "";
  if (!id || !host) {
    return NextResponse.json({ error: "name required" }, { status: 400 });
  }

  // Collisions are vanishingly unlikely at 30^5, but a retaken code would drop
  // a stranger into someone else's game, so check before claiming one.
  let code = "";
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = mintCode();
    if (!(await exists(candidate))) {
      code = candidate;
      break;
    }
  }
  if (!code) {
    return NextResponse.json({ error: "could not allocate a code" }, { status: 503 });
  }

  const shuffleSeed =
    typeof seed === "string" && /^[a-z0-9]{4,32}$/.test(seed)
      ? seed
      : crypto.randomUUID().replace(/-/g, "").slice(0, 16);

  await append(code, {
    t: "create",
    pid: id,
    name: host,
    seed: shuffleSeed,
    config: parseConfig((body as Record<string, unknown>).config),
  });

  return NextResponse.json({ code, persistent: isPersistent() });
}
