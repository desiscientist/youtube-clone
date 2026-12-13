"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MorphLink } from "@/components/video-morph";
import { cn } from "@/lib/utils";
import type { VideoCardData } from "@/lib/videos";

const AUTO_ADVANCE_MS = 6000;

/**
 * A 3D cover-flow of featured videos: the centre slide faces the viewer,
 * its neighbours turn away and recede. Advances on its own until the
 * pointer or keyboard focus is on it; never with reduced motion.
 */
export function FeaturedCarousel({ videos }: { videos: VideoCardData[] }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = videos.length;
  const touchStartX = useRef<number | null>(null);

  const go = useCallback(
    (step: number) => setActive((index) => (index + step + count) % count),
    [count],
  );

  useEffect(() => {
    if (paused || count < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => go(1), AUTO_ADVANCE_MS);
    return () => window.clearInterval(timer);
  }, [go, paused, count]);

  if (count === 0) return null;
  const current = videos[active];

  return (
    <section
      aria-label="Featured videos"
      aria-roledescription="carousel"
      className="relative mb-10"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setPaused(false);
        }
      }}
      onFocus={() => setPaused(true)}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") go(-1);
        if (event.key === "ArrowRight") go(1);
      }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchEnd={(event) => {
        const start = touchStartX.current;
        touchStartX.current = null;
        if (start === null) return;
        const distance = event.changedTouches[0].clientX - start;
        if (Math.abs(distance) > 40) go(distance < 0 ? 1 : -1);
      }}
      onTouchStart={(event) => {
        touchStartX.current = event.touches[0].clientX;
        setPaused(true);
      }}
    >
      <div
        className="relative mx-auto aspect-[2.5] max-h-[420px] overflow-hidden sm:aspect-[2.85] xl:aspect-[3.2]"
        style={{ perspective: "900px" }}
      >
        {videos.map((video, index) => {
          // Shortest signed distance from the active slide, wrapping around.
          let offset = index - active;
          if (offset > count / 2) offset -= count;
          if (offset < -count / 2) offset += count;
          const distance = Math.abs(offset);
          const isActive = offset === 0;
          const hidden = distance > 2;

          return (
            <div
              aria-hidden={!isActive}
              className="carousel-3d-slide absolute left-1/2 top-0 aspect-video h-full"
              key={video.id}
              style={{
                transform: `translateX(calc(-50% + ${offset * 62}%)) translateZ(${-distance * 260}px) rotateY(${-offset * 42}deg)`,
                zIndex: 10 - distance,
                opacity: hidden ? 0 : 1 - distance * 0.25,
                filter: isActive ? "none" : `brightness(${1 - distance * 0.3})`,
                pointerEvents: hidden ? "none" : "auto",
              }}
            >
              {isActive ? (
                <MorphLink
                  className="group relative block size-full overflow-hidden rounded-2xl bg-surface-muted shadow-[0_30px_60px_-20px_rgb(0_0_0/0.6)] sm:rounded-3xl"
                  data-morph-source
                  href={`/watch?v=${video.id}`}
                >
                  <SlideImage video={video} />
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-4 pt-16 text-white sm:p-6 sm:pt-24">
                    <span className="line-clamp-2 max-w-[90%] text-lg font-semibold leading-tight sm:text-2xl lg:text-3xl">
                      {video.title}
                    </span>
                    <span className="mt-1.5 block text-xs text-white/80 sm:text-sm">
                      {video.channel} · {video.views} · {video.posted}
                    </span>
                  </span>
                  <span className="absolute right-4 top-4 grid size-12 place-items-center rounded-full bg-accent text-accent-foreground opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                    <Play fill="currentColor" size={20} />
                  </span>
                </MorphLink>
              ) : (
                <button
                  className="relative block size-full overflow-hidden rounded-2xl bg-surface-muted sm:rounded-3xl"
                  onClick={() => setActive(index)}
                  tabIndex={-1}
                  type="button"
                >
                  <SlideImage video={video} />
                </button>
              )}
            </div>
          );
        })}

        <Button
          aria-label="Previous featured video"
          className="absolute left-2 top-1/2 z-20 hidden -translate-y-1/2 bg-background/80 shadow-md backdrop-blur hover:bg-background sm:left-4 sm:inline-flex"
          onClick={() => go(-1)}
          size="icon"
          variant="ghost"
        >
          <ChevronLeft size={22} />
        </Button>
        <Button
          aria-label="Next featured video"
          className="absolute right-2 top-1/2 z-20 hidden -translate-y-1/2 bg-background/80 shadow-md backdrop-blur hover:bg-background sm:right-4 sm:inline-flex"
          onClick={() => go(1)}
          size="icon"
          variant="ghost"
        >
          <ChevronRight size={22} />
        </Button>
      </div>

      <div className="mt-4 flex justify-center gap-1.5">
        {videos.map((video, index) => (
          <button
            aria-current={index === active ? "true" : undefined}
            aria-label={`Show featured video ${index + 1}: ${video.title}`}
            className="grid h-6 place-items-center px-0.5"
            key={video.id}
            onClick={() => setActive(index)}
            type="button"
          >
            <span
              className={cn(
                "block h-1.5 rounded-full transition-colors duration-300",
                index === active ? "w-6 bg-accent" : "w-1.5 bg-muted/50",
              )}
            />
          </button>
        ))}
      </div>
      <p aria-live="polite" className="sr-only">
        Featured: {current.title}
      </p>
    </section>
  );
}

function SlideImage({ video }: { video: VideoCardData }) {
  return (
    <span
      aria-hidden="true"
      className="block size-full bg-cover bg-center"
      style={{ backgroundImage: `url("${video.thumbnail}")` }}
    />
  );
}
