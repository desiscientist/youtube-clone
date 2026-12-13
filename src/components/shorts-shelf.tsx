"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, PlaySquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { VideoCardData } from "@/lib/videos";

/**
 * A horizontal row of vertical Shorts thumbnails. Arrow buttons scroll it
 * sideways and only appear when there is more to see in that direction.
 */
export function ShortsShelf({
  shorts,
  title = "Shorts",
}: {
  shorts: VideoCardData[];
  title?: string;
}) {
  const scroller = useRef<HTMLUListElement>(null);
  const [canScroll, setCanScroll] = useState({ left: false, right: false });

  const update = useCallback(() => {
    const list = scroller.current;
    if (!list) return;
    setCanScroll({
      left: list.scrollLeft > 4,
      right: list.scrollLeft + list.clientWidth < list.scrollWidth - 4,
    });
  }, []);

  useEffect(() => {
    const list = scroller.current;
    if (!list) return;
    update();
    const observer = new ResizeObserver(update);
    observer.observe(list);
    return () => observer.disconnect();
  }, [update, shorts.length]);

  function scrollByPage(direction: 1 | -1) {
    const list = scroller.current;
    if (!list) return;
    list.scrollBy({
      left: direction * list.clientWidth * 0.8,
      behavior: "smooth",
    });
  }

  return (
    <section aria-label={title} className="mb-10 border-b border-border pb-8">
      <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold">
        <PlaySquare className="text-muted" size={20} strokeWidth={1.75} />{" "}
        {title}
      </h2>
      <div className="relative">
        <ul
          className="scrollbar-hidden -mx-1 flex snap-x snap-mandatory scroll-px-1 gap-3 overflow-x-auto px-1 pb-1"
          onScroll={update}
          ref={scroller}
        >
          {shorts.map((short) => (
            <li
              className="w-[160px] shrink-0 snap-start sm:w-[200px]"
              key={short.id}
            >
              <Link className="group block" href={`/shorts/${short.id}`}>
                <div className="aspect-[9/16] overflow-hidden rounded-xl bg-surface-muted">
                  <div
                    aria-hidden="true"
                    className="size-full bg-cover bg-center transition-transform duration-300 group-hover:scale-[1.035]"
                    style={{ backgroundImage: `url("${short.thumbnail}")` }}
                  />
                </div>
                <p className="mt-2 line-clamp-2 text-sm font-semibold leading-5">
                  {short.title}
                </p>
                <p className="mt-0.5 text-xs text-muted">{short.views}</p>
              </Link>
            </li>
          ))}
        </ul>
        {canScroll.left && (
          <Button
            aria-label="Scroll Shorts left"
            className="absolute left-0 top-[calc(50%-2rem)] z-10 hidden -translate-x-1/2 -translate-y-1/2 bg-surface shadow-lg ring-1 ring-border hover:bg-surface-muted sm:inline-flex"
            onClick={() => scrollByPage(-1)}
            size="icon"
            variant="ghost"
          >
            <ChevronLeft size={22} />
          </Button>
        )}
        {canScroll.right && (
          <Button
            aria-label="Scroll Shorts right"
            className="absolute right-0 top-[calc(50%-2rem)] z-10 hidden -translate-y-1/2 translate-x-1/2 bg-surface shadow-lg ring-1 ring-border hover:bg-surface-muted sm:inline-flex"
            onClick={() => scrollByPage(1)}
            size="icon"
            variant="ghost"
          >
            <ChevronRight size={22} />
          </Button>
        )}
      </div>
    </section>
  );
}
