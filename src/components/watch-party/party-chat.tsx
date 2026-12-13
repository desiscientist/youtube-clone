"use client";

import { useEffect, useRef, useState } from "react";
import { SendHorizontal } from "lucide-react";
import { MemberAvatar } from "@/components/watch-party/member-avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  PARTY_CHAT_MAX_LENGTH,
  type PartyChatMessage,
  type PartyRequest,
} from "@/lib/watch-party-types";

type PartyChatProps = {
  messages: PartyChatMessage[];
  hostId: string;
  disabled: boolean;
  send: (request: PartyRequest) => Promise<string | null>;
  className?: string;
};

/** The party's live chat, with "joined" / "paused at" notes mixed in. */
export function PartyChat({
  messages,
  hostId,
  disabled,
  send,
  className,
}: PartyChatProps) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const stuckToBottom = useRef(true);

  // Follow new messages, unless the viewer scrolled up to read.
  useEffect(() => {
    const element = list.current;
    if (element && stuckToBottom.current) {
      element.scrollTop = element.scrollHeight;
    }
  }, [messages]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    const problem = await send({ type: "chat", text });
    setSending(false);
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    setDraft("");
    stuckToBottom.current = true;
  }

  return (
    <section
      aria-label="Party chat"
      className={cn(
        "flex min-h-0 flex-col overflow-hidden rounded-2xl border border-border bg-surface",
        className,
      )}
    >
      <h2 className="border-b border-border px-4 py-3 text-sm font-semibold">
        Live chat
      </h2>
      <ol
        aria-live="polite"
        className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3"
        onScroll={(event) => {
          const element = event.currentTarget;
          stuckToBottom.current =
            element.scrollHeight - element.scrollTop - element.clientHeight <
            40;
        }}
        ref={list}
      >
        {messages.length === 0 && (
          <li className="py-8 text-center text-sm text-muted">
            Say hi! Messages appear here for everyone in the party.
          </li>
        )}
        {messages.map((message) =>
          message.kind === "system" || !message.user ? (
            <li className="text-center text-xs text-muted" key={message.id}>
              {message.text}
            </li>
          ) : (
            <li className="flex gap-2.5" key={message.id}>
              <MemberAvatar member={message.user} size={28} />
              <p className="min-w-0 break-words text-sm leading-5">
                <span className="mr-1.5 font-semibold">
                  {message.user.name}
                  {message.user.id === hostId && (
                    <span className="ml-1 rounded bg-accent/15 px-1 py-px text-[10px] font-semibold uppercase text-accent">
                      Host
                    </span>
                  )}
                </span>
                {message.text}
              </p>
            </li>
          ),
        )}
      </ol>
      <form className="border-t border-border p-3" onSubmit={submit}>
        {error && (
          <p className="mb-2 text-xs text-accent" role="alert">
            {error}
          </p>
        )}
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="party-chat-input">
            Message
          </label>
          <input
            autoComplete="off"
            className="h-10 min-w-0 flex-1 rounded-full border border-border bg-background px-4 text-sm outline-none placeholder:text-muted focus:border-accent"
            disabled={disabled}
            id="party-chat-input"
            maxLength={PARTY_CHAT_MAX_LENGTH}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={disabled ? "Reconnecting…" : "Chat with the party"}
            value={draft}
          />
          <Button
            aria-label="Send message"
            disabled={disabled || sending || !draft.trim()}
            size="icon"
            type="submit"
          >
            <SendHorizontal size={18} />
          </Button>
        </div>
      </form>
    </section>
  );
}
