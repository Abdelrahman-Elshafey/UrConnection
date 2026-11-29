/**
 * The frosted-glass surface of panels and bands (profile card, group header, filter selects,
 * form fields): translucent white with a hairline edge, over the page glow (PageGlow). One
 * string instead of a solid grey (#f5f5f7) block per component, so the site reads as one
 * material. Group cards use the same recipe plus their own hover.
 */
export const glass = "border border-black/5 bg-white/60 dark:border-white/10 dark:bg-white/5";

/** glass + a soft shadow, for panels that float above the page (not for inline fields). */
export const glassPanel = `${glass} shadow-lg shadow-black/5 dark:shadow-black/40`;
