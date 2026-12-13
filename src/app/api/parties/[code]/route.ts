import { NextResponse, type NextRequest } from "next/server";
import { getPartyMember } from "@/lib/party-member";
import { rateLimitResponse } from "@/lib/rate-limit";
import { getCurrentUserId, jsonError, readJsonObject } from "@/lib/session";
import {
  canControl,
  endParty,
  getRoom,
  isPartyCode,
  sendChat,
  sendReaction,
  setHostOnly,
  setPlayback,
} from "@/lib/watch-party";
import {
  PARTY_CHAT_MAX_LENGTH,
  PARTY_REACTIONS,
  type PartyReaction,
} from "@/lib/watch-party-types";

/** Longest video position we accept, in seconds (24 hours). */
const MAX_POSITION = 24 * 60 * 60;

/**
 * One thing a viewer does in a party: playback, chat, a reaction, or (for
 * the host) changing settings or ending it. Everyone hears about it through
 * the events stream.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { code: string } },
) {
  const userId = await getCurrentUserId();
  if (!userId) return jsonError("Sign in to join the watch party.", 401);
  if (!isPartyCode(params.code)) return jsonError("Party not found.", 404);

  const [room, member, body] = await Promise.all([
    getRoom(params.code),
    getPartyMember(userId),
    readJsonObject(request),
  ]);
  if (!room || !member) return jsonError("This party has ended.", 404);
  if (!body) return jsonError("Send a JSON object.", 400);
  // Only people who are actually in the room can act in it.
  if (!room.members.has(userId)) {
    return jsonError("Join the party first.", 403);
  }

  const isHost = room.hostId === userId;

  switch (body.type) {
    case "playback": {
      const { action, position } = body;
      if (action !== "play" && action !== "pause" && action !== "seek") {
        return jsonError("Unknown playback action.", 400);
      }
      if (
        typeof position !== "number" ||
        !Number.isFinite(position) ||
        position < 0 ||
        position > MAX_POSITION
      ) {
        return jsonError("Position must be a number of seconds.", 400);
      }
      if (!canControl(room, userId)) {
        return jsonError("Only the host can control playback.", 403);
      }
      const limited = rateLimitResponse("partyPlayback", userId);
      if (limited) return limited;
      setPlayback(room, member, action, position);
      break;
    }

    case "chat": {
      const text = typeof body.text === "string" ? body.text.trim() : "";
      if (!text) return jsonError("Write a message first.", 400);
      if (text.length > PARTY_CHAT_MAX_LENGTH) {
        return jsonError(
          `Messages can be up to ${PARTY_CHAT_MAX_LENGTH} characters.`,
          400,
        );
      }
      const limited = rateLimitResponse("partyChat", userId);
      if (limited) return limited;
      sendChat(room, member, text);
      break;
    }

    case "reaction": {
      const emoji = body.emoji;
      if (!PARTY_REACTIONS.includes(emoji as PartyReaction)) {
        return jsonError("Unknown reaction.", 400);
      }
      const limited = rateLimitResponse("partyReaction", userId);
      if (limited) return limited;
      sendReaction(room, member, emoji as PartyReaction);
      break;
    }

    case "settings": {
      if (!isHost) return jsonError("Only the host can change settings.", 403);
      if (typeof body.hostOnly !== "boolean") {
        return jsonError("hostOnly must be true or false.", 400);
      }
      await setHostOnly(room, body.hostOnly);
      break;
    }

    case "end": {
      if (!isHost) return jsonError("Only the host can end the party.", 403);
      await endParty(room);
      break;
    }

    default:
      return jsonError("Unknown request.", 400);
  }

  return NextResponse.json({ ok: true });
}

/**
 * Whether a party is still running, for the "Back to watch party" card.
 * Signed-in viewers only; it says nothing about who is in it.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: { code: string } },
) {
  const userId = await getCurrentUserId();
  if (!userId) return jsonError("Sign in to see watch parties.", 401);
  if (!isPartyCode(params.code)) return NextResponse.json({ active: false });

  const room = await getRoom(params.code);
  if (!room) return NextResponse.json({ active: false });
  return NextResponse.json({
    active: true,
    isHost: room.hostId === userId,
    watching: room.members.size,
  });
}
