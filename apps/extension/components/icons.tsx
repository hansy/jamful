import type { SVGProps } from "react";

function Svg({ children, ...rest }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      aria-hidden="true"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const Heart = ({ filled }: { filled?: boolean }) => (
  <Svg fill={filled ? "currentColor" : "none"}>
    <path d="M12 20.5s-8-4.8-8-10.7A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.8c0 5.9-8 10.7-8 10.7Z" />
  </Svg>
);

export const ShelfIcon = () => (
  <Svg>
    <path d="M5 5h4v13H5zM10.5 7.5h4V18h-4zM16 6l3.5-.8L22 17.5l-3.3.7zM2 21h20" />
  </Svg>
);

export const Dots = () => (
  <Svg fill="currentColor" stroke="none">
    <circle cx="5" cy="12" r="2" />
    <circle cx="12" cy="12" r="2" />
    <circle cx="19" cy="12" r="2" />
  </Svg>
);

export const Back = () => (
  <Svg>
    <path d="M15 5l-7 7 7 7" />
  </Svg>
);

export const SendArrow = () => (
  <Svg width="18" height="18" strokeWidth="2.8">
    <path d="M12 19V5M6 11l6-6 6 6" />
  </Svg>
);

export const Pin = ({ filled }: { filled?: boolean }) => (
  <Svg width="18" height="18" fill={filled ? "currentColor" : "none"}>
    <path d="M9 4h6l-1 5 3 4H7l3-4zM12 13v7" />
  </Svg>
);
