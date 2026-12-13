import { NextResponse, type NextRequest } from "next/server";
import { findViewableVideo } from "@/lib/access";
import { rateLimitResponse } from "@/lib/rate-limit";
import { getCurrentUserId, jsonError, readJsonObject } from "@/lib/session";
import { startParty } from "@/lib/watch-party";

/** Longest video position we accept, in seconds (24 hours). */
const MAX_POSITION = 24 * 60 * 60;

/**
 * Starts a watch party for a video, from where the host is in it, or
 * reopens the host's running party for that video. Returns its code.
 */
export async function POST(request: NextRequest) {
  const userId = await getCurrentUserId();
  if (!userId) return jsonError("Sign in to start a watch party.", 401);
  const limited = rateLimitResponse("partyCreate", userId);
  if (limited) return limited;

  const body = await readJsonObject(request);
  const videoId = body?.videoId;
  if (typeof videoId !== "string" || videoId.length > 64) {
    return jsonError("Choose a video to watch together.", 400);
  }

  const video = await findViewableVideo(videoId, userId);
  if (!video || video.status !== "READY") {
    return jsonError("Video not found.", 404);
  }
  // Guests couldn't see a private video, so it can't be shared this way.
  if (video.visibility === "PRIVATE") {
    return jsonError("Private videos can't be watched in a party.", 400);
  }

  const position =
    typeof body?.position === "number" &&
    Number.isFinite(body.position) &&
    body.position >= 0 &&
    body.position <= MAX_POSITION
      ? body.position
      : 0;
  const playing = body?.playing === true;

  const { code, reused } = await startParty(video.id, userId, {
    position,
    playing,
  });
  return NextResponse.json({ code, reused }, { status: reused ? 200 : 201 });
}
