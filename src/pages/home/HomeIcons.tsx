import { useId, type ReactNode } from 'react';

/**
 * Outline icons in the my.gov.sa style (round caps/joins, stroke 2.5) drawn with
 * a WASL blue gradient stroke: #053350 → #278797 → #8EC7CC.
 */
function GradIcon({ children, size = 72 }: { children: (stroke: string) => ReactNode; size?: number }) {
  const id = 'wg' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden focusable="false">
      <defs>
        <linearGradient id={id} x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#053350" />
          <stop offset="0.55" stopColor="#278797" />
          <stop offset="1" stopColor="#8EC7CC" />
        </linearGradient>
      </defs>
      <g stroke={`url(#${id})`} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">{children(`url(#${id})`)}</g>
    </svg>
  );
}

/** 4-point star with concave sides centred on (cx, cy). */
const star = (cx: number, cy: number, r: number) =>
  `M${cx} ${cy - r}Q${cx} ${cy} ${cx + r} ${cy}Q${cx} ${cy} ${cx} ${cy + r}Q${cx} ${cy} ${cx - r} ${cy}Q${cx} ${cy} ${cx} ${cy - r}Z`;

/** AI sparkle: one large 4-point star + two small ones. */
export const SparkleIcon = ({ size }: { size?: number }) => (
  <GradIcon size={size}>{() => <>
    <path d={star(20, 27, 15)} />
    <path d={star(36.5, 11, 5.5)} />
    <path d={star(38.5, 33.5, 4)} />
  </>}</GradIcon>
);

/** Shield (my.gov.sa shape) with a checkmark inside. */
export const ShieldCheckIcon = ({ size }: { size?: number }) => (
  <GradIcon size={size}>{() => <>
    <path d="M24 5.5c5.2 3.4 10.3 4.9 15 5v11.2c0 9.6-6.3 17.6-15 20.8-8.7-3.2-15-11.2-15-20.8V10.5c4.7-.1 9.8-1.6 15-5Z" />
    <path d="m17.2 24.2 4.9 4.9 9-9.6" />
  </>}</GradIcon>
);

/** Circle in the centre with four arrows pointing inward from the corners. */
export const CentralIcon = ({ size }: { size?: number }) => (
  <GradIcon size={size}>{() => <>
    <circle cx="24" cy="24" r="6.5" />
    <path d="M7 7l8.5 8.5M15.5 9.5v6h-6" />
    <path d="M41 7l-8.5 8.5M32.5 9.5v6h6" />
    <path d="M7 41l8.5-8.5M15.5 38.5v-6h-6" />
    <path d="M41 41l-8.5-8.5M32.5 38.5v-6h6" />
  </>}</GradIcon>
);

/** Signal tower — telecom service providers. */
export const TowerIcon = ({ size }: { size?: number }) => (
  <GradIcon size={size}>{() => <>
    <circle cx="24" cy="15" r="3" />
    <path d="M21.5 18 16 42M26.5 18 32 42M18.4 32h11.2M17.2 37h13.6" />
    <path d="M15.5 8.5a11.5 11.5 0 0 0 0 13M32.5 8.5a11.5 11.5 0 0 1 0 13M11 5a17 17 0 0 0 0 20M37 5a17 17 0 0 1 0 20" />
  </>}</GradIcon>
);

/** Two linked nodes exchanging — mediation platforms. */
export const LinkNodesIcon = ({ size }: { size?: number }) => (
  <GradIcon size={size}>{() => <>
    <rect x="5" y="9" width="15" height="12" rx="3.5" />
    <rect x="28" y="27" width="15" height="12" rx="3.5" />
    <path d="M24 13h11a4 4 0 0 1 4 4v5M34.5 18.5 39 23l4.5-4.5" />
    <path d="M24 35H13a4 4 0 0 1-4-4v-5M13.5 29.5 9 25l-4.5 4.5" />
  </>}</GradIcon>
);

/** Institution with columns — the regulator. */
export const InstitutionIcon = ({ size }: { size?: number }) => (
  <GradIcon size={size}>{() => <>
    <path d="M6 17 24 7l18 10H6Z" />
    <path d="M10.5 21v14M19 21v14M29 21v14M37.5 21v14M6 40h36M8 35.5h32" />
  </>}</GradIcon>
);
