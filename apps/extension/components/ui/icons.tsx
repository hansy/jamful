import type { SVGProps } from "react";
import { cn } from "./cn";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 20, children, ...rest }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...rest}
      className={cn("shrink-0", rest.className)}
    >
      {children}
    </svg>
  );
}

/** The Jamful mark: a controller on an amber tile. Same shapes as `public/icon/jamful.svg`. */
export function Logo({ size = 22, ...rest }: IconProps) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 64 64" fill="none" {...rest}>
      <rect width="64" height="64" rx="16" fill="#f5a524" />
      <rect x="9" y="19" width="46" height="27" rx="13.5" fill="#1a1205" />
      <rect x="17" y="30" width="13" height="5" rx="1.5" fill="#f5a524" />
      <rect x="21" y="26" width="5" height="13" rx="1.5" fill="#f5a524" />
      <circle cx="40" cy="29.5" r="3" fill="#f5a524" />
      <circle cx="46.5" cy="35.5" r="3" fill="#f5a524" />
    </svg>
  );
}

/** The Games page. */
export const Grid = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="3" width="7" height="7" rx="1.5" />
    <rect x="14" y="3" width="7" height="7" rx="1.5" />
    <rect x="3" y="14" width="7" height="7" rx="1.5" />
    <rect x="14" y="14" width="7" height="7" rx="1.5" />
  </Svg>
);

/** The menu: a person in a circle. `status` is your dot; leave it out before signing up. */
export function MenuIcon({ status, size = 24 }: { status?: "visible" | "hidden" | null; size?: number }) {
  return (
    <span className="relative block">
      <Svg size={size}>
        <circle cx="12" cy="12" r="9.2" />
        <circle cx="12" cy="10" r="3" />
        <path d="M6.3 19c.9-2.7 3-4 5.7-4s4.8 1.3 5.7 4" />
      </Svg>
      {status ? (
        <span
          className={cn(
            "absolute -right-0.5 -bottom-0.5 size-[11px] rounded-full border-2 border-ground",
            status === "visible" ? "bg-live" : "bg-away",
          )}
        />
      ) : null}
    </span>
  );
}

export const Back = (p: IconProps) => (
  <Svg strokeWidth={2.2} {...p}>
    <path d="M15 5l-7 7 7 7" />
  </Svg>
);

export const PersonPlus = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="10" cy="8" r="3.5" />
    <path d="M3 20c.7-3.6 3.4-5.5 7-5.5 1.3 0 2.5.3 3.5.7" />
    <path d="M18 14v6M15 17h6" />
  </Svg>
);

export const PlayIcon = ({ size = 14, ...p }: IconProps) => (
  <Svg size={size} fill="currentColor" stroke="none" {...p}>
    <path d="M7 4.5v15l12.5-7.5L7 4.5Z" />
  </Svg>
);

