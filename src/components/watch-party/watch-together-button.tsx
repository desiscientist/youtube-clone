"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { redirectToLogin } from "@/lib/login-redirect";

/** Starts a watch party for this video and opens it. */
export function WatchTogetherButton({
  videoId,
  signedIn,
}: {
  videoId: string;
  signedIn: boolean;
}) {
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");

  async function start() {
    if (!signedIn) {
      redirectToLogin();
      return;
    }
    setStarting(true);
    setError("");
    // The party starts where you are, playing if you were watching.
    const player = document.querySelector<HTMLVideoElement>("main video");
    const position = player ? Math.floor(player.currentTime * 10) / 10 : 0;
    const playing = Boolean(player && !player.paused && !player.ended);
    try {
      const response = await fetch("/api/parties", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoId, position, playing }),
      });
      const body = (await response.json().catch(() => null)) as {
        code?: string;
        error?: string;
      } | null;
      if (!response.ok || !body?.code) {
        throw new Error(body?.error || "Couldn't start a watch party.");
      }
      // Paused, the page's player won't carry on in the mini-player.
      player?.pause();
      router.push(`/party/${body.code}`);
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "Couldn't start a watch party.",
      );
      setStarting(false);
    }
  }

  return (
    <span className="relative inline-flex">
      <Button
        aria-describedby={error ? "watch-together-error" : undefined}
        disabled={starting}
        onClick={start}
        size="sm"
        variant="secondary"
      >
        <Users size={17} />
        {starting ? "Starting…" : "Watch together"}
      </Button>
      {error && (
        <span
          className="absolute left-0 top-full z-10 mt-1.5 w-max max-w-[240px] rounded-lg bg-surface px-2.5 py-1.5 text-xs text-danger shadow-lg ring-1 ring-border"
          id="watch-together-error"
          role="alert"
        >
          {error}
        </span>
      )}
    </span>
  );
}
