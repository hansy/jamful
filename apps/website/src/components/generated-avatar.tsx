import { cn } from "#/lib/utils";

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

/**
 * Deterministic color + initial avatar, matching the extension's generated
 * avatars. Remote avatar images are deliberately not loaded on invite pages so
 * the page makes no third-party requests.
 */
export function GeneratedAvatar({
  username,
  className,
}: {
  username: string;
  className?: string;
}) {
  const hue = hashString(username.toLowerCase()) % 360;
  const initial = username.trim().charAt(0).toUpperCase() || "?";

  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white select-none",
        className,
      )}
      style={{ backgroundColor: `oklch(0.62 0.14 ${hue})` }}
    >
      {initial}
    </span>
  );
}
