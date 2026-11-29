/**
 * The soft blue/violet color behind the glass surfaces (.page-glow in index.css), fixed to the
 * screen. Put it first inside an `isolate` container that has the page background: its -z-10
 * then sits above that background and below everything else. Used by MainLayout and the
 * account pages (AuthLayout), so every page has the same backdrop.
 */
export function PageGlow() {
  return <div aria-hidden className="page-glow pointer-events-none fixed inset-0 -z-10" />;
}
