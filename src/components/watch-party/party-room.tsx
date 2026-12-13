"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Crown,
  Link2,
  LogOut,
  Lock,
  LockOpen,
  Play,
  Users,
  WifiOff,
} from "lucide-react";
import {
  forgetActiveParty,
  rememberActiveParty,
} from "@/components/watch-party/active-party";
import { MemberAvatar } from "@/components/watch-party/member-avatar";
import { PartyChat } from "@/components/watch-party/party-chat";
import {
  ReactionBar,
  ReactionLayer,
  type ReactionLayerHandle,
} from "@/components/watch-party/party-reactions";
import { useParty } from "@/components/watch-party/use-party";
import { usePlaybackSync } from "@/components/watch-party/use-playback-sync";
import { VideoPlayer } from "@/components/video-player";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { PartyMember, PartyReaction } from "@/lib/watch-party-types";

export type PartyVideo = {
  id: string;
  title: string;
  thumbnailUrl: string;
  videoUrl: string;
  hlsUrl: string | null;
  captionsUrl: string | null;
  channelName: string;
  channelHandle: string;
  /** Uploads processed by StreamBox have separate quality files. */
  processed: boolean;
};

type PartyRoomProps = {
  code: string;
  me: PartyMember;
  hostId: string;
  hostOnly: boolean;
  video: PartyVideo;
};

const NOTICE_MS = 3500;
const MAX_AVATARS = 5;

