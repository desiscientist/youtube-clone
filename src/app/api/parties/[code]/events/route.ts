import { getPartyMember } from "@/lib/party-member";
import { getCurrentUserId, jsonError } from "@/lib/session";
import {
  getRoom,
  isPartyCode,
  joinRoom,
  snapshot,
  startClockIfWaiting,
} from "@/lib/watch-party";
import type { PartyEvent } from "@/lib/watch-party-types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Keeps proxies from closing a quiet connection. */
const HEARTBEAT_MS = 15_000;

/**
 * The live feed for one viewer: a Server-Sent Events stream that starts with
 * the party's full state and then carries every change.
 */
export async function GET(
  request: Request,
  { params }: { params: { code: string } },
) {
  const userId = await getCurrentUserId();
  if (!userId) return jsonError("Sign in to join the watch party.", 401);
  if (!isPartyCode(params.code)) return jsonError("Party not found.", 404);

  const [room, member] = await Promise.all([
    getRoom(params.code),
    getPartyMember(userId),
  ]);
  if (!room || !member) return jsonError("This party has ended.", 404);

  const encoder = new TextEncoder();
  let cleanup = () => undefined as void;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };
      const sendEvent = (event: PartyEvent) =>
        send(`data: ${JSON.stringify(event)}\n\n`);

      // Ask browsers to wait a moment before reconnecting after a drop.
      send("retry: 2000\n\n");
      // The full state first, then live changes (starting with "you joined").
      startClockIfWaiting(room);
      sendEvent(snapshot(room));
      const leave = joinRoom(room, member, (event) => {
        sendEvent(event);
        if (event.type === "ended") cleanup();
      });
      const heartbeat = setInterval(() => send(": ping\n\n"), HEARTBEAT_MS);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        leave();
        try {
          controller.close();
        } catch {
          // Already closed by the client.
        }
      };
      request.signal.addEventListener("abort", () => cleanup());
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      // no-transform stops compression from buffering the stream.
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
