/**
 * The logo: the tab icon (public/favicon.svg, a lightning bolt: connect fast) next to
 * "urconnections" in Inter ("ur" in the brand gradient), turned into outlines so it needs no font.
 * Two files: public/logo.svg (dark letters) and public/logo-dark.svg (light letters).
 * <picture> picks the file for the visitor's colour scheme, like the site's `dark:` classes.
 * Size it with a height class (h-6, ...): the width follows (the files are 390 × 64).
 */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <picture>
      <source srcSet="/logo-dark.svg" media="(prefers-color-scheme: dark)" />
      <img src="/logo.svg" alt="UrConnections" width={390} height={64} className={`w-auto ${className}`} />
    </picture>
  );
}
