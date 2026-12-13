"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Crown, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Remembers the watch party you're in, so you can get back to it after
 * browsing elsewhere: a card with a "Return" button shows on every other
 * page for as long as the party is running.
 */

export type ActiveParty = {
  code: string;
  title: string;
  thumbnailUrl: string;
  isHost: boolean;
};

const STORAGE_KEY = "streambox.activeParty";
const CHANGE_EVENT = "streambox:active-party";

export function readActiveParty(): ActiveParty | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ActiveParty) : null;
  } catch {
    return null;
  }
}

export function rememberActiveParty(party: ActiveParty) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(party));
  } catch {
    // Private mode or storage full: the card just won't show.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Forgets the party, or only if it's `code`. */
export function forgetActiveParty(code?: string) {
  const current = readActiveParty();
  if (!current || (code && current.code !== code)) return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to remove.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

type Status = { active: boolean; isHost?: boolean; watching?: number };

/** The "Back to watch party" card, shown outside the party page. */
export function ActivePartyCard() {
  const pathname = usePathname();
  const [party, setParty] = useState<ActiveParty | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const inParty = pathname.startsWith("/party/");

  const load = useCallback(() => setParty(readActiveParty()), []);
  useEffect(() => {
    load();
    window.addEventListener(CHANGE_EVENT, load);
    // Other tabs joining or leaving parties.
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener(CHANGE_EVENT, load);
      window.removeEventListener("storage", load);
    };
  }, [load]);

  // Check it's still running whenever you move to another page.
  useEffect(() => {
    if (!party || inParty) {
      setStatus(null);
      return;
    }
    let cancelled = false;
    fetch(`/api/parties/${party.code}`, { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) return { active: false };
        if (!response.ok) return null;
        return (await response.json()) as Status;
      })
      .then((next) => {
        if (cancelled || !next) return;
        if (!next.active) {
          // Ended, or you've signed out: nothing to go back to.
          forgetActiveParty(party.code);
          return;
        }
        setStatus(next);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [party, inParty, pathname]);

  if (!party || inParty || !status?.active) return null;

  const watching = status.watching ?? 0;
  const isHost = status.isHost ?? party.isHost;

  return (
    <aside
      aria-label="Your watch party"
      className="fixed bottom-20 left-3 z-50 flex w-[min(340px,calc(100vw-24px))] items-center gap-3 rounded-2xl border border-border bg-surface p-2.5 shadow-2xl md:bottom-4 md:left-4"
    >
      <Link
        aria-hidden="true"
        className="relative shrink-0 overflow-hidden rounded-lg"
        href={`/party/${party.code}`}
        tabIndex={-1}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          alt=""
          className="h-[45px] w-20 object-cover"
          height={45}
          src={party.thumbnailUrl}
          width={80}
        />
        <span className="absolute inset-0 flex items-center justify-center gap-1 bg-black/40 text-xs font-semibold text-white">
          <Users size={15} />
          {watching > 0 && <span>{watching}</span>}
        </span>
      </Link>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate whitespace-nowrap text-xs font-medium text-accent">
          {isHost ? (
            <Crown aria-hidden="true" size={12} />
          ) : (
            <span className="live-dot" />
          )}
          {isHost ? "Your watch party" : "Watch party"}
          <span className="sr-only">, {watching} watching</span>
        </p>
        <p className="truncate text-sm font-medium">{party.title}</p>
      </div>
      <Link
        className="inline-flex h-8 shrink-0 items-center rounded-lg bg-accent px-3 text-xs font-semibold text-accent-foreground hover:bg-accent/90"
        href={`/party/${party.code}`}
      >
        Return
      </Link>
      <Button
        aria-label="Hide watch party card"
        className="size-8 text-muted"
        onClick={() => forgetActiveParty(party.code)}
        size="icon-sm"
        title="Hide. The party keeps going; use its link to go back."
        variant="ghost"
      >
        <X size={16} />
      </Button>
    </aside>
  );
}
