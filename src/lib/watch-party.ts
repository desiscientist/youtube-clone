import { randomBytes, randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import type {
  PartyChatMessage,
  PartyEvent,
  PartyMember,
  PartyPlayback,
  PartyReaction,
  PlaybackAction,
} from "@/lib/watch-party-types";

/**
 * Live watch-party rooms.
 *
 * The party itself (code, video, host, settings) is in the database; what
 * changes second to second — playback, who's connected, recent chat — lives
 * here, in this server process. Every viewer keeps one Server-Sent Events
 * connection open (/api/parties/<code>/events) and receives each event.
 *
 * That's right for one server. To run several, publish events through Redis
 * (or similar) instead of calling listeners directly in `broadcast`, and keep
 * the room state there too.
 */

type Listener = (event: PartyEvent) => void;

type Room = {
  code: string;
  videoId: string;
  hostId: string;
  hostOnly: boolean;
  playback: PartyPlayback;
  /** Connected viewers, with how many tabs each has open. */
  members: Map<string, { member: PartyMember; connections: number }>;
  /** Pending "left" announcements, cancelled if they reconnect in time. */
  leaving: Map<string, ReturnType<typeof setTimeout>>;
  listeners: Set<Listener>;
  chat: PartyChatMessage[];
  /** When the room last had nobody connected, for clean-up. */
  emptySince: number | null;
  /**
   * Set when a party starts playing before anyone has arrived: the clock
   * starts when the first viewer connects, so nobody misses the first
   * seconds while the page loads.
   */
  startOnJoin: boolean;
};

/** Where a new party starts: where the host was in the video. */
export type PartyStart = { position: number; playing: boolean };

const CHAT_HISTORY = 50;
/** A reload shouldn't announce "left" then "joined". */
const LEAVE_GRACE_MS = 5_000;
/** Forget an empty room's live state after this long. */
const EMPTY_ROOM_TTL_MS = 30 * 60 * 1000;

const globalStore = globalThis as unknown as {
  watchPartyRooms?: Map<string, Room>;
};
// Survives dev-server hot reloads, like the rate limiter does.
const rooms = (globalStore.watchPartyRooms ??= new Map<string, Room>());

const CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

function newCode() {
  const bytes = randomBytes(6);
  return Array.from(
    bytes,
    (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length],
  ).join("");
}

export function isPartyCode(code: string) {
  return /^[a-z0-9]{6}$/.test(code);
}

/** A host's earlier party for the same video is reopened within this time. */
const REUSE_WINDOW_MS = 12 * 60 * 60 * 1000;

function cue(room: Room, start: PartyStart) {
  room.playback = {
    playing: start.playing,
    position: start.position,
    updatedAt: Date.now(),
  };
  room.startOnJoin = start.playing;
}

/**
 * Starts a watch party for a video at `start`, hosted by `hostId`.
 *
 * If the host already has a party running for this video, that one is
 * reopened instead, so leaving a party and pressing "Watch together" again
 * takes them back to it. When people are still in it, it carries on where it
 * is; when it's empty, it picks up from where the host is now.
 */
export async function startParty(
  videoId: string,
  hostId: string,
  start: PartyStart,
) {
  const recent = await prisma.watchParty.findFirst({
    where: {
      hostId,
      videoId,
      endedAt: null,
      createdAt: { gte: new Date(Date.now() - REUSE_WINDOW_MS) },
    },
    orderBy: { createdAt: "desc" },
  });
  if (recent) {
    const room = await getRoom(recent.code);
    if (room) {
      if (room.members.size === 0) cue(room, start);
      return { code: recent.code, reused: true };
    }
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newCode();
    const exists = await prisma.watchParty.findUnique({ where: { code } });
    if (exists) continue;
    await prisma.watchParty.create({
      data: { code, videoId, hostId, position: start.position },
    });
    const room = await getRoom(code);
    if (room) cue(room, start);
    return { code, reused: false };
  }
  throw new Error("Couldn't find a free party code.");
}

/** Call as a viewer connects, before sending them the state. */
export function startClockIfWaiting(room: Room) {
  if (!room.startOnJoin) return;
  room.startOnJoin = false;
  room.playback = { ...room.playback, updatedAt: Date.now() };
}

function sweepRooms(now: number) {
  rooms.forEach((room, code) => {
    if (room.emptySince !== null && now - room.emptySince > EMPTY_ROOM_TTL_MS) {
      rooms.delete(code);
    }
  });
}

/** The live room for a party that hasn't ended, loading it if needed. */
export async function getRoom(code: string) {
  const now = Date.now();
  sweepRooms(now);
  const existing = rooms.get(code);
  if (existing) return existing;

  const party = await prisma.watchParty.findUnique({ where: { code } });
  if (!party || party.endedAt) return null;

  // Another request may have loaded it while we waited on the database.
  const raced = rooms.get(code);
  if (raced) return raced;

  const room: Room = {
    code,
    videoId: party.videoId,
    hostId: party.hostId,
    hostOnly: party.hostOnly,
    // Picks up where it was when everyone left.
    playback: { playing: false, position: party.position, updatedAt: now },
    members: new Map(),
    leaving: new Map(),
    listeners: new Set(),
    chat: [],
    emptySince: now,
    startOnJoin: false,
  };
  rooms.set(code, room);
  return room;
}

function broadcast(room: Room, event: PartyEvent) {
  room.listeners.forEach((listener) => {
    try {
      listener(event);
    } catch {
      // A closed connection; its clean-up removes the listener.
    }
  });
}

function memberList(room: Room) {
  return Array.from(room.members.values(), (entry) => entry.member);
}

function addChat(room: Room, message: Omit<PartyChatMessage, "id" | "at">) {
  const full: PartyChatMessage = {
    ...message,
    id: randomUUID(),
    at: Date.now(),
  };
  room.chat.push(full);
  if (room.chat.length > CHAT_HISTORY) room.chat.shift();
  broadcast(room, { type: "chat", message: full });
}

function announce(room: Room, text: string) {
  addChat(room, { kind: "system", user: null, text });
}

/** Where the video is right now, by the server's clock. */
export function currentPosition(playback: PartyPlayback, now = Date.now()) {
  return playback.playing
    ? playback.position + (now - playback.updatedAt) / 1000
    : playback.position;
}

export function snapshot(room: Room): PartyEvent {
  return {
    type: "state",
    serverNow: Date.now(),
    playback: room.playback,
    members: memberList(room),
    hostId: room.hostId,
    hostOnly: room.hostOnly,
    chat: room.chat,
  };
}

/**
 * Connects a viewer. `listener` gets every event from now on; call the
 * returned function when their connection closes.
 */
export function joinRoom(room: Room, member: PartyMember, listener: Listener) {
  room.listeners.add(listener);
  room.emptySince = null;

  const pendingLeave = room.leaving.get(member.id);
  if (pendingLeave) {
    clearTimeout(pendingLeave);
    room.leaving.delete(member.id);
  }

  const entry = room.members.get(member.id);
  if (entry) {
    entry.connections += 1;
    entry.member = member;
  } else {
    room.members.set(member.id, { member, connections: 1 });
    // Only announce people who weren't here a moment ago.
    if (!pendingLeave) announce(room, `${member.name} joined`);
    broadcast(room, { type: "presence", members: memberList(room) });
  }

  return () => {
    room.listeners.delete(listener);
    const current = room.members.get(member.id);
    if (!current) return;
    current.connections -= 1;
    if (current.connections > 0) return;

    room.leaving.set(
      member.id,
      setTimeout(() => {
        room.leaving.delete(member.id);
        const latest = room.members.get(member.id);
        if (!latest || latest.connections > 0) return;
        room.members.delete(member.id);
        broadcast(room, { type: "presence", members: memberList(room) });
        announce(room, `${member.name} left`);
        if (room.members.size === 0) {
          room.emptySince = Date.now();
          // Nobody's watching: hold the video where it is.
          if (room.playback.playing && !room.startOnJoin) {
            room.playback = {
              playing: false,
              position: currentPosition(room.playback),
              updatedAt: Date.now(),
            };
          }
          // Remembered in case the server restarts or forgets the room.
          void prisma.watchParty
            .update({
              where: { code: room.code },
              data: { position: room.playback.position },
            })
            .catch(() => undefined);
        }
      }, LEAVE_GRACE_MS),
    );
  };
}

export function canControl(room: Room, userId: string) {
  return !room.hostOnly || room.hostId === userId;
}

function formatClock(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

export function setPlayback(
  room: Room,
  by: PartyMember,
  action: PlaybackAction,
  position: number,
) {
  const now = Date.now();
  const playing =
    action === "play"
      ? true
      : action === "pause"
        ? false
        : room.playback.playing;
  room.playback = { playing, position, updatedAt: now };
  broadcast(room, {
    type: "playback",
    serverNow: now,
    playback: room.playback,
    action,
    by,
  });

  const at = formatClock(position);
  announce(
    room,
    action === "play"
      ? `${by.name} played from ${at}`
      : action === "pause"
        ? `${by.name} paused at ${at}`
        : `${by.name} jumped to ${at}`,
  );
}

export function sendChat(room: Room, user: PartyMember, text: string) {
  addChat(room, { kind: "user", user, text });
}

export function sendReaction(
  room: Room,
  by: PartyMember,
  emoji: PartyReaction,
) {
  broadcast(room, { type: "reaction", id: randomUUID(), emoji, by });
}

export async function setHostOnly(room: Room, hostOnly: boolean) {
  await prisma.watchParty.update({
    where: { code: room.code },
    data: { hostOnly },
  });
  room.hostOnly = hostOnly;
  broadcast(room, { type: "settings", hostOnly });
  announce(
    room,
    hostOnly
      ? "Only the host can control playback now"
      : "Everyone can control playback now",
  );
}

export async function endParty(room: Room) {
  await prisma.watchParty.update({
    where: { code: room.code },
    data: { endedAt: new Date() },
  });
  broadcast(room, { type: "ended" });
  room.leaving.forEach((timer) => clearTimeout(timer));
  rooms.delete(room.code);
}
