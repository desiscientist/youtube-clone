"use client";

import { useEffect } from "react";

/**
 * One video at a time across all StreamBox tabs: when a video starts in one
 * tab, the others pause theirs.
 *
 * A watch-party player (marked `data-party-player`) isn't paused directly,
 * since its pause would be shared with the whole party. It gets a
 * `PLAYED_ELSEWHERE_EVENT` instead and steps away on its own: see
 * usePlaybackSync.
 */

export const PLAYED_ELSEWHERE_EVENT = "streambox:played-elsewhere";

const CHANNEL_NAME = "streambox-playback";

type Message = { type: "playing"; tabId: string };

export function PlaybackCoordinator() {
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const tabId =
      typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : String(Math.random());
    const channel = new BroadcastChannel(CHANNEL_NAME);

    // Media "play" events don't bubble, so listen while they're captured.
    const onPlay = (event: Event) => {
      if (!(event.target instanceof HTMLMediaElement)) return;
      channel.postMessage({ type: "playing", tabId } satisfies Message);
    };

    channel.onmessage = (event: MessageEvent<Message>) => {
      if (event.data?.type !== "playing" || event.data.tabId === tabId) return;
      document
        .querySelectorAll<HTMLMediaElement>("video, audio")
        .forEach((media) => {
          if (!media.paused && !media.closest("[data-party-player]")) {
            media.pause();
          }
        });
      window.dispatchEvent(new Event(PLAYED_ELSEWHERE_EVENT));
    };

    document.addEventListener("play", onPlay, true);
    return () => {
      document.removeEventListener("play", onPlay, true);
      channel.close();
    };
  }, []);

  return null;
}
