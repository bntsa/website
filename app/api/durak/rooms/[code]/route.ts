import { NextResponse } from "next/server";
import { append, isPersistent, LOG_FULL, NO_ROOM, poll } from "@/lib/durak/store";
import { parseAction, playerId } from "@/lib/durak/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CODE_RE = /^[A-Z0-9]{4,8}$/;

const noStore = { "Cache-Control": "no-store" };

function normalize(raw: string): string | null {
  const code = raw.toUpperCase().trim();
  return CODE_RE.test(code) ? code : null;
}

/**
 * The polling endpoint: hand back every action after `since`, and refresh the
 * caller's presence in the same round trip. Clients pace their own calls (see
 * `useRoom`), so this stays a single cheap read.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  const code = normalize((await params).code);
  if (!code) return NextResponse.json({ error: "bad code" }, { status: 400 });

  const url = new URL(req.url);
  const since = Math.max(0, Number(url.searchParams.get("since") ?? 0) || 0);
  const me = playerId(url.searchParams.get("me"));

  const slice = await poll(code, since, me);
  if (slice.seq === 0 && since === 0) {
    return NextResponse.json({ error: "no such room" }, { status: 404, headers: noStore });
  }

  // `now` lets the client measure its offset from the server clock, so move
  // timers count down against the same deadline on every device.
  //
  // `ephemeral` is the deployment warning: without Redis the rooms live in one
  // server process, which is fine for `next dev` but silently loses games on a
  // serverless host, where consecutive requests need not reach the same
  // instance. Only flagged in production so local play stays quiet.
  return NextResponse.json(
    {
      ...slice,
      now: Date.now(),
      ephemeral: process.env.NODE_ENV === "production" && !isPersistent(),
    },
    { headers: noStore },
  );
}

/** Append one action to the room's log. */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  const code = normalize((await params).code);
  if (!code) return NextResponse.json({ error: "bad code" }, { status: 400 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }

  const action = parseAction((body as Record<string, unknown>)?.action);
  if (!action) return NextResponse.json({ error: "bad action" }, { status: 400 });
  if (action.t === "create") {
    return NextResponse.json({ error: "use POST /api/durak/rooms" }, { status: 400 });
  }
  // The append script checks the room exists as part of the same write, so
  // there is no separate round trip (and no race) for that.
  const seq = await append(code, action);
  if (seq === NO_ROOM) {
    return NextResponse.json({ error: "no such room" }, { status: 404, headers: noStore });
  }
  if (seq === LOG_FULL) {
    return NextResponse.json({ error: "room log is full" }, { status: 507, headers: noStore });
  }
  return NextResponse.json({ seq }, { headers: noStore });
}
