"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import type {
  PartyChatMessage,
  PartyEvent,
  PartyMember,
  PartyPlayback,
  PartyReaction,
  PartyRequest,
} from "@/lib/watch-party-types";

export type ConnectionStatus =
  "connecting" | "live" | "reconnecting" | "ended" | "lost";

export type PartyState = {
  status: ConnectionStatus;
  playback: PartyPlayback | null;
  /** Add to Date.now() to get the server's clock. */
  clockOffset: number;
  members: PartyMember[];
  hostId: string;
  hostOnly: boolean;
  chat: PartyChatMessage[];
};

export type ReactionBurst = {
  id: string;
  emoji: PartyReaction;
  by: PartyMember;
};

type Action =
  | { type: "event"; event: PartyEvent; receivedAt: number }
  | { type: "status"; status: ConnectionStatus };

const CHAT_LIMIT = 100;

function reducer(state: PartyState, action: Action): PartyState {
  if (action.type === "status") {
    // Once ended, stay ended.
    if (state.status === "ended") return state;
    return { ...state, status: action.status };
  }

  const { event, receivedAt } = action;
  switch (event.type) {
    case "state":
      return {
        status: "live",
        playback: event.playback,
        clockOffset: event.serverNow - receivedAt,
        members: event.members,
        hostId: event.hostId,
        hostOnly: event.hostOnly,
        chat: event.chat,
      };
    case "playback":
      return {
        ...state,
        playback: event.playback,
        clockOffset: event.serverNow - receivedAt,
      };
    case "presence":
      return { ...state, members: event.members };
    case "chat":
      return {
        ...state,
        chat: [...state.chat, event.message].slice(-CHAT_LIMIT),
      };
    case "settings":
      return { ...state, hostOnly: event.hostOnly };
    case "ended":
      return { ...state, status: "ended" };
    default:
      return state;
  }
}

/**
 * Connects to a watch party's live feed and keeps its state. Reactions are
 * passed to `onReaction` instead of being kept, since they're momentary.
 */
export function useParty(
  code: string,
  initial: { hostId: string; hostOnly: boolean },
  onReaction: (burst: ReactionBurst) => void,
) {
  const [state, dispatch] = useReducer(reducer, {
    status: "connecting",
    playback: null,
    clockOffset: 0,
    members: [],
    hostId: initial.hostId,
    hostOnly: initial.hostOnly,
    chat: [],
  });
  const onReactionRef = useRef(onReaction);
  onReactionRef.current = onReaction;
  // Bumping this opens a fresh connection after "lost".
  const [attempt, retry] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    const source = new EventSource(`/api/parties/${code}/events`);
    let ended = false;

    source.onmessage = (message) => {
      let event: PartyEvent;
      try {
        event = JSON.parse(message.data) as PartyEvent;
      } catch {
        return;
      }
      if (event.type === "reaction") {
        onReactionRef.current({
          id: event.id,
          emoji: event.emoji,
          by: event.by,
        });
        return;
      }
      dispatch({ type: "event", event, receivedAt: Date.now() });
      if (event.type === "ended") {
        ended = true;
        source.close();
      }
    };
    source.onerror = () => {
      if (ended) return;
      // The browser retries by itself unless the server refused us.
      dispatch({
        type: "status",
        status:
          source.readyState === EventSource.CLOSED ? "lost" : "reconnecting",
      });
    };

    return () => source.close();
  }, [code, attempt]);

  const send = useCallback(
    async (request: PartyRequest): Promise<string | null> => {
      try {
        const response = await fetch(`/api/parties/${code}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(request),
        });
        if (response.ok) return null;
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        return body?.error || "Something went wrong. Try again.";
      } catch {
        return "You're offline. Check your connection.";
      }
    },
    [code],
  );

  return { state, send, retry };
}
