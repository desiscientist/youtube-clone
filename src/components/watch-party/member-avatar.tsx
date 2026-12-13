import { colorFor, initials } from "@/lib/videos";
import { cn } from "@/lib/utils";
import type { PartyMember } from "@/lib/watch-party-types";

/** A party member's picture, or their initials on a stable colour. */
export function MemberAvatar({
  member,
  size = 32,
  className,
}: {
  member: PartyMember;
  size?: number;
  className?: string;
}) {
  const style = { width: size, height: size };
  if (member.image) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        alt=""
        className={cn("shrink-0 rounded-full object-cover", className)}
        height={size}
        src={member.image}
        style={style}
        width={size}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center rounded-full font-semibold text-white",
        className,
      )}
      style={{
        ...style,
        backgroundColor: colorFor(member.name),
        fontSize: Math.round(size * 0.38),
      }}
    >
      {initials(member.name)}
    </span>
  );
}
