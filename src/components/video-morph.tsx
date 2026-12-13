"use client";

import { forwardRef, useLayoutEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

/**
 * Opening a video morphs the clicked thumbnail into the watch page's player,
 * using the browser's View Transitions API:
 *
 * 1. The clicked thumbnail gets `view-transition-name: video-hero` and the
 *    browser snapshots the page.
 * 2. We navigate. The watch page's player also carries `video-hero`
 *    (globals.css), and calls `useMorphArrival()` once it is on screen.
 * 3. The browser animates the thumbnail's box into the player's box while
 *    the rest of the page cross-fades.
 *
 * Browsers without the API, reduced motion, and modified clicks (new tab,
 * etc.) fall back to an ordinary navigation.
 */

/**
 * The screen is frozen on the old page while we wait for the new one, so
 * cap the wait: past this the morph ends early and the page arrives with its
 * ordinary entrance instead.
 */
const ARRIVAL_TIMEOUT_MS = 600;

let arrive: (() => void) | null = null;
let morphing = false;

/** True while a morph is running, so the player can skip its own entrance. */
export function isMorphing() {
  return morphing;
}

/** Call from the destination page once its player is in the DOM. */
export function useMorphArrival() {
  useLayoutEffect(() => {
    arrive?.();
  }, []);
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => Promise<void>) => {
    finished: Promise<void>;
  };
};

function canMorph() {
  return (
    typeof document !== "undefined" &&
    "startViewTransition" in document &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function morphTo(
  href: string,
  source: HTMLElement,
  navigate: (href: string) => void,
) {
  const doc = document as ViewTransitionDocument;
  const root = document.documentElement;

  source.style.viewTransitionName = "video-hero";
  // An open watch page's own player also carries the name; hide it from the
  // first snapshot so there's only one "video-hero" on the old page.
  root.dataset.morphing = "";
  morphing = true;

  const transition = doc.startViewTransition!(
    () =>
      new Promise<void>((resolve) => {
        // The old page has been captured: the new player may claim the name.
        delete root.dataset.morphing;
        const timer = window.setTimeout(() => {
          // Too slow: don't morph into a page that isn't there yet.
          source.style.viewTransitionName = "";
          morphing = false;
          done();
        }, ARRIVAL_TIMEOUT_MS);
        function done() {
          window.clearTimeout(timer);
          arrive = null;
          resolve();
        }
        arrive = done;
        navigate(href);
      }),
  );

  transition.finished.finally(() => {
    morphing = false;
    source.style.viewTransitionName = "";
  });
}

type MorphLinkProps = React.ComponentProps<typeof Link> & { href: string };

/**
 * A Link to a video that morphs its thumbnail into the player. The
 * thumbnail is the nearest `[data-morph-source]` in the same `article`
 * (or the link itself when it is the thumbnail). Other links behave as
 * usual.
 */
export const MorphLink = forwardRef<HTMLAnchorElement, MorphLinkProps>(
  function MorphLink({ href, onClick, ...props }, ref) {
    const router = useRouter();

    function handleClick(event: React.MouseEvent<HTMLAnchorElement>) {
      onClick?.(event);
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        !href.startsWith("/watch") ||
        !canMorph()
      ) {
        return;
      }
      const link = event.currentTarget;
      const source = link.matches("[data-morph-source]")
        ? link
        : link
            .closest("article")
            ?.querySelector<HTMLElement>("[data-morph-source]");
      if (!source) return;

      event.preventDefault();
      morphTo(href, source, (target) => router.push(target));
    }

    return <Link href={href} onClick={handleClick} ref={ref} {...props} />;
  },
);
