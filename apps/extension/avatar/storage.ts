import { normalize, starter, type Avatar } from "@jamful/avatar";
export const key = "jamful:avatar:v1";
export function saveAvatar(avatar: Avatar) {
  localStorage.setItem(key, JSON.stringify({ avatar: normalize(avatar) }));
}
export function readAvatar() {
  let avatar: Avatar;
  try {
    const raw = localStorage.getItem(key);
    const value = raw && JSON.parse(raw);
    avatar = { ...(value?.avatar ? normalize(value.avatar) : starter()), move: 0, idle: 0 };
    // Drop the old rendered portrait and animation on first read.
    if (raw !== JSON.stringify({ avatar })) saveAvatar(avatar);
  } catch {
    return { ...starter(), move: 0, idle: 0 };
  }
  return avatar;
}
