import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 20, children, ...rest }: IconProps) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" {...rest}>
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

export const Grid = (p: IconProps) => (
  <Svg strokeWidth={2} {...p}>
    <rect x="3" y="3" width="7" height="7" rx="1.5" />
    <rect x="14" y="3" width="7" height="7" rx="1.5" />
    <rect x="3" y="14" width="7" height="7" rx="1.5" />
    <rect x="14" y="14" width="7" height="7" rx="1.5" />
  </Svg>
);

export const Back = (p: IconProps) => (
  <Svg strokeWidth={2.2} {...p}>
    <path d="M15 5l-7 7 7 7" />
  </Svg>
);

const HEART = "M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.7a4.3 4.3 0 0 1 7.5 2.6c0 5.6-7.5 10.2-7.5 10.2Z";

export const Heart = ({ filled, ...p }: IconProps & { filled?: boolean }) => (
  <Svg strokeWidth={2.2} fill={filled ? "currentColor" : "none"} {...p}>
    <path d={HEART} />
  </Svg>
);

export const PersonPlus = (p: IconProps) => (
  <Svg strokeWidth={2} {...p}>
    <circle cx="10" cy="8" r="3.5" />
    <path d="M3 20c.7-3.6 3.4-5.5 7-5.5 1.3 0 2.5.3 3.5.7" />
    <path d="M18 14v6M15 17h6" />
  </Svg>
);

export const Person = (p: IconProps) => (
  <Svg strokeWidth={2} {...p}>
    <circle cx="12" cy="8.5" r="3.5" />
    <path d="M5 20c.8-3.8 3.7-5.5 7-5.5s6.2 1.7 7 5.5" />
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

export const Dots = ({ size = 18, ...p }: IconProps) => (
  <Svg size={size} fill="currentColor" stroke="none" {...p}>
    <circle cx="5" cy="12" r="2" />
    <circle cx="12" cy="12" r="2" />
    <circle cx="19" cy="12" r="2" />
  </Svg>
);

export const SearchIcon = ({ size = 18, ...p }: IconProps) => (
  <Svg size={size} strokeWidth={2} {...p}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4.5 4.5" />
  </Svg>
);

export const Pencil = ({ size = 18, ...p }: IconProps) => (
  <Svg size={size} strokeWidth={2} {...p}>
    <path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3Z" />
    <path d="m14.5 7.5 3 3" />
  </Svg>
);

export const ChevronDown = ({ size = 16, ...p }: IconProps) => (
  <Svg size={size} strokeWidth={2.4} {...p}>
    <path d="m6 9 6 6 6-6" />
  </Svg>
);

export const People = (p: IconProps) => (
  <Svg strokeWidth={2} {...p}>
    <circle cx="9" cy="8.5" r="3.2" />
    <path d="M2.8 19.5c.7-3.3 3.1-5 6.2-5s5.500 1.700 6.200 5" />
    <circle cx="17" cy="9.500" r="2.600" />
    <path d="M17.200 14.600c2.100.200 3.500 1.600 4 4.400" />
  </Svg>
);

export const Plus = (p: IconProps) => (
  <Svg strokeWidth={2.4} {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);

export const Clock = (p: IconProps) => (
  <Svg strokeWidth={2} {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </Svg>
);

export const Pin = ({ filled, ...p }: IconProps & { filled?: boolean }) => (
  <Svg strokeWidth={2} {...p}>
    <path d="M9 4h6l-.8 5.6 3.3 3.9h-11l3.300-3.900L9 4Z" fill={filled ? "currentColor" : "none"} />
    <path d="M12 13.5V20" />
  </Svg>
);

export const Message = (p: IconProps) => (
  <Svg strokeWidth={2} {...p}>
    <path d="M5 5h14a1.500 1.500 0 0 1 1.500 1.500v9A1.500 1.500 0 0 1 19 17h-8.500L6 20.500V17H5a1.500 1.500 0 0 1-1.500-1.500v-9A1.500 1.500 0 0 1 5 5Z" />
  </Svg>
);

export const Trash = (p: IconProps) => (
  <Svg strokeWidth={2} {...p}>
    <path d="M4.5 7h15M9.5 7V4.500h5V7M6.500 7l.800 12.500h9.400L17.500 7" />
  </Svg>
);

export const Help = ({ size = 18, ...p }: IconProps) => (
  <Svg size={size} strokeWidth={2} {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M9.7 9.6a2.4 2.4 0 1 1 3.5 2.1c-.7.4-1.2.9-1.2 1.7M12 16.6h.01" />
  </Svg>
);

export const Shield = (p: IconProps) => (
  <Svg strokeWidth={2} {...p}>
    <path d="M12 3.500 5 6v5.500c0 4.200 2.900 7.300 7 9 4.100-1.700 7-4.800 7-9V6l-7-2.500Z" />
  </Svg>
);

export const Mail = (p: IconProps) => (
  <Svg strokeWidth={2} {...p}>
    <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
    <path d="m4.500 8 7.500 5.500L19.500 8" />
  </Svg>
);

/** The X (formerly Twitter) mark. */
export const XLogo = ({ size = 18, ...p }: IconProps) => (
  <Svg size={size} fill="currentColor" stroke="none" {...p}>
    <path d="M17.600 3.500h3.100l-6.800 7.800 8 10.200h-6.300l-4.900-6.200-5.600 6.200H2l7.300-8.300L1.600 3.500H8l4.400 5.700 5.200-5.700Zm-1.100 16.200h1.700L7 5.200H5.200l11.300 14.500Z" />
  </Svg>
);
