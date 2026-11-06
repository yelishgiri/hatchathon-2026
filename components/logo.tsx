// An auditor's tickmark: the mark for "agreed to source, ties out".
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="8" fill="#1E2B4A" />
      <path
        d="M9 16.6c1.8 1.4 3.3 3.1 4.5 5.1C16.6 16 20 11.6 23.6 8.8"
        fill="none"
        stroke="#fff"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
