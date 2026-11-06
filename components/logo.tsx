// An auditor's tickmark over a red-pencil stroke: tied out, with judgment applied.
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="8" fill="#0D1117" />
      <path
        d="M8.6 16.4c1.9 1.5 3.4 3.3 4.7 5.4C16.4 15.6 19.9 11 24 7.9"
        fill="none"
        stroke="#fff"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9 25.2c4.6-1 9.4-1.2 14.2-.6"
        fill="none"
        stroke="#FF8A84"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
