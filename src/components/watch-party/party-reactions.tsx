"use client";

import { forwardRef, useCallback, useImperativeHandle, useState } from "react";
import type { ReactionBurst } from "@/components/watch-party/use-party";
import { Button } from "@/components/ui/button";
import { PARTY_REACTIONS, type PartyReaction } from "@/lib/watch-party-types";

/** How many floating reactions to show at once; extras are dropped. */
const MAX_FLOATING = 30;
const FLOAT_MS = 2600;

type Floating = ReactionBurst & { x: number; drift: number };

export type ReactionLayerHandle = { show: (burst: ReactionBurst) => void };

/** Emoji that float up over the video when anyone in the party reacts. */
export const ReactionLayer = forwardRef<ReactionLayerHandle>(
  function ReactionLayer(_, ref) {
    const [floating, setFloating] = useState<Floating[]>([]);

    const show = useCallback((burst: ReactionBurst) => {
      const item: Floating = {
        ...burst,
        // Toward the right, away from most of the video's action.
        x: 62 + Math.random() * 30,
        drift: (Math.random() - 0.5) * 80,
      };
      setFloating((current) => [...current.slice(-(MAX_FLOATING - 1)), item]);
      window.setTimeout(() => {
        setFloating((current) =>
          current.filter((entry) => entry.id !== item.id),
        );
      }, FLOAT_MS);
    }, []);

    useImperativeHandle(ref, () => ({ show }), [show]);

    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
      >
        {floating.map((item) => (
          <span
            className="party-reaction"
            key={item.id}
            style={
              {
                "--x": `${item.x}%`,
                "--drift": `${item.drift}px`,
              } as React.CSSProperties
            }
          >
            <span className="text-4xl leading-none">{item.emoji}</span>
            <span className="party-reaction-name">{item.by.name}</span>
          </span>
        ))}
      </div>
    );
  },
);

/** The row of reaction buttons under the video. */
export function ReactionBar({
  disabled,
  onReact,
}: {
  disabled: boolean;
  onReact: (emoji: PartyReaction) => void;
}) {
  return (
    <div
      aria-label="React"
      className="flex items-center gap-1 rounded-full bg-surface-muted p-1"
      role="group"
    >
      {PARTY_REACTIONS.map((emoji) => (
        <Button
          aria-label={`React with ${emoji}`}
          className="text-xl transition-transform hover:scale-125 active:scale-95"
          disabled={disabled}
          key={emoji}
          onClick={() => onReact(emoji)}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          {emoji}
        </Button>
      ))}
    </div>
  );
}
