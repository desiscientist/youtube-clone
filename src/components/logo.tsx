import { cn } from "@/lib/utils";

/** The StreamBox mark: a lit screen above a row of seats, in one flat colour. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={cn("text-accent", className)}
      fill="none"
      viewBox="0 0 24 24"
    >
      <rect fill="currentColor" height="13" rx="3" width="20" x="2" y="3" />
      <rect fill="currentColor" height="2" rx="1" width="12" x="6" y="19" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2", className)}>
      <LogoMark className="size-6" />
      <span className="text-lg font-semibold leading-none tracking-[-0.01em]">
        streambox
      </span>
    </span>
  );
}
