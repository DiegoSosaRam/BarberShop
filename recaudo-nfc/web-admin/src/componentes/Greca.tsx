import { useId } from "react";

/** Greca escalonada (motivo de Mitla) como divisor decorativo. */
export function Greca({ className = "greca" }: { className?: string }) {
  const id = useId();
  return (
    <svg className={className} aria-hidden="true" preserveAspectRatio="none">
      <defs>
        <pattern id={id} width="24" height="12" patternUnits="userSpaceOnUse">
          <path
            d="M0 11 H3 V8 H6 V5 H9 V2 H15 V5 H18 V8 H21 V11 H24 M9 11 V8 H15 V11"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
          />
        </pattern>
      </defs>
      <rect width="100%" height="12" fill={`url(#${id})`} />
    </svg>
  );
}

/** Isotipo: boleto con muesca + escalón. */
export function Isotipo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect x="2" y="6" width="28" height="20" rx="4" fill="var(--barro)" />
      <circle cx="2" cy="16" r="3" fill="var(--superficie)" />
      <circle cx="30" cy="16" r="3" fill="var(--superficie)" />
      <path d="M9 21 H12 V18 H15 V15 H18 V12 H23" fill="none" stroke="var(--sobre-barro)" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}