export const Close = ({ size = 16, ...p }: IconProps) => (
  <Svg size={size} strokeWidth={2.4} {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Svg>
);

export const Check = ({ size = 16, ...p }: IconProps) => (
  <Svg size={size} strokeWidth={2.6} {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Svg>
);

/** "?" in a circle, beside what it explains. */
export const Help = ({ size = 16, ...p }: IconProps) => (
  <Svg size={size} strokeWidth={2.2} {...p}>
    <circle cx="12" cy="12" r="10" />
    <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-2.9 2.5-2.9 4M12 17.5v.01" />
  </Svg>
);

export const Plus = ({ size = 17, ...p }: IconProps) => (
  <Svg size={size} strokeWidth={2.4} {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);

export const Star = ({ filled, size = 19, ...p }: IconProps & { filled?: boolean }) => (
  <Svg size={size} strokeWidth={1.8} {...p}>
    <path
      d="M12 3.3l2.7 5.5 6 .9-4.35 4.25 1.03 6L12 17.1l-5.38 2.85 1.03-6L3.3 9.7l6-.9L12 3.3Z"
      fill={filled ? "currentColor" : "none"}
    />
  </Svg>
);

export const Bookmark = ({ size = 16, ...p }: IconProps) => (
  <Svg size={size} {...p}>
    <path d="M7 4h10v16l-5-4-5 4z" fill="currentColor" />
  </Svg>
);

export const Pin = ({ filled, size = 16, ...p }: IconProps & { filled?: boolean }) => (
  <Svg size={size} {...p}>
    <path d="M9 4h6l-.8 5.6 3.3 3.9h-11l3.3-3.9L9 4Z" fill={filled ? "currentColor" : "none"} />
    <path d="M12 13.5V20" />
  </Svg>
);

export const Trash = ({ size = 16, ...p }: IconProps) => (
  <Svg size={size} {...p}>
    <path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7" />
  </Svg>
);

export const SearchIcon = ({ size = 18, ...p }: IconProps) => (
  <Svg size={size} {...p}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4.5 4.5" />
  </Svg>
);

export const ChevronDown = ({ size = 16, ...p }: IconProps) => (
  <Svg size={size} strokeWidth={2.4} {...p}>
    <path d="m6 9 6 6 6-6" />
  </Svg>
);

export const Clock = ({ size = 12, ...p }: IconProps) => (
  <Svg size={size} {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </Svg>
);

export const Dice = ({ size = 21, ...p }: IconProps) => (
  <Svg size={size} strokeWidth={2.4} {...p}>
    <rect x="2" y="10" width="12" height="12" rx="2" />
    <path d="m17.92 14 3.5-3.5a2.24 2.24 0 0 0 0-3l-5-4.92a2.24 2.24 0 0 0-3 0L10 6" />
    <path d="M6 18h.01M10 14h.01M15 6h.01M18 9h.01" />
  </Svg>
);

export const Pencil = ({ size = 18, ...p }: IconProps) => (
  <Svg size={size} {...p}>
    <path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3Z" />
    <path d="m14.5 7.5 3 3" />
  </Svg>
);

export const GoogleLogo = ({ size = 18, ...p }: IconProps) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 48 48" {...p}>
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.500z" />
    <path fill="#4285F4" d="M47 24.500c0-1.600-.2-3.100-.4-4.500H24v9h12.900c-.6 3-2.2 5.500-4.8 7.200l7.7 6C44.4 38 47 31.8 47 24.500z" />
    <path fill="#FBBC05" d="M10.500 28.600a14.500 14.500 0 0 1 0-9.2l-8-6.2a24 24 0 0 0 0 21.6l8-6.2z" />
    <path fill="#34A853" d="M24 48c6.500 0 11.900-2.1 15.9-5.800l-7.7-6c-2.2 1.500-4.900 2.300-8.2 2.300-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.500 42.600 14.600 48 24 48z" />
  </svg>
);

/** The X (formerly Twitter) mark. */
export const XLogo = ({ size = 16, ...p }: IconProps) => (
  <Svg size={size} fill="currentColor" stroke="none" {...p}>
    <path d="M18.9 1.2h3.7l-8 9.2L24 22.8h-7.4l-5.8-7.6-6.6 7.6H.5l8.6-9.8L0 1.2h7.6l5.2 6.9 6.1-6.9zm-1.3 19.5h2L6.5 3.2H4.3l13.3 17.5z" />
  </Svg>
);

export const BlueskyLogo = ({ size = 18, ...p }: IconProps) => (
  <Svg size={size} fill="#1a8cff" stroke="none" {...p}>
    <path d="M12 10.8c-1.087-2.114-4.046-6.053-6.798-7.995C2.566.944 1.561 1.266.902 1.565.139 1.908 0 3.08 0 3.768c0 .69.378 5.65.624 6.479.815 2.736 3.713 3.66 6.383 3.364.136-.02.275-.039.415-.056-.138.022-.276.04-.415.056-3.912.58-7.387 2.005-2.83 7.078 5.013 5.19 6.87-1.113 7.823-4.308.953 3.195 2.05 9.271 7.733 4.308 4.267-4.308 1.172-6.498-2.74-7.078a8.741 8.741 0 0 1-.415-.056c.14.017.279.036.415.056 2.67.297 5.568-.628 6.383-3.364.246-.828.624-5.79.624-6.478 0-.69-.139-1.861-.902-2.206-.659-.298-1.664-.62-4.3 1.24C16.046 4.748 13.087 8.687 12 10.8Z" />
  </Svg>
);
