"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PLAYED_ELSEWHERE_EVENT } from "@/components/playback-coordinator";
import type {
  PartyPlayback,
  PartyRequest,
  PlaybackAction,
} from "@/lib/watch-party-types";

/** Further apart than this (seconds), and we jump to the shared position. */
const DRIFT_TOLERANCE = 1.5;
/** How often to check whether this viewer has fallen behind. */
const DRIFT_CHECK_MS = 2000;
/** Treat the video as finished this close to its end. */
const END_MARGIN = 0.25;

type Options = {
  video: HTMLVideoElement | null;
  playback: PartyPlayback | null;
  clockOffset: number;
  canControl: boolean;
  send: (request: PartyRequest) => Promise<string | null>;
  /** Something went wrong, or this viewer isn't allowed to do that. */
  onNotice: (message: string) => void;
};

/**
 * Keeps a <video> element in step with the party.
 *
 * The server holds the truth: "playing from 4:12 since this moment". Remote
 * changes are applied to the element; the viewer's own play, pause, and seeks
 * are sent to the server (or undone, when only the host may control). Events
 * caused by applying a remote change are recognised because they already
 * match the shared state, so they aren't echoed back.
 *
 * When the viewer starts a video in another tab, this viewer "steps away":
 * their player pauses and stops following the party, without pausing it for
 * anyone else, until they rejoin.
 */
export function usePlaybackSync({
  video,
  playback,
  clockOffset,
  canControl,
  send,
  onNotice,
}: Options) {
  // The latest shared state, updated optimistically for our own actions so
  // the drift check doesn't fight us before the server echoes them.
  const remote = useRef(playback);
  const offset = useRef(clockOffset);
  const control = useRef(canControl);
  const notice = useRef(onNotice);
  control.current = canControl;
  notice.current = onNotice;
  // The browser refused to start playback without a click (autoplay rules).
  const [blocked, setBlocked] = useState(false);
  // Watching something else in another tab; the party carries on without us.
  const [away, setAway] = useState(false);
  const awayRef = useRef(false);

  const expected = useCallback((element: HTMLVideoElement) => {
    const state = remote.current;
    if (!state) return element.currentTime;
    const position = state.playing
      ? state.position + (Date.now() + offset.current - state.updatedAt) / 1000
      : state.position;
    return element.duration ? Math.min(position, element.duration) : position;
  }, []);

  /** Is the party actually playing, rather than "playing" past the end? */
  const activelyPlaying = useCallback(
    (element: HTMLVideoElement) =>
      Boolean(remote.current?.playing) &&
      !(element.duration && expected(element) >= element.duration - END_MARGIN),
    [expected],
  );

  const apply = useCallback(() => {
    const element = video;
    const state = remote.current;
    if (!element || !state || element.readyState < 1 || awayRef.current) {
      return;
    }

    const target = expected(element);
    if (Math.abs(element.currentTime - target) > DRIFT_TOLERANCE) {
      element.currentTime = target;
    }
    if (activelyPlaying(element)) {
      if (element.paused) {
        element
          .play()
          .then(() => setBlocked(false))
          .catch(() => setBlocked(true));
      }
    } else if (!state.playing && !element.paused) {
      element.pause();
    }
  }, [video, expected, activelyPlaying]);

  // Remote changes.
  useEffect(() => {
    remote.current = playback;
    offset.current = clockOffset;
    apply();
  }, [playback, clockOffset, apply]);

  // The viewer's own actions, and catching up after buffering.
  useEffect(() => {
    const element = video;
    if (!element) return;

    const share = (action: PlaybackAction) => {
      const position = element.currentTime;
      remote.current = {
        playing:
          action === "play"
            ? true
            : action === "pause"
              ? false
              : (remote.current?.playing ?? false),
        position,
        updatedAt: Date.now() + offset.current,
      };
      void send({ type: "playback", action, position }).then((error) => {
        if (error) notice.current(error);
      });
    };

    const denied = () =>
      notice.current("Only the host can control playback in this party.");

    const onPlay = () => {
      setBlocked(false);
      if (awayRef.current) {
        // Pressing play here is coming back: catch up with the party.
        awayRef.current = false;
        setAway(false);
        apply();
        return;
      }
      if (activelyPlaying(element)) return; // Ours, or already shared.
      if (!control.current) {
        element.pause();
        denied();
        return;
      }
      share("play");
    };

    const onPause = () => {
      if (awayRef.current) return; // Stepping away, not pausing the party.
      if (element.ended || !activelyPlaying(element)) return;
      if (!control.current) {
        void element.play().catch(() => undefined);
        denied();
        return;
      }
      share("pause");
    };

    const onSeeked = () => {
      if (awayRef.current) return;
      const target = expected(element);
      if (Math.abs(element.currentTime - target) <= DRIFT_TOLERANCE) return;
      if (!control.current) {
        element.currentTime = target;
        denied();
        return;
      }
      share("seek");
    };

    const drift = window.setInterval(() => {
      // Still buffering: wait, then catch up once it can play again.
      if (awayRef.current || element.paused || element.readyState < 3) return;
      if (!activelyPlaying(element)) return;
      if (Math.abs(element.currentTime - expected(element)) > DRIFT_TOLERANCE) {
        element.currentTime = expected(element);
      }
    }, DRIFT_CHECK_MS);

    // Another StreamBox tab started a video: step away from the party.
    const onPlayedElsewhere = () => {
      awayRef.current = true;
      setAway(true);
      setBlocked(false);
      element.pause();
    };
    window.addEventListener(PLAYED_ELSEWHERE_EVENT, onPlayedElsewhere);

    element.addEventListener("play", onPlay);
    element.addEventListener("pause", onPause);
    element.addEventListener("seeked", onSeeked);
    element.addEventListener("loadedmetadata", apply);
    apply();
    return () => {
      window.clearInterval(drift);
      window.removeEventListener(PLAYED_ELSEWHERE_EVENT, onPlayedElsewhere);
      element.removeEventListener("play", onPlay);
      element.removeEventListener("pause", onPause);
      element.removeEventListener("seeked", onSeeked);
      element.removeEventListener("loadedmetadata", apply);
    };
  }, [video, send, apply, expected, activelyPlaying]);

  /** For the "join playback" and "rejoin" buttons. */
  const resume = useCallback(() => {
    if (!video) return;
    awayRef.current = false;
    setAway(false);
    if (!activelyPlaying(video)) {
      // The party is paused: just catch up to where it is.
      video.currentTime = expected(video);
      return;
    }
    video.currentTime = expected(video);
    void video
      .play()
      .then(() => setBlocked(false))
      .catch(() => undefined);
  }, [video, expected, activelyPlaying]);

  return { blocked, away, resume };
}
