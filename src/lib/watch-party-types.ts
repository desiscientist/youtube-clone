/** Shapes shared by the watch-party server and the party page. */

export type PartyMember = {
  id: string;
  name: string;
  image: string | null;
};

/**
 * Where the shared video is. While playing, the expected position at a given
 * moment is `position + (now - updatedAt) / 1000`, using the server's clock.
 */
export type PartyPlayback = {
  playing: boolean;
  position: number;
  /** Server time (ms) when `position` was true. */
  updatedAt: number;
};

export type PartyChatMessage = {
  id: string;
  /** "system" messages describe what happened, e.g. "Mila joined". */
  kind: "user" | "system";
  user: PartyMember | null;
  text: string;
  at: number;
};

export const PARTY_REACTIONS = ["😂", "🔥", "😮", "❤️", "👏"] as const;
export type PartyReaction = (typeof PARTY_REACTIONS)[number];

export const PARTY_CHAT_MAX_LENGTH = 300;

/** Events the server pushes to everyone in a party. */
export type PartyEvent =
  | {
      type: "state";
      serverNow: number;
      playback: PartyPlayback;
      members: PartyMember[];
      hostId: string;
      hostOnly: boolean;
      chat: PartyChatMessage[];
    }
  | {
      type: "playback";
      serverNow: number;
      playback: PartyPlayback;
      action: PlaybackAction;
      by: PartyMember;
    }
  | { type: "presence"; members: PartyMember[] }
  | { type: "chat"; message: PartyChatMessage }
  | { type: "reaction"; id: string; emoji: PartyReaction; by: PartyMember }
  | { type: "settings"; hostOnly: boolean }
  | { type: "ended" };

export type PlaybackAction = "play" | "pause" | "seek";

/** What a viewer can ask the server to do, as POST /api/parties/<code>. */
export type PartyRequest =
  | { type: "playback"; action: PlaybackAction; position: number }
  | { type: "chat"; text: string }
  | { type: "reaction"; emoji: PartyReaction }
  | { type: "settings"; hostOnly: boolean }
  | { type: "end" };
