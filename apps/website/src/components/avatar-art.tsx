/** Kept apart so the avatar code loads only when there is someone to draw. */
import { useMemo } from "react";
import { avatarOf } from "@jamful/avatar";
import { Avatar } from "@jamful/avatar/react";

export default function AvatarArt({ id, packed, size }: { id: string; packed: string | null; size: number }) {
  const avatar = useMemo(() => avatarOf({ id, avatar: packed }), [id, packed]);
  return <Avatar avatar={avatar} size={size} gear />;
}
