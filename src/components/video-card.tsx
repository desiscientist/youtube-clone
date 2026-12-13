import Link from "next/link";
import { Tilt3D } from "@/components/tilt-3d";
import { MorphLink } from "@/components/video-morph";
import { WatchLaterButton } from "@/components/watch-later-button";
import type { VideoCardData } from "@/lib/videos";

export function VideoCard({
  video,
  action,
  href,
}: {
  video: VideoCardData;
  /** Optional control shown beside the title, such as a remove button. */
  action?: React.ReactNode;
  /** Where the card links; defaults to the watch page. */
  href?: string;
}) {
  const watchHref =
    href ?? (video.isShort ? `/shorts/${video.id}` : `/watch?v=${video.id}`);
  return (
    <article className="group min-w-0">
      <Tilt3D>
        <MorphLink
          aria-label={`Watch ${video.title}`}
          className="relative block aspect-video overflow-hidden rounded-xl bg-surface-muted sm:rounded-2xl"
          data-morph-source
          href={watchHref}
        >
          <div
            aria-label={`${video.category} video thumbnail`}
            className="size-full bg-cover bg-center transition-transform duration-300 group-hover:scale-[1.035]"
            role="img"
            style={{ backgroundImage: `url("${video.thumbnail}")` }}
          />
          {video.duration && (
            <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 font-mono text-xs tabular-nums text-white">
              {video.duration}
            </span>
          )}
          {video.progress !== undefined && (
            <span
              aria-label={`${Math.round(video.progress)}% watched`}
              className="absolute inset-x-0 bottom-0 h-1 bg-white/40"
              role="img"
            >
              <span
                className="block h-full bg-accent"
                style={{ width: `${video.progress}%` }}
              />
            </span>
          )}
        </MorphLink>
        <div className="absolute right-2 top-2" data-depth>
          <WatchLaterButton
            className="opacity-100 sm:opacity-0 sm:focus-visible:opacity-100 sm:group-hover:opacity-100 [&[aria-pressed=true]]:opacity-100"
            videoId={video.id}
          />
        </div>
      </Tilt3D>
      <div className="mt-3 flex items-start gap-3">
        <Link
          aria-hidden="true"
          className="shrink-0"
          href={`/channel/${video.channelHandle}`}
          tabIndex={-1}
        >
          <ChannelAvatar
            avatar={video.channelAvatar}
            color={video.channelColor}
            initials={video.channelInitials}
            size={36}
          />
        </Link>
        <div className="min-w-0 flex-1">
          <MorphLink
            className="line-clamp-2 text-[15px] font-semibold leading-5"
            href={watchHref}
          >
            {video.title}
          </MorphLink>
          <Link
            className="mt-1.5 block truncate text-[13px] leading-5 text-muted hover:text-foreground"
            href={`/channel/${video.channelHandle}`}
          >
            {video.channel}
          </Link>
          <p className="text-[13px] leading-5 text-muted">
            {video.views} <span aria-hidden="true">·</span> {video.posted}
          </p>
        </div>
        {action}
      </div>
    </article>
  );
}

export function ChannelAvatar({
  avatar,
  color,
  initials,
  size,
}: {
  avatar: string | null;
  color: string;
  initials: string;
  size: number;
}) {
  if (avatar) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        alt=""
        className="rounded-full object-cover"
        height={size}
        src={avatar}
        style={{ width: size, height: size }}
        width={size}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="grid place-items-center rounded-full font-semibold text-white"
      style={{
        backgroundColor: color,
        width: size,
        height: size,
        fontSize: Math.max(11, Math.round(size / 3)),
      }}
    >
      {initials}
    </span>
  );
}

/** Wide layout used by search results: thumbnail left, details right. */
export function VideoRow({
  video,
  snippet,
}: {
  video: VideoCardData;
  snippet?: string;
}) {
  const watchHref = video.isShort
    ? `/shorts/${video.id}`
    : `/watch?v=${video.id}`;
  return (
    <article className="group flex flex-col gap-3 sm:flex-row sm:gap-4">
      <div className="relative w-full shrink-0 sm:w-[360px]">
        <MorphLink
          aria-label={`Watch ${video.title}`}
          className="relative block aspect-video overflow-hidden rounded-xl bg-surface-muted"
          data-morph-source
          href={watchHref}
        >
          <div
            className="size-full bg-cover bg-center transition-transform duration-300 group-hover:scale-[1.035]"
            style={{ backgroundImage: `url("${video.thumbnail}")` }}
          />
          {(video.isShort || video.duration) && (
            <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 font-mono text-xs tabular-nums text-white">
              {video.isShort ? "Short" : video.duration}
            </span>
          )}
          {video.progress !== undefined && (
            <span className="absolute inset-x-0 bottom-0 h-1 bg-white/40">
              <span
                className="block h-full bg-accent"
                style={{ width: `${video.progress}%` }}
              />
            </span>
          )}
        </MorphLink>
        <WatchLaterButton
          className="absolute right-2 top-2 opacity-100 sm:opacity-0 sm:focus-visible:opacity-100 sm:group-hover:opacity-100 [&[aria-pressed=true]]:opacity-100"
          videoId={video.id}
        />
      </div>
      <div className="min-w-0 flex-1">
        <MorphLink
          className="line-clamp-2 text-lg font-semibold leading-6"
          href={watchHref}
        >
          {video.title}
        </MorphLink>
        <p className="mt-1 text-xs text-muted">
          {video.views} <span aria-hidden="true">·</span> {video.posted}
        </p>
        <Link
          className="mt-3 flex items-center gap-2 text-xs text-muted hover:text-foreground"
          href={`/channel/${video.channelHandle}`}
        >
          <ChannelAvatar
            avatar={video.channelAvatar}
            color={video.channelColor}
            initials={video.channelInitials}
            size={24}
          />
          {video.channel}
        </Link>
        {snippet && (
          <p className="mt-3 line-clamp-2 text-xs leading-5 text-muted">
            {snippet}
          </p>
        )}
      </div>
    </article>
  );
}
