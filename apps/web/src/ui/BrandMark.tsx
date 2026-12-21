import { BRAND_MARK_PATH, BRAND_MARK_SIZE } from './brand-mark-path';

/** Emblema do app (o mesmo desenho do favicon). Decorativo; cor = `color`. */
export function BrandMark({ className }: { readonly className?: string }) {
  return (
    <svg
      className={className}
      viewBox={`0 0 ${BRAND_MARK_SIZE} ${BRAND_MARK_SIZE}`}
      aria-hidden="true"
      focusable="false"
    >
      <path d={BRAND_MARK_PATH} fill="currentColor" />
    </svg>
  );
}
