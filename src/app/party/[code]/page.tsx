import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import {
  PartyEnded,
  PartyRoom,
  type PartyVideo,
} from "@/components/watch-party/party-room";
import { findViewableVideo } from "@/lib/access";
import { getPartyMember } from "@/lib/party-member";
import { prisma } from "@/lib/prisma";
import { getCurrentUserId } from "@/lib/session";
import { FALLBACK_THUMBNAIL } from "@/lib/videos";
import { isPartyCode } from "@/lib/watch-party";

type PartyPageProps = { params: { code: string } };

export const metadata: Metadata = { title: "Watch party · StreamBox" };

export default async function PartyPage({ params }: PartyPageProps) {
  const { code } = params;
  if (!isPartyCode(code)) notFound();

  const userId = await getCurrentUserId();
  if (!userId) {
    redirect(`/login?callbackUrl=${encodeURIComponent(`/party/${code}`)}`);
  }

  const party = await prisma.watchParty.findUnique({
    where: { code },
    include: {
      video: {
        include: { channel: { select: { name: true, handle: true } } },
      },
    },
  });
  if (!party) notFound();

  const [viewable, me] = await Promise.all([
    findViewableVideo(party.videoId, userId),
    getPartyMember(userId),
  ]);
  // The video may have been made private or removed since.
  if (!viewable || viewable.status !== "READY" || !me) notFound();

  const { video } = party;
  const partyVideo: PartyVideo = {
    id: video.id,
    title: video.title,
    thumbnailUrl: video.thumbnailUrl || FALLBACK_THUMBNAIL,
    videoUrl: video.videoUrl || `/api/media/${video.id}/processed/1080p.mp4`,
    hlsUrl: video.hlsUrl,
    captionsUrl: video.captionsUrl,
    channelName: video.channel.name,
    channelHandle: video.channel.handle,
    processed: Boolean(video.videoUrl?.startsWith(`/api/media/${video.id}/`)),
  };

  return (
    <AppShell>
      {party.endedAt ? (
        <PartyEnded video={partyVideo} />
      ) : (
        <PartyRoom
          code={code}
          hostId={party.hostId}
          hostOnly={party.hostOnly}
          me={me}
          video={partyVideo}
        />
      )}
    </AppShell>
  );
}
