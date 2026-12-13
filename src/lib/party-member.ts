import { prisma } from "@/lib/prisma";
import type { PartyMember } from "@/lib/watch-party-types";

/** How a user appears in a watch party: their channel name, if they have one. */
export async function getPartyMember(
  userId: string,
): Promise<PartyMember | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      image: true,
      channel: { select: { name: true, avatarUrl: true } },
    },
  });
  if (!user) return null;
  return {
    id: user.id,
    name: user.channel?.name || user.name || user.email.split("@")[0],
    image: user.channel?.avatarUrl || user.image,
  };
}