/** A watch party: the shared video, who's here, reactions, and chat. */
export function PartyRoom({
  code,
  me,
  hostId: initialHostId,
  hostOnly: initialHostOnly,
  video,
}: PartyRoomProps) {
  const router = useRouter();
  const reactions = useRef<ReactionLayerHandle>(null);
  const { state, send, retry } = useParty(
    code,
    { hostId: initialHostId, hostOnly: initialHostOnly },
    (burst) => reactions.current?.show(burst),
  );
  const [element, setElement] = useState<HTMLVideoElement | null>(null);
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);

  const isHost = state.hostId === me.id;
  const canControl = !state.hostOnly || isHost;
  const live = state.status === "live";

  const showNotice = useCallback((message: string) => setNotice(message), []);

  // Remember this party so you can get back to it from anywhere.
  useEffect(() => {
    rememberActiveParty({
      code,
      title: video.title,
      thumbnailUrl: video.thumbnailUrl,
      isHost: initialHostId === me.id,
    });
  }, [code, video.title, video.thumbnailUrl, initialHostId, me.id]);
  useEffect(() => {
    if (state.status === "ended") forgetActiveParty(code);
  }, [state.status, code]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const { blocked, away, resume } = usePlaybackSync({
    video: element,
    playback: state.playback,
    clockOffset: state.clockOffset,
    canControl,
    send,
    onNotice: showNotice,
  });

  const sources = useMemo(
    () =>
      video.processed
        ? {
            "360p": `/api/media/${video.id}/processed/360p.mp4`,
            "720p": `/api/media/${video.id}/processed/720p.mp4`,
            "1080p": `/api/media/${video.id}/processed/1080p.mp4`,
          }
        : {},
    [video.id, video.processed],
  );

  async function copyInvite() {
    const url = `${window.location.origin}/party/${code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showNotice(`Copy this link to invite friends: ${url}`);
    }
  }

  async function toggleHostOnly() {
    const problem = await send({ type: "settings", hostOnly: !state.hostOnly });
    if (problem) showNotice(problem);
  }

  async function endForEveryone() {
    if (!window.confirm("End the watch party for everyone?")) return;
    const problem = await send({ type: "end" });
    if (problem) showNotice(problem);
  }

  async function react(emoji: PartyReaction) {
    const problem = await send({ type: "reaction", emoji });
    if (problem) showNotice(problem);
  }

  if (state.status === "ended") {
    return <PartyEnded video={video} />;
  }

  const shown = state.members.slice(0, MAX_AVATARS);
  const extra = state.members.length - shown.length;

  return (
    <div className="mx-auto max-w-[1700px] px-4 py-5 sm:px-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-accent/15 px-2.5 py-1 text-xs font-medium text-accent">
            <span className="live-dot" />
            Watch party
          </span>
          <div
            aria-label={`${state.members.length} watching`}
            className="flex items-center"
          >
            <div className="flex -space-x-2">
              {shown.map((member) => (
                <span
                  className="relative rounded-full ring-2 ring-background"
                  key={member.id}
                  title={
                    member.id === state.hostId
                      ? `${member.name} (host)`
                      : member.name
                  }
                >
                  <MemberAvatar member={member} size={30} />
                  {member.id === state.hostId && (
                    <Crown
                      aria-hidden="true"
                      className="absolute -right-1 -top-1.5 rounded-full bg-background p-px text-amber-400"
                      size={13}
                    />
                  )}
                </span>
              ))}
              {extra > 0 && (
                <span className="grid size-[30px] place-items-center rounded-full bg-surface-muted text-[11px] font-semibold ring-2 ring-background">
                  +{extra}
                </span>
              )}
            </div>
            <span className="ml-2.5 text-sm text-muted">
              {state.members.length} watching
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={copyInvite} size="sm" variant="secondary">
            {copied ? <Check size={16} /> : <Link2 size={16} />}
            {copied ? "Link copied" : "Invite"}
          </Button>
          {isHost ? (
            <>
              <Button
                aria-pressed={state.hostOnly}
                disabled={!live}
                onClick={toggleHostOnly}
                size="sm"
                variant="secondary"
              >
                {state.hostOnly ? <Lock size={16} /> : <LockOpen size={16} />}
                {state.hostOnly ? "Only you control" : "Everyone controls"}
              </Button>
              <Button
                disabled={!live}
                onClick={endForEveryone}
                size="sm"
                variant="outline"
              >
                End party
              </Button>
            </>
          ) : (
            <Button
              onClick={() => {
                forgetActiveParty(code);
                router.push(`/watch?v=${video.id}`);
              }}
              size="sm"
              variant="outline"
            >
              <LogOut size={16} />
              Leave
            </Button>
          )}
        </div>
      </header>

      {state.status === "reconnecting" && (
        <p className="mb-3 flex items-center gap-2 rounded-xl bg-surface-muted px-3 py-2 text-sm text-muted">
          <WifiOff size={16} /> Connection lost. Reconnecting…
        </p>
      )}
      {state.status === "lost" && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-muted px-3 py-2 text-sm">
          <span className="flex items-center gap-2 text-muted">
            <WifiOff size={16} /> You&apos;ve been disconnected from the party.
          </span>
          <Button onClick={retry} size="sm">
            Rejoin
          </Button>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
          {/* Marked so other tabs' videos step us away instead of pausing
              the party for everyone (see PlaybackCoordinator). */}
          <div className="relative" data-party-player>
            <VideoPlayer
              captionsUrl={video.captionsUrl}
              hlsUrl={video.hlsUrl}
              onVideoElement={setElement}
              poster={video.thumbnailUrl}
              sourceUrl={video.videoUrl}
              sources={sources}
              title={video.title}
            />
            <ReactionLayer ref={reactions} />
            {away && (
              <button
                className="absolute inset-0 z-20 grid place-items-center rounded-xl bg-black/70 px-6 text-center text-white sm:rounded-2xl"
                onClick={resume}
                type="button"
              >
                <span className="flex flex-col items-center gap-3">
                  <span className="grid size-16 place-items-center rounded-full bg-accent">
                    <Play fill="currentColor" size={28} />
                  </span>
                  <span className="text-base font-semibold">
                    Rejoin the party
                  </span>
                  <span className="max-w-xs text-sm text-white/75">
                    You started a video in another tab, so the party paused for
                    you. It&apos;s still going for everyone else.
                  </span>
                </span>
              </button>
            )}
            {blocked && !away && (
              <button
                className="absolute inset-0 z-20 grid place-items-center rounded-xl bg-black/55 text-white sm:rounded-2xl"
                onClick={resume}
                type="button"
              >
                <span className="flex flex-col items-center gap-3">
                  <span className="grid size-16 place-items-center rounded-full bg-accent">
                    <Play fill="currentColor" size={28} />
                  </span>
                  <span className="text-sm font-medium">
                    The party is watching. Tap to join in
                  </span>
                </span>
              </button>
            )}
            {state.status === "connecting" && (
              <div className="absolute inset-0 z-20 grid place-items-center rounded-xl bg-black/55 text-sm text-white sm:rounded-2xl">
                Joining the party…
              </div>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <ReactionBar disabled={!live} onReact={react} />
            <p
              className={cn(
                "text-xs text-muted",
                notice && "font-medium text-foreground",
              )}
              role="status"
            >
              {notice ||
                (state.hostOnly && !isHost
                  ? "The host controls playback"
                  : "Play, pause, and skip happen for everyone")}
            </p>
          </div>

          <h1 className="mt-4 text-xl font-semibold leading-7 tracking-tight">
            <Link className="hover:underline" href={`/watch?v=${video.id}`}>
              {video.title}
            </Link>
          </h1>
          <Link
            className="mt-1 inline-block text-sm text-muted hover:text-foreground"
            href={`/channel/${video.channelHandle}`}
          >
            {video.channelName}
          </Link>
        </div>

        <PartyChat
          className="h-[440px] xl:sticky xl:top-20 xl:h-[calc(100vh-112px)]"
          disabled={!live}
          hostId={state.hostId}
          messages={state.chat}
          send={send}
        />
      </div>
    </div>
  );
}

export function PartyEnded({ video }: { video: PartyVideo }) {
  return (
    <div className="mx-auto grid min-h-[60vh] max-w-md place-items-center px-4 text-center">
      <div>
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-surface-muted">
          <Users size={26} />
        </span>
        <h1 className="mt-4 text-xl font-semibold">
          This watch party has ended
        </h1>
        <p className="mt-2 text-sm text-muted">
          The host ended it. You can keep watching on your own.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Link
            className="inline-flex h-10 items-center rounded-lg bg-accent px-4 text-sm font-medium text-accent-foreground hover:bg-accent/90"
            href={`/watch?v=${video.id}`}
          >
            Keep watching
          </Link>
          <Link
            className="inline-flex h-10 items-center rounded-lg bg-surface-muted px-4 text-sm font-medium hover:bg-surface-muted/75"
            href="/"
          >
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}
